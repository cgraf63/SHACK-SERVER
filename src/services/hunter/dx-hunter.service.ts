import fs from "node:fs";
import path from "node:path";

import { audioSettings, subscribeAudio } from "../audio/audio-ws.service.js";
import { voiceKeyer } from "../audio/voice-keyer.service.js";
import { beaconService } from "../beacon/beacon.service.js";
import { CwDecoder } from "../cw/cw-decoder.js";
import { dxccService } from "../dxcc/dxcc.service.js";
import { entityFlag } from "../dxcc/dxcc-table.js";
import { fusionEngine } from "../fusion/fusion-instance.js";
import type { FusionSpot } from "../fusion/spot.model.js";
import { classify, type NeededLevel } from "../needed/needed-notifier.service.js";
import { heardService } from "../needed/heard.service.js";
import { getWorkedIndex, modeGroup } from "../needed/worked-index.js";
import { radioManager } from "../radio/radio-manager.js";
import { sdrAudioCapable, sdrCommand, sdrForHunter, sdrRunning, sdrStoppedByUserAt, sdrViewers, subscribeSdrAudio } from "../sdr/sdr-ws.service.js";
import { settingsService } from "../settings/settings.service.js";
import { sdrBinaryExists, sdrBuildInfo } from "../sdr/sdr-binary.js";
import { sdrAvailable } from "../system/capabilities.js";


/*
 * DX HUNTER
 *
 * Switched on, the transceiver goes through the spots of stations you
 * still need (new country, country on a new band, station on a new
 * band - as in Settings -> "needed"), on all bands, and listens:
 *
 *   CW    the own CW decoder reads along; the callsign decoded = HEARD
 *         (proof), a clear tone without the callsign = SIGNAL
 *   SSB   S-meter / audio level: speech clearly above the pauses = SIGNAL
 *   FT8 / FT4 / digital modes are skipped (PSK Reporter knows them)
 *
 * Only while you do not operate: when the VFO is turned by hand (or the
 * voice keyer / beacon monitor runs) the hunter pauses for some minutes
 * and keeps your frequency. When there is nothing to check it goes back
 * to your frequency and mode.
 *
 * Source: the active transceiver (CAT + USB audio + S-meter), or the
 * SDR (RSP1B): shack-sdr demodulates the spot frequency itself, the
 * transceiver stays free for operating. The SDR is only moved while no
 * page shows its waterfall.
 *
 *   data/hunter.json    switch and options
 */

const FILE = path.resolve("data", "hunter.json");

const HF_BANDS = ["160m", "80m", "60m", "40m", "30m", "20m", "17m", "15m", "12m", "10m", "6m"];
const SPOT_MAX_AGE = 10 * 60_000;
const RESULT_KEEP = 3 * 3600_000;
const RECHECK = { heard: 15 * 60_000, signal: 8 * 60_000, quiet: 5 * 60_000 };
const SSB_SECONDS = 8;
const SETTLE_MS = 700;          // after tuning: relays, AGC
const LEVEL_ORDER: Record<NeededLevel, number> = { "NEW COUNTRY": 0, "NEW BAND COUNTRY": 1, "NEW BAND": 2, "NEW MODE": 3 };

export interface HunterConfig {
    enabled: boolean;
    /* listen with the active transceiver or with the SDR */
    source: "radio" | "sdr";
    cw: boolean;
    ssb: boolean;
    /* empty = all bands */
    bands: string[];
    cwSeconds: number;
    pauseMinutes: number;
}

type Status = "heard" | "signal" | "quiet";

export interface HunterResult {
    call: string;
    band: string;
    mode: "CW" | "SSB";
    frequency: number;          // kHz
    entity: string;
    flag: string;
    level: NeededLevel;
    lat: number | null;
    lon: number | null;
    nearby: boolean;            // NEAR: a spotter near the own QTH hears it
    near: string;               // how (as in the dashboard tooltip)
    status: Status;
    at: number;
    smeter: string;             // "S7", "S9+10" or ""
    snr: number;                // dB above the pauses / noise
    text: string;               // decoded CW around the callsign
}

interface Candidate {
    spot: FusionSpot;
    call: string;
    band: string;
    mode: "CW" | "SSB";
    frequency: number;          // kHz
    level: NeededLevel;
    entity: string;
    flag: string;
    lat: number | null;
    lon: number | null;
    nearby: boolean;
    near: string;
}

interface HunterRadio {
    setFrequency(hz: number): void;
    setMode(mode: string, frequency: number): void;
    getFrequency(): number;
    getMode(): string;
    isConnected?(): boolean;
    requestSMeter?(): void;
    getSMeter?(): number;
}

const SDR_OFFSET = 100_000;     // spot 100 kHz above the SDR centre (no DC spike)
const CW_PITCH = 600;

const DEFAULTS: HunterConfig = { enabled: false, source: "radio", cw: true, ssb: true, bands: [], cwSeconds: 20, pauseMinutes: 3 };

/* Yaesu SM 0..255 -> S units (S9 = 130, +60 dB = 255) */
function sUnits(raw: number): string {
    if (raw <= 0) return "S0";
    if (raw < 130) return `S${Math.max(0, Math.min(9, Math.round(raw / 130 * 9)))}`;
    const over = Math.round((raw - 130) / 125 * 60 / 10) * 10;
    return over > 0 ? `S9+${over}` : "S9";
}

function percentile(values: number[], p: number): number {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))]!;
}

/* the part of a callsign that carries the number: DL/VK9XY/P -> VK9XY */
function coreCall(call: string): string {
    const parts = call.toUpperCase().split("/").filter(Boolean);
    return parts.filter(p => /\d/.test(p) && /[A-Z]/.test(p)).sort((a, b) => b.length - a.length)[0] ?? parts[0] ?? call;
}

/* callsign in the decoded text (exact, or one character wrong for long calls) */
function findCall(text: string, call: string): string | null {
    const core = coreCall(call);
    const clean = text.toUpperCase().replace(/[^A-Z0-9/ ]/g, " ");
    const index = clean.indexOf(core);
    if (index >= 0) return clean.slice(Math.max(0, index - 12), index + core.length + 12).trim();
    if (core.length < 5) return null;
    for (let i = 0; i + core.length <= clean.length; i++) {
        let diff = 0;
        for (let k = 0; k < core.length && diff < 2; k++) if (clean[i + k] !== core[k]) diff++;
        if (diff <= 1) return clean.slice(Math.max(0, i - 12), i + core.length + 12).trim();
    }
    return null;
}

function bandOf(khz: number): string {
    const table: Array<[string, number, number]> = [
        ["160m", 1800, 2000], ["80m", 3500, 4000], ["60m", 5250, 5450], ["40m", 7000, 7300], ["30m", 10100, 10150],
        ["20m", 14000, 14350], ["17m", 18068, 18168], ["15m", 21000, 21450], ["12m", 24890, 24990], ["10m", 28000, 29700], ["6m", 50000, 54000]
    ];
    return table.find(([, lo, hi]) => khz >= lo && khz <= hi)?.[0] ?? "";
}


class DxHunterService {

    private config: HunterConfig = { ...DEFAULTS };
    private timer: NodeJS.Timeout | null = null;

    private status: "off" | "hunting" | "waiting" | "paused" | "error" = "off";
    private message = "";

    private home: { frequency: number; mode: string } | null = null;
    private away = false;                   // tuned to a spot
    private tunedHz = 0;
    private tunedAt = 0;
    private pausedUntil = 0;

    private current: (Candidate & { startedAt: number; until: number }) | null = null;
    private decoder: CwDecoder | null = null;
    private decoded = "";
    private unsubscribe: (() => void) | null = null;
    private frame: number[] = [];
    private audioDb: Array<{ t: number; v: number }> = [];
    private smeter: Array<{ t: number; v: number }> = [];
    private tick50 = 0;

    private results = new Map<string, HunterResult>();

    constructor() {
        try {
            const saved = JSON.parse(fs.readFileSync(FILE, "utf8"));
            this.config = this.sanitize({ ...DEFAULTS, ...saved });
        }
        catch {
            // defaults
        }
        // after the server is up
        setTimeout(() => this.apply(), 5000).unref?.();
    }

    private sanitize(c: Partial<HunterConfig>): HunterConfig {
        return {
            enabled: Boolean(c.enabled),
            source: c.source === "sdr" ? "sdr" : "radio",
            cw: c.cw !== false,
            ssb: c.ssb !== false,
            bands: Array.isArray(c.bands) ? c.bands.map(b => String(b).toLowerCase()).filter(b => HF_BANDS.includes(b)) : [],
            cwSeconds: Math.max(8, Math.min(60, Math.round(Number(c.cwSeconds) || DEFAULTS.cwSeconds))),
            pauseMinutes: Math.max(1, Math.min(30, Math.round(Number(c.pauseMinutes) || DEFAULTS.pauseMinutes)))
        };
    }

    setConfig(patch: Partial<HunterConfig>): HunterConfig {
        const before = this.config;
        this.config = this.sanitize({ ...this.config, ...patch });
        this.candCache = null;
        if (before.enabled && before.source !== this.config.source) {
            // switch of the source while hunting: release the old one
            this.endDwell(false);
            if (before.source === "radio") this.goHome();
            else sdrForHunter(false);
            this.home = null;
            this.status = "waiting";
            this.message = "";
        }
        try {
            fs.mkdirSync(path.dirname(FILE), { recursive: true });
            fs.writeFileSync(FILE, JSON.stringify(this.config, null, 2));
        }
        catch (error) {
            console.error("HUNTER: config not saved", error instanceof Error ? error.message : error);
        }
        this.apply();
        return this.config;
    }

    private apply(): void {
        if (this.config.enabled && !this.timer) {
            this.timer = setInterval(() => this.tick(), 100);
            this.status = "waiting";
            this.message = "";
            console.log("HUNTER: on");
        }
        if (!this.config.enabled && this.timer) {
            clearInterval(this.timer);
            this.timer = null;
            this.endDwell(false);
            if (this.config.source === "sdr") sdrForHunter(false);
            else this.goHome();
            this.home = null;
            this.status = "off";
            this.message = "";
            console.log("HUNTER: off");
        }
    }

    /* ------------------------------------------------------------ radio */

    private radio(): HunterRadio | null {
        const radio = radioManager.getActiveRadio() as Partial<HunterRadio> | undefined;
        if (!radio || typeof radio.setFrequency !== "function" || typeof radio.getFrequency !== "function" || typeof radio.setMode !== "function") return null;
        return radio as HunterRadio;
    }

    /*
     * Frequency first, the mode 150 ms later (two commands right after
     * each other were sometimes lost). The radio confirms by its next
     * frequency report (FTDX10: once a second) - only then the hunter
     * listens; without it the command is sent again (3 times at most).
     */
    private confirmed = true;
    private prevHz = 0;
    private tries = 0;
    private tuneMode = "";
    private failed = new Map<string, number>();     // "CALL|band" -> skip until

    private tune(radio: HunterRadio, hz: number, mode: string): void {
        const f = radio.getFrequency();
        if (!this.tries) this.prevHz = f;
        radio.setFrequency(hz);
        this.tunedHz = hz;
        this.tunedAt = Date.now();
        this.tuneMode = mode;
        this.confirmed = false;
        this.tries++;
        const modeNow = radio.getMode();
        const sameMode = modeNow === mode || (mode === "CW" && modeNow.startsWith("CW") && modeNow !== "CW-R" && modeNow !== "CW-L");
        if (!sameMode) {
            setTimeout(() => {
                if (this.tunedHz !== hz || !this.away) return;     // meanwhile elsewhere
                try { radio.setMode(mode, hz); } catch { /* reported by the next try */ }
            }, 150).unref?.();
        }
    }

    /* true while waiting for the radio to report the spot frequency */
    private checkTuned(radio: HunterRadio, now: number): boolean {
        if (this.confirmed || !this.current) return false;
        const since = now - this.tunedAt;
        if (since < 1600) return true;              // one frequency report of the radio at least

        const f = radio.getFrequency();
        if (Math.abs(f - this.tunedHz) <= 60) {
            this.confirmed = true;
            const dwell = this.current.until - this.current.startedAt;
            this.current.startedAt = now;
            this.current.until = now + dwell;
            this.decoded = "";
            this.audioDb = [];
            this.smeter = [];
            return false;
        }

        /* turned by hand meanwhile: neither the old nor the new frequency */
        if (Math.abs(f - this.prevHz) > 60) {
            this.pause("You are operating - paused", radio, true);
            return true;
        }

        if (this.tries < 3) {
            console.log(`HUNTER: transceiver still on ${f} Hz, not on ${this.tunedHz} Hz - sending again (${this.tries + 1}/3)`);
            this.tune(radio, this.tunedHz, this.tuneMode);
            return true;
        }

        const c = this.current;
        console.warn(`HUNTER: transceiver did not switch to ${c.call} ${(c.frequency / 1000).toFixed(3)} MHz - skipped for 10 minutes`);
        this.failed.set(`${c.call}|${c.band}`, now + 10 * 60_000);
        this.endDwell(false);
        this.message = `The transceiver did not switch to ${(c.frequency / 1000).toFixed(3)} MHz – skipped ${c.call}`;
        this.candCache = null;
        return true;
    }

    private goHome(): void {
        const radio = this.radio();
        if (this.away && this.home && radio) {
            try {
                radio.setFrequency(this.home.frequency);
                if (this.home.mode) radio.setMode(this.home.mode, this.home.frequency);
            }
            catch (error) {
                console.warn("HUNTER: frequency not restored", error instanceof Error ? error.message : error);
            }
        }
        this.away = false;
        this.tunedHz = 0;
        this.tunedAt = Date.now();      // the radio reports the new frequency a moment later
    }

    /* the operator turned the VFO (or tuned by a spot click) */
    private userMoved(radio: HunterRadio): boolean {
        const f = radio.getFrequency();
        if (!f) return false;
        if (this.away && !this.confirmed) return false;     // checkTuned() decides
        if (Date.now() - this.tunedAt < 2500) return false;
        if (this.away) return Math.abs(f - this.tunedHz) > 60;
        return this.home !== null && Math.abs(f - this.home.frequency) > 60;
    }

    private pause(reason: string, radio: HunterRadio | null, keepFrequency: boolean): void {
        this.endDwell(false);
        if (keepFrequency) {
            this.away = false;
            this.tunedHz = 0;
            if (radio) this.home = { frequency: radio.getFrequency(), mode: radio.getMode() };
        }
        else {
            this.goHome();
        }
        this.pausedUntil = Date.now() + this.config.pauseMinutes * 60_000;
        this.status = "paused";
        this.message = reason;
    }

    /* ------------------------------------------------------------ candidates */

    /*
     * The list is worked out at most every 2 s (before: 10 times a second
     * while waiting, plus once per page request) - after every result and
     * every change of the settings it is fresh.
     */
    private candCache: { at: number; list: Candidate[]; cooling: Array<{ call: string; band: string; dueAt: number }> } | null = null;

    private candidates(): Candidate[] {
        if (this.candCache && Date.now() - this.candCache.at < 2000) return this.candCache.list;
        const cooling: Array<{ call: string; band: string; dueAt: number }> = [];
        const list = this.computeCandidates(cooling);
        this.candCache = { at: Date.now(), list, cooling };
        return list;
    }

    /* why there is nothing to check (shown as WAITING) */
    private waitingReason(): string {
        const cooling = this.candCache?.cooling ?? [];
        if (!cooling.length) {
            const modes = [this.config.cw ? "CW" : "", this.config.ssb ? "SSB" : ""].filter(Boolean).join(" / ");
            const bands = this.config.bands.length ? ` on ${this.config.bands.join(", ")}` : "";
            return `No needed ${modes} spot${bands} in the last 10 minutes – waiting for new spots`;
        }
        const next = cooling.reduce((a, b) => a.dueAt <= b.dueAt ? a : b);
        const s = Math.max(0, Math.round((next.dueAt - Date.now()) / 1000));
        return `All ${cooling.length} needed station${cooling.length === 1 ? "" : "s"} checked – next: ${next.call} ${next.band} in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }

    private computeCandidates(cooling: Array<{ call: string; band: string; dueAt: number }>): Candidate[] {

        const needed = settingsService.get().notifications?.needed;
        const flags = {
            newCountry: needed?.newCountry ?? true,
            newBandCountry: needed?.newBandCountry ?? true,
            newBand: needed?.newBand ?? true,
            newMode: needed?.newMode ?? false
        };
        const worked = getWorkedIndex();
        const now = Date.now();
        const out: Candidate[] = [];
        const seen = new Set<string>();

        for (const spot of fusionEngine.getSpots()) {

            if (!spot?.call || now - Number(spot.lastSeen || 0) > SPOT_MAX_AGE) continue;

            const khz = Number(spot.frequency);
            const band = String(spot.band || bandOf(khz)).toLowerCase();
            if (!HF_BANDS.includes(band)) continue;
            if (this.config.bands.length && !this.config.bands.includes(band)) continue;

            const group = modeGroup(spot.mode);
            const mode = group === "CW" ? "CW" : group === "PHONE" ? "SSB" : null;
            if (!mode || (mode === "CW" && !this.config.cw) || (mode === "SSB" && !this.config.ssb)) continue;

            const entity = dxccService.resolve(spot.call);
            if (!entity) continue;

            const level = classify({ call: spot.call, band, mode: spot.mode }, entity, worked, {
                enabled: true, ...flags, bands: [], modes: [], minScore: 0, onlyNearby: false, cooldownMinutes: 0
            });
            if (!level) continue;

            const call = spot.call.toUpperCase();
            const key = `${call}|${band}`;
            if (seen.has(key)) continue;
            seen.add(key);

            const failedUntil = this.failed.get(key);
            if (failedUntil && failedUntil > now) continue;

            const last = this.results.get(key);
            if (last && now - last.at < RECHECK[last.status]) {
                cooling.push({ call, band, dueAt: last.at + RECHECK[last.status] });
                continue;
            }

            let flag = "";
            try { flag = String(spot.countryCode || "").toLowerCase() || entityFlag(entity.key, entity.name); } catch { /* none */ }

            let nearby = false;
            let near = "";
            try {
                const heard = heardService.evaluate(call, band);
                nearby = heard.nearby;
                near = nearby ? heardService.describe(heard) : "";
            }
            catch { /* no reports */ }

            out.push({
                spot, call, band, mode, frequency: khz, level, nearby, near,
                entity: entity.name,
                flag,
                lat: Number.isFinite(spot.latitude) ? Number(spot.latitude) : entity.latitude,
                lon: Number.isFinite(spot.longitude) ? Number(spot.longitude) : entity.longitude
            });
        }

        return out.sort((a, b) =>
            LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]
            || Number(b.nearby) - Number(a.nearby)
            || (this.results.has(`${a.call}|${a.band}`) ? 1 : 0) - (this.results.has(`${b.call}|${b.band}`) ? 1 : 0)
            || Number(b.spot.lastSeen) - Number(a.spot.lastSeen));
    }

    /* ------------------------------------------------------------ loop */

    private tick(): void {

        if (this.config.source === "sdr") {
            this.tickSdr();
            return;
        }

        const now = Date.now();
        const radio = this.radio();
        if (!radio) {
            this.status = "error";
            this.message = "No transceiver with CAT frequency control";
            return;
        }
        if (radio.isConnected && !radio.isConnected()) {
            this.endDwell(false);
            this.status = "error";
            this.message = "Transceiver not connected (CAT)";
            return;
        }

        /* others use the transceiver */
        if (beaconService.isRunning()) {
            if (this.current || this.away) this.pause("Beacon monitor running", radio, true);
            this.status = "paused";
            this.message = "Beacon monitor running";
            return;
        }
        if (voiceKeyer.state().phase !== "idle") {
            this.pause("Voice keyer transmitting", radio, true);
            return;
        }

        if (this.home === null) this.home = { frequency: radio.getFrequency(), mode: radio.getMode() };

        /* the operator takes over */
        if (this.userMoved(radio)) {
            this.pause("You are operating - paused", radio, true);
            return;
        }

        if (this.status === "paused") {
            if (now < this.pausedUntil) return;
            this.status = "waiting";
            this.message = "";
        }

        /* listening to a spot */
        if (this.current) {
            if (this.checkTuned(radio, now)) return;
            this.measure(radio, now);
            const done = now >= this.current.until
                || (this.current.mode === "CW" && findCall(this.decoded, this.current.call) !== null && now - this.current.startedAt > 3000);
            if (done) this.endDwell(true);
            return;
        }

        /* next spot */
        const next = this.candidates()[0];
        if (!next) {
            if (this.away) this.goHome();
            this.status = "waiting";
            this.message = this.waitingReason();
            return;
        }

        if (!this.away) this.home = { frequency: radio.getFrequency(), mode: radio.getMode() };

        try {
            const hz = Math.round(next.frequency * 1000);
            const mode = next.mode === "CW" ? "CW" : (next.frequency < 10000 && next.band !== "60m" ? "LSB" : "USB");
            this.tries = 0;
            this.tune(radio, hz, mode);
            this.away = true;
        }
        catch (error) {
            this.status = "error";
            this.message = error instanceof Error ? error.message : String(error);
            return;
        }

        const dwell = (next.mode === "CW" ? this.config.cwSeconds : SSB_SECONDS) * 1000 + SETTLE_MS;
        this.current = { ...next, startedAt: now, until: now + dwell };
        this.status = "hunting";
        this.message = "";
        this.startDwell();
    }

    /* ------------------------------------------------------------ SDR */

    private sdrStartedAt = 0;

    private tickSdr(): void {

        const now = Date.now();

        if (!sdrAvailable() || !sdrBinaryExists()) {
            this.status = "error";
            this.message = "No SDR on this Pi (RSP1B and SDRplay API, at least 768 MB RAM)";
            return;
        }

        /* DISCONNECT on the SDR page: wait */
        if (now - sdrStoppedByUserAt() < this.config.pauseMinutes * 60_000) {
            this.endDwell(false);
            this.status = "paused";
            this.message = "SDR stopped on the SDR page";
            this.pausedUntil = sdrStoppedByUserAt() + this.config.pauseMinutes * 60_000;
            return;
        }

        /* somebody looks at the waterfall: do not move the SDR */
        const viewers = sdrViewers();
        if (viewers > 0) {
            if (this.current) {
                this.endDwell(false);
                sdrCommand("demod 0 off");
            }
            this.status = "paused";
            this.message = `SDR in use on ${viewers} page${viewers === 1 ? "" : "s"} (waterfall) – the hunter waits`;
            this.pausedUntil = now + 5000;
            return;
        }

        sdrForHunter(true);
        if (!sdrRunning()) {
            this.sdrStartedAt = 0;
            this.status = "waiting";
            this.message = "Starting the SDR …";
            return;
        }
        if (!this.sdrStartedAt) {
            this.sdrStartedAt = now;
            sdrCommand("fs 2000000");
        }
        if (!sdrAudioCapable()) {
            if (now - this.sdrStartedAt > 4000) {
                this.status = "error";
                this.message = this.noAudioReason();
            }
            return;
        }

        if (this.status === "paused" || this.status === "error") {
            this.status = "waiting";
            this.message = "";
        }

        if (this.current) {
            const done = now >= this.current.until
                || (this.current.mode === "CW" && findCall(this.decoded, this.current.call) !== null && now - this.current.startedAt > 3000);
            if (done) {
                this.endDwell(true);
                sdrCommand("demod 0 off");
            }
            return;
        }

        const next = this.candidates()[0];
        if (!next) {
            this.status = "waiting";
            this.message = this.waitingReason();
            return;
        }

        const hz = Math.round(next.frequency * 1000);
        const center = hz - SDR_OFFSET;
        const lsb = next.mode === "SSB" && next.frequency < 10000 && next.band !== "60m";
        const offset = next.mode === "CW" ? SDR_OFFSET - CW_PITCH : SDR_OFFSET;
        sdrCommand(`freq ${center}`);
        sdrCommand(`demod ${offset} ${lsb ? "lsb" : "usb"}`);

        const dwell = (next.mode === "CW" ? this.config.cwSeconds : SSB_SECONDS) * 1000 + SETTLE_MS;
        this.current = { ...next, startedAt: now, until: now + dwell };
        this.status = "hunting";
        this.message = "";
        this.startDwell();
    }

    private noAudioReason(): string {
        const info = sdrBuildInfo();
        if (!info.header) return "SDR without audio: the SDRplay API headers are missing (/usr/local/include/sdrplay_api.h) – reinstall the SDRplay API, then Software update";
        if (!info.gcc) return "SDR without audio: the compiler is missing – on the Pi: sudo apt install build-essential, then Settings → Software update";
        if (!info.localBuild) return "SDR without audio: the SDR program was not built yet – run Settings → Software update (the log shows \"SDR program built\")";
        if (!info.usesLocalBuild) return "SDR program built – restart SHACK-SERVER (Software update) so it is used";
        return "The SDR program does not report audio – please send the server log ([SDR] lines)";
    }

    private startDwell(): void {
        this.decoded = "";
        this.audioDb = [];
        this.smeter = [];
        this.frame = [];

        if (this.config.source === "sdr") {
            const cw = this.current?.mode === "CW";
            this.unsubscribe = subscribeSdrAudio((pcm, rate) => {
                if (cw && !this.decoder) {
                    this.decoder = new CwDecoder(rate, char => {
                        this.decoded = (this.decoded + char).slice(-400);
                    });
                    this.decoder.setPitch(0);       // automatic: spots are often a few 100 Hz off
                }
                this.decoder?.feed(pcm, 1);
                this.onAudio(pcm, rate, 1);
            });
            return;
        }

        const { sampleRate, channels, enabled } = audioSettings();
        if (!enabled) return;
        if (this.current?.mode === "CW") {
            this.decoder = new CwDecoder(sampleRate, char => {
                this.decoded = (this.decoded + char).slice(-400);
            });
            this.decoder.setPitch(0);
        }
        this.unsubscribe = subscribeAudio(chunk => {
            this.decoder?.feed(chunk, channels);
            this.onAudio(chunk, sampleRate, channels);
        });
    }

    private onAudio(chunk: Buffer, sampleRate: number, channels: number): void {
        if (!this.current || Date.now() - this.current.startedAt < SETTLE_MS) return;
        const frameSize = Math.round(sampleRate * 0.05);
        const step = 2 * Math.max(1, channels);
        for (let i = 0; i + 1 < chunk.length; i += step) {
            this.frame.push(chunk.readInt16LE(i) / 32768);
            if (this.frame.length >= frameSize) {
                this.audioDb.push({ t: Date.now() - this.current.startedAt, v: this.level(this.frame, sampleRate) });
                this.frame = [];
            }
        }
    }

    /* CW: strongest tone 300-1000 Hz (Goertzel); SSB: speech band RMS - dB */
    private level(samples: number[], sampleRate: number): number {
        if (this.current?.mode === "SSB") {
            let sum = 0;
            for (const v of samples) sum += v * v;
            return 10 * Math.log10(sum / samples.length + 1e-12);
        }
        let best = 0;
        for (let f = 300; f <= 1000; f += 25) {
            const k = 2 * Math.cos(2 * Math.PI * f / sampleRate);
            let s1 = 0, s2 = 0;
            for (let i = 0; i < samples.length; i++) {
                const s0 = samples[i]! + k * s1 - s2;
                s2 = s1;
                s1 = s0;
            }
            const power = s1 * s1 + s2 * s2 - k * s1 * s2;
            if (power > best) best = power;
        }
        return 10 * Math.log10(best / samples.length + 1e-12);
    }

    private measure(radio: HunterRadio, now: number): void {
        if (!this.current || now - this.current.startedAt < SETTLE_MS) return;
        this.tick50 = (this.tick50 + 1) % 2;
        if (this.tick50 === 0 && typeof radio.requestSMeter === "function" && typeof radio.getSMeter === "function") {
            radio.requestSMeter();
            this.smeter.push({ t: now - this.current.startedAt, v: radio.getSMeter() });
        }
    }

    private endDwell(evaluate: boolean): void {

        this.unsubscribe?.();
        this.unsubscribe = null;
        this.decoder = null;

        const c = this.current;
        this.current = null;
        if (!c || !evaluate) return;

        const audio = this.audioDb.map(s => s.v);
        const raw = this.smeter.map(s => s.v);
        const smPeak = raw.length ? percentile(raw, 0.9) : 0;
        const smLow = raw.length ? percentile(raw, 0.1) : 0;
        const audioSnr = audio.length > 20 ? percentile(audio, 0.9) - percentile(audio, 0.2) : 0;
        const smSnr = raw.length > 10 ? (smPeak - smLow) * 0.47 : 0;    // ~dB (beacon monitor)
        const snr = Math.round(Math.max(audioSnr, smSnr));

        let status: Status = "quiet";
        let text = "";
        if (c.mode === "CW") {
            const found = findCall(this.decoded, c.call);
            if (found) {
                status = "heard";
                text = found;
            }
            else if (audioSnr >= 12 || (smPeak >= 40 && smSnr >= 8)) {
                status = "signal";
                text = this.decoded.trim().slice(-30);
            }
        }
        else if (smSnr >= 6 && smPeak >= 25) {
            status = "signal";
        }
        else if (!raw.length && audioSnr >= 10) {
            status = "signal";
        }

        this.results.set(`${c.call}|${c.band}`, {
            call: c.call, band: c.band, mode: c.mode, frequency: c.frequency,
            entity: c.entity, flag: c.flag, level: c.level, lat: c.lat, lon: c.lon,
            nearby: c.nearby, near: c.near,
            status, at: Date.now(),
            smeter: raw.length ? sUnits(smPeak) : "",
            snr, text
        });

        this.candCache = null;
        const cutoff = Date.now() - RESULT_KEEP;
        for (const [key, r] of this.results) if (r.at < cutoff) this.results.delete(key);

        console.log(`HUNTER: ${c.call} ${c.band} ${c.mode} -> ${status}${text ? ` "${text}"` : ""}`);
    }

    /* ------------------------------------------------------------ state */

    state() {
        const now = Date.now();
        const c = this.current;

        /* trace of the current listening, 100 ms steps, dB above the quietest 20 % */
        let trace: Array<[number, number]> = [];
        if (c && this.audioDb.length) {
            const floor = percentile(this.audioDb.map(s => s.v), 0.2);
            const buckets = new Map<number, number>();
            for (const s of this.audioDb) {
                const t = Math.floor(s.t / 100) * 100;
                buckets.set(t, Math.max(buckets.get(t) ?? -999, s.v - floor));
            }
            trace = [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => [t, Math.round(Math.max(0, v) * 10) / 10]);
        }
        else if (c && this.smeter.length) {
            const floor = percentile(this.smeter.map(s => s.v), 0.2);
            trace = this.smeter.map(s => [Math.round(s.t / 100) * 100, Math.round(Math.max(0, (s.v - floor) * 0.47) * 10) / 10]);
        }

        const queue = this.config.enabled
            ? this.candidates().filter(q => !c || q.call !== c.call || q.band !== c.band).slice(0, 30)
            : [];

        return {
            config: this.config,
            source: this.config.source,
            sdr: { available: sdrAvailable() && sdrBinaryExists(), running: sdrRunning(), audio: sdrAudioCapable(), viewers: sdrViewers() },
            status: this.status,
            message: this.message,
            pausedFor: this.status === "paused" ? Math.max(0, Math.round((this.pausedUntil - now) / 1000)) : 0,
            now,
            current: c ? {
                call: c.call, band: c.band, mode: c.mode, frequency: c.frequency, level: c.level,
                entity: c.entity, flag: c.flag, lat: c.lat, lon: c.lon,
                nearby: c.nearby, near: c.near,
                startedAt: c.startedAt, until: c.until,
                decoded: this.decoded.trim().slice(-60),
                smeter: this.smeter.length ? sUnits(this.smeter[this.smeter.length - 1]!.v) : "",
                trace
            } : null,
            queue: queue.map(q => ({ call: q.call, band: q.band, mode: q.mode, frequency: q.frequency, level: q.level, entity: q.entity, flag: q.flag, lat: q.lat, lon: q.lon, nearby: q.nearby, near: q.near })),
            results: [...this.results.values()].sort((a, b) => b.at - a.at)
        };
    }

    /* for the dashboard: status per call|band */
    badges(): Record<string, { status: Status; at: number; smeter: string }> {
        const out: Record<string, { status: Status; at: number; smeter: string }> = {};
        for (const [key, r] of this.results) out[key] = { status: r.status, at: r.at, smeter: r.smeter };
        return out;
    }

    clear(): void {
        this.results.clear();
        this.candCache = null;
    }
}

export const dxHunter = new DxHunterService();
