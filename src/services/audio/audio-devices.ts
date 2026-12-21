/*
 * RX audio device (remote audio of the transceiver): which ALSA card.
 *
 * Every Yaesu radio (FTDX10, FTX-1 ...) is a "USB Audio CODEC" - ALSA
 * names the first one CODEC, the next CODEC_1, and after a reboot the
 * order can change: "hw:CARD=CODEC" then captures the wrong radio
 * (silence). So the device can be stored as the USB port of the sound
 * card ("usb:usb-0000:01:00.0-1.3"), which stays the same, and is
 * resolved to the current card at every start.
 */

import fs from "node:fs";
import { spawn } from "node:child_process";

export interface AudioCard {
    index: number;
    id: string;                 // ALSA card id, e.g. CODEC, CODEC_1
    name: string;               // e.g. USB Audio CODEC
    longName: string;
    usbPath: string | null;     // e.g. usb-0000:01:00.0-1.3
    capture: boolean;
    device: string;             // hw:CARD=<id>,DEV=0
    key: string;                // what to store: usb:<path> or the hw name
}

export const DEFAULT_AUDIO_DEVICE = "hw:CARD=CODEC,DEV=0";

export function validAudioDevice(value: string): boolean {
    return /^usb:[\w.:\-]{3,80}$/.test(value) || /^(plug)?hw:CARD=[A-Za-z0-9_]{1,32},DEV=\d$/.test(value);
}

/* /proc/asound/cards:
 *  1 [CODEC          ]: USB-Audio - USB Audio CODEC
 *                       Burr-Brown from TI USB Audio CODEC at usb-0000:01:00.0-1.3, full speed */
export function listAudioCards(): AudioCard[] {
    let text = "";
    try {
        text = fs.readFileSync("/proc/asound/cards", "utf8");
    }
    catch {
        return [];
    }
    const cards: AudioCard[] = [];
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
        const head = /^\s*(\d+)\s+\[([^\]]+)\]:\s*(.*?)\s*-\s*(.*)$/.exec(lines[i] ?? "");
        if (!head) continue;
        const index = Number(head[1]);
        const id = head[2]!.trim();
        const longName = (lines[i + 1] ?? "").trim();
        const usb = /\bat (usb-[^,\s]+)/.exec(longName);
        let capture = false;
        try {
            capture = fs.readdirSync(`/proc/asound/card${index}`).some(name => /^pcm\d+c$/.test(name));
        }
        catch { /* ignore */ }
        const usbPath = usb ? usb[1]! : null;
        cards.push({
            index,
            id,
            name: head[4]!.trim(),
            longName,
            usbPath,
            capture,
            device: `hw:CARD=${id},DEV=0`,
            key: usbPath ? `usb:${usbPath}` : `hw:CARD=${id},DEV=0`
        });
    }
    return cards;
}

/* the stored device -> the ALSA name now (null: that USB sound card is not plugged in) */
export function resolveAudioDevice(stored: string | undefined): string | null {
    const value = stored && validAudioDevice(stored) ? stored : DEFAULT_AUDIO_DEVICE;
    if (!value.startsWith("usb:")) return value;
    const card = listAudioCards().find(c => c.usbPath === value.slice(4));
    return card ? card.device : null;
}

/* the card behind a stored device (for the list: which one is selected) */
export function selectedCardKey(stored: string | undefined): string | null {
    const value = stored && validAudioDevice(stored) ? stored : DEFAULT_AUDIO_DEVICE;
    if (value.startsWith("usb:")) return value;
    const id = /CARD=([A-Za-z0-9_]+)/.exec(value)?.[1];
    const card = listAudioCards().find(c => c.id === id);
    return card ? card.key : null;
}

export interface LevelResult {
    peakDb: number | null;      // dBFS, null = could not record
    rmsDb: number | null;
    error: string | null;
}

/* record 1 s from a card and measure the level (the card must be free) */
export function measureCard(device: string, sampleRate: number, channels: number): Promise<LevelResult> {
    return new Promise(resolve => {
        const run = (dev: string, ch: number, retry: boolean) => {
            const child = spawn("arecord", ["-D", dev, "-f", "S16_LE", "-r", String(sampleRate), "-c", String(ch), "-d", "1", "-t", "raw", "-q"], { stdio: ["ignore", "pipe", "pipe"] });
            const chunks: Buffer[] = [];
            let error = "";
            const timer = setTimeout(() => child.kill("SIGKILL"), 4000);
            child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
            child.stderr.on("data", (chunk: Buffer) => { error += chunk.toString(); });
            child.on("error", e => { error += e.message; });
            child.on("close", () => {
                clearTimeout(timer);
                const data = Buffer.concat(chunks);
                if (data.length < 200) {
                    /* hw: may refuse mono / the rate - try plughw once */
                    if (retry && dev.startsWith("hw:")) return run("plug" + dev, ch, false);
                    const busy = /busy/i.test(error);
                    return resolve({ peakDb: null, rmsDb: null, error: busy ? "in use" : (error.trim().split("\n").pop() || "no data").slice(0, 120) });
                }
                let peak = 0;
                let sum = 0;
                const n = Math.floor(data.length / 2);
                for (let i = 0; i < n; i++) {
                    const v = Math.abs(data.readInt16LE(i * 2)) / 32768;
                    if (v > peak) peak = v;
                    sum += v * v;
                }
                const db = (x: number) => (x > 1e-6 ? Math.round(20 * Math.log10(x)) : -120);
                resolve({ peakDb: db(peak), rmsDb: db(Math.sqrt(sum / Math.max(1, n))), error: null });
            });
        };
        run(device, channels, true);
    });
}

/* ------------------------------------------------------------------
 * ALSA mixer of a card: the capture control (e.g. 'Mic' of the USB
 * Audio CODEC). At 0 % or switched off the capture is silent even
 * when the radio sends audio.
 * ------------------------------------------------------------------ */

export interface MixerControl {
    name: string;               // e.g. Mic,0
    percent: number | null;     // capture volume
    on: boolean | null;         // capture switch
    agc?: boolean;              // "Auto Gain Control" switch
}

function amixer(args: string[]): Promise<string> {
    return new Promise(resolve => {
        const child = spawn("amixer", args, { stdio: ["ignore", "pipe", "pipe"] });
        let out = "";
        const timer = setTimeout(() => child.kill("SIGKILL"), 3000);
        child.stdout.on("data", (chunk: Buffer) => { out += chunk.toString(); });
        child.on("error", () => resolve(""));
        child.on("close", () => { clearTimeout(timer); resolve(out); });
    });
}

/* amixer -c CODEC scontents:
 *   Simple mixer control 'Mic',0
 *     Capabilities: cvolume cvolume-joined cswitch cswitch-joined
 *     Limits: Capture 0 - 16
 *     Mono: Capture 8 [50%] [11.00dB] [on]                        */
export async function readCaptureMixer(cardId: string): Promise<MixerControl[]> {
    if (!/^[A-Za-z0-9_]{1,32}$/.test(cardId)) return [];
    const text = await amixer(["-c", cardId, "scontents"]);
    const controls: MixerControl[] = [];
    for (const block of text.split(/^Simple mixer control /m).slice(1)) {
        const name = /^'([^']+)',(\d+)/.exec(block);
        if (!name) continue;
        const caps = /Capabilities:(.*)/.exec(block)?.[1] ?? "";
        if (/Auto Gain/i.test(name[1]!)) {
            const on = /\[(on|off)\]/.exec(block)?.[1];
            controls.push({ name: `${name[1]},${name[2]}`, percent: null, on: null, agc: on === "on" });
            continue;
        }
        if (!/\bc(volume|switch)/.test(caps)) continue;
        const line = /Capture\s+\d+\s+\[(\d+)%\][^\n]*?(?:\[(on|off)\])?\s*$/m.exec(block)
            ?? /Capture \[(on|off)\]/m.exec(block);
        const percent = line && /^\d+$/.test(line[1] ?? "") ? Number(line[1]) : null;
        const switchState = /\[(on|off)\]\s*$/m.exec(block)?.[1];
        controls.push({ name: `${name[1]},${name[2]}`, percent, on: switchState ? switchState === "on" : null });
    }
    return controls;
}

/* capture volume / switch of a card (e.g. Mic,0 to 80 % and on) */
export async function setCaptureMixer(cardId: string, control: string, percent: number): Promise<boolean> {
    if (!/^[A-Za-z0-9_]{1,32}$/.test(cardId) || !/^[A-Za-z0-9 _\-]{1,40},\d$/.test(control)) return false;
    const value = Math.max(0, Math.min(100, Math.round(percent)));
    const out = await amixer(["-c", cardId, "sset", control, `${value}%`, "cap"]);
    return out.length > 0;
}
