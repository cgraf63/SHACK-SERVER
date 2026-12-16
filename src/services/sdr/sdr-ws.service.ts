import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "node:http";
import { execFileSync, spawn, type ChildProcessByStdio } from "node:child_process";
import type { Readable, Writable } from "node:stream";
import { sdrAvailable } from "../system/capabilities.js";
import { SDR_BINARY } from "./sdr-binary.js";
import { CwDecoder } from "../cw/cw-decoder.js";
import { listRepeaters, saveRepeater, deleteRepeater, importRepeatersCsv, defaultShift } from "./repeaters.js";

const clients = new Set<WebSocket>();


const FFT_SIZE = 8192;
/*
 * Frame length is parsed from the stream header:
 * uint16 bins + bins * float32 (+ float32 center on sweep frames).
 */

/*
 * The native SDR process produces FFT frames much faster
 * than a browser waterfall needs.
 *
 * Limit the WebSocket stream to approximately 25 FPS.
 */
const STREAM_INTERVAL_MS = 40;
let lastBroadcastTime = 0;

let sdrProcess: ChildProcessByStdio<Writable, Readable, Readable> | null = null;
let rxBuffer = Buffer.alloc(0);


/* ------------------------------------------------------------------
 * Audio (DX Hunter): shack-sdr demodulates one frequency and writes
 * frames to file descriptor 3:
 *   uint16 samples, uint32 sample rate, int16 samples[]
 * Only the program built on the Pi (data/bin/shack-sdr) can do it.
 * ------------------------------------------------------------------ */

type SdrAudioListener = (pcm: Buffer, sampleRate: number) => void;
const audioListeners = new Set<SdrAudioListener>();
let audioBuffer: Buffer = Buffer.alloc(0);
let audioCapable = false;
let demodVersion = 0;           // 1: usb / lsb, 2: + cw and pass band
let hunterWants = false;
let userStoppedAt = 0;

function processSdrAudio(data: Buffer): void {
    audioBuffer = audioBuffer.length ? Buffer.concat([audioBuffer, data]) : data;
    while (audioBuffer.length >= 6) {
        const n = audioBuffer.readUInt16LE(0);
        const rate = audioBuffer.readUInt32LE(2);
        const len = 6 + n * 2;
        if (n === 0 || n > 4096 || rate < 1000 || rate > 100000) {
            audioBuffer = Buffer.alloc(0);      // out of step: drop, the next write starts a frame
            return;
        }
        if (audioBuffer.length < len) return;
        const pcm = Buffer.from(audioBuffer.subarray(6, len));
        audioBuffer = audioBuffer.subarray(len);
        for (const listener of audioListeners) {
            try { listener(pcm, rate); } catch { /* listener error */ }
        }
    }
}

export function subscribeSdrAudio(listener: SdrAudioListener): () => void {
    audioListeners.add(listener);
    return () => { audioListeners.delete(listener); };
}

/* the running shack-sdr can demodulate (it said so at start) */
export function sdrAudioCapable(): boolean {
    return audioCapable;
}

export function sdrRunning(): boolean {
    return sdrProcess !== null;
}

/* browser pages that use the SDR (the hunter must not move it then) */
export function sdrViewers(): number {
    let count = scopeWants ? 1 : 0;
    for (const client of clients) if (wanting.get(client) !== false) count++;
    return count;
}

/* browser pages that show the SDR waterfall (they move the SDR themselves) */
export function sdrBrowserViewers(): number {
    let count = 0;
    for (const client of clients) if (wanting.get(client) !== false) count++;
    return count;
}

/* DISCONNECT on the SDR page (for everybody) - the hunter waits then */
export function sdrStoppedByUserAt(): number {
    return userStoppedAt;
}

/* the hunter needs the SDR (starts it) / no longer (stops it, if nobody else) */
export function sdrForHunter(want: boolean): void {
    if (hunterWants === want) {
        if (want && !sdrProcess) void startSdrProcess();
        return;
    }
    hunterWants = want;
    if (!want && !listen) sdrCommand("demod 0 off");
    updateSdr(want ? "connect" : "request");
}

/*
 * The spectrum (FFT) only while a page shows the waterfall or a scan
 * runs - for the hunter alone shack-sdr only demodulates (much less CPU).
 */
let fftSent: boolean | null = null;

function syncFft(): void {
    if (!sdrProcess) {
        fftSent = null;
        return;
    }
    const need = sdrViewers() > 0 || sweepRunning() || spectrumListeners.size > 0;
    if (need === fftSent) return;
    fftSent = need;
    sdrCommand(`fft ${need ? 1 : 0}`);
}

export function sdrCommand(line: string): void {
    if (!sdrProcess?.stdin) return;
    noteCommand(line);
    try { sdrProcess.stdin.write(line.endsWith("\n") ? line : `${line}\n`); } catch { /* process gone */ }
}


/* ------------------------------------------------------------------
 * Spectrum for other pages (IC-7600 scope): the same FFT the waterfall
 * gets, with the SDR centre and sample rate it belongs to.
 * ------------------------------------------------------------------ */

type SpectrumListener = (db: Float32Array, centerHz: number, fsHz: number) => void;
const spectrumListeners = new Set<SpectrumListener>();
let centerHz = 14_100_000;      // shack-sdr starts on 14.1 MHz
let fsHz = 2_000_000;
let scopeWants = false;
let lastSpectrumAt = 0;

/* what the SDR is tuned to: from every command sent */
function noteCommand(line: string): void {
    const freq = /^freq\s+([\d.]+)/.exec(line);
    if (freq) centerHz = Number(freq[1]);
    const fs = /^fs\s+([\d.]+)/.exec(line);
    if (fs) fsHz = Number(fs[1]);
}


/* ------------------------------------------------------------------
 * Listening on the SDR page: shack-sdr demodulates one frequency
 * (USB, LSB, CW, FM with squelch for 2 m / 70 cm, AM for air band / broadcast), the audio goes to the pages that listen (binary
 * frames: uint16 0 = audio, uint32 sample rate, int16 samples[],
 * ~50 ms each); in CW the own CW decoder reads along and sends the
 * text. One receiver for all pages (like the SDR centre): the last
 * page that tunes decides, every page shows it.
 * ------------------------------------------------------------------ */

type ListenMode = "usb" | "lsb" | "cw" | "fm" | "am";

interface ListenState {
    hz: number;
    mode: ListenMode;
    bw: number;                 // Hz: SSB 1800 / 2400 / 2800, CW 250 / 500 / 1000, FM 12500 / 25000
    squelch: boolean;           // FM
    tone: number;               // FM tone squelch: wanted CTCSS, Hz (0 = off)
}

const CW_PITCH = 600;
const AUDIO_CHUNK = 800;        // samples per frame to the browser (50 ms at 16 kHz)
const MAX_BUFFERED = 256 * 1024;

let listen: ListenState | null = null;
const listeners = new Set<WebSocket>();
let listenState: "ok" | "outside" | "no-audio" | "no-fm" | "no-am" | "starting" = "starting";
let ctcssHeard: number | null = null;  // last subtone received on this frequency, Hz
let ctcssLive = false;                  // ... and it is there right now
let listenUnsub: (() => void) | null = null;
let pcmChunks: Buffer[] = [];
let pcmSamples = 0;
let cwDecoder: CwDecoder | null = null;
let cwText = "";
let cwSentAt = 0;

function passBand(state: ListenState): [number, number] {
    if (state.mode === "cw") {
        const half = Math.max(100, Math.min(600, state.bw / 2));
        return [CW_PITCH - half, CW_PITCH + half];
    }
    const bw = Math.max(1200, Math.min(3200, state.bw));
    const lo = bw >= 2800 ? 200 : 300;
    return [lo, lo + bw];
}

/* the demodulator to the listening frequency (after every tune / centre / fs change) */
function applyListen(): void {
    if (!listen || !sdrProcess) return;
    if (!audioCapable) {
        listenState = "no-audio";
        sendListenStatus();
        return;
    }
    const cw = listen.mode === "cw";
    const offset = listen.hz - centerHz - (cw ? CW_PITCH : 0);
    if (Math.abs(offset) > fsHz * 0.45) {
        listenState = "outside";
        sdrCommand("demod 0 off");
        sendListenStatus();
        return;
    }
    if (listen.mode === "am") {
        if (demodVersion < 5) {
            listenState = "no-am";
            sdrCommand("demod 0 off");
            sendListenStatus();
            return;
        }
        sdrCommand(`demod ${Math.round(offset)} am 0 ${listen.bw >= 7000 ? 8000 : 6000}`);
        listenState = "ok";
        sendListenStatus();
        return;
    }
    if (listen.mode === "fm") {
        if (demodVersion < 3) {
            listenState = "no-fm";
            sdrCommand("demod 0 off");
            sendListenStatus();
            return;
        }
        const tone = demodVersion >= 4 && listen.tone > 0 ? Math.round(listen.tone * 10) : 0;
        sdrCommand(`demod ${Math.round(offset)} fm ${listen.squelch ? 1 : 0} ${listen.bw >= 20000 ? 25000 : 12500} ${tone}`);
        listenState = "ok";
        sendListenStatus();
        return;
    }
    const [lo, hi] = passBand(listen);
    if (demodVersion >= 2) sdrCommand(`demod ${Math.round(offset)} ${listen.mode} ${lo} ${hi}`);
    else sdrCommand(`demod ${Math.round(offset)} ${listen.mode === "lsb" ? "lsb" : "usb"}`);   // older program: CW = USB, 300-2700 Hz
    listenState = "ok";
    sendListenStatus();
}

function listenStatus(): object {
    return {
        type: "listen",
        on: !!listen,
        freq: listen?.hz ?? null,
        mode: listen?.mode ?? null,
        bw: listen?.bw ?? null,
        squelch: listen?.squelch ?? true,
        tone: listen?.tone ?? 0,
        ctcss: listen?.mode === "fm" ? ctcssHeard : null,
        ctcssLive: listen?.mode === "fm" && ctcssLive,
        ctcssCapable: demodVersion >= 4,
        state: listen ? listenState : "off",
        listening: listeners.size,
        cwFilter: demodVersion >= 2,
        fm: demodVersion >= 3,
        am: demodVersion >= 5,
        centerHz,
        fsHz
    };
}

function sendListenStatus(): void {
    const text = JSON.stringify(listenStatus());
    for (const client of clients) {
        if (client.readyState === WebSocket.OPEN) client.send(text);
    }
}

function onListenAudio(pcm: Buffer, rate: number): void {
    if (!listen || listenState !== "ok") return;
    if (listen.mode === "cw") {
        if (!cwDecoder) {
            cwDecoder = new CwDecoder(rate, char => { cwText += char; });
            cwDecoder.setPitch(0);
        }
        cwDecoder.feed(pcm, 1);
        const now = Date.now();
        if (cwText && now - cwSentAt > 250) {
            const stats = cwDecoder.stats();
            const text = JSON.stringify({ type: "cw", text: cwText, wpm: stats.wpm, tone: stats.tone, signal: stats.signal });
            cwText = "";
            cwSentAt = now;
            for (const client of listeners) if (client.readyState === WebSocket.OPEN) client.send(text);
        }
    }
    pcmChunks.push(pcm);
    pcmSamples += pcm.length / 2;
    if (pcmSamples < AUDIO_CHUNK) return;
    const frame = Buffer.alloc(6 + pcmSamples * 2);
    frame.writeUInt16LE(0, 0);
    frame.writeUInt32LE(rate, 2);
    Buffer.concat(pcmChunks).copy(frame, 6);
    pcmChunks = [];
    pcmSamples = 0;
    for (const client of listeners) {
        // a slow connection: drop audio instead of piling it up (latency)
        if (client.readyState === WebSocket.OPEN && client.bufferedAmount < MAX_BUFFERED) client.send(frame);
    }
}

function setListen(socket: WebSocket, command: { freq?: unknown; mode?: unknown; bw?: unknown; squelch?: unknown; tone?: unknown }): void {
    const mode = String(command.mode ?? "").toLowerCase();
    const hz = Number(command.freq);
    if (!["usb", "lsb", "cw", "fm", "am"].includes(mode) || !Number.isFinite(hz) || hz < 1e6 || hz > 2e9) return;
    const bw = Number(command.bw);
    const changedMode = listen?.mode !== mode;
    const previousHz = listen?.hz ?? 0;
    listen = {
        hz: Math.round(hz),
        mode: mode as ListenMode,
        bw: Number.isFinite(bw) && bw > 0 ? bw : (mode === "cw" ? 500 : mode === "fm" ? 12500 : mode === "am" ? 6000 : 2400),
        squelch: command.squelch !== false,
        tone: Number.isFinite(Number(command.tone)) && Number(command.tone) >= 60 && Number(command.tone) <= 260 ? Number(command.tone) : 0
    };
    if (changedMode || Math.abs(previousHz - listen.hz) > 5000) {
        ctcssHeard = null;
        ctcssLive = false;
    }
    if (changedMode) {
        cwDecoder = null;
        cwText = "";
    }
    listeners.add(socket);
    if (!listenUnsub) listenUnsub = subscribeSdrAudio(onListenAudio);
    applyListen();
}

function sendRepeaters(target: WebSocket | null, extra: object = {}): void {
    const text = JSON.stringify({ type: "repeaters", list: listRepeaters(), ...extra });
    for (const client of target ? [target] : clients) {
        if (client.readyState === WebSocket.OPEN) client.send(text);
    }
}

function handleRepeaters(socket: WebSocket, command: Record<string, unknown>): void {
    try {
        if (command.type === "repeaters_get") {
            sendRepeaters(socket);
        }
        else if (command.type === "repeater_save") {
            const raw = (command.repeater ?? {}) as Record<string, unknown>;
            const out = Number(raw.out);
            const saved = saveRepeater({ ...raw, shift: raw.shift ?? defaultShift(out) });
            sendRepeaters(null);
            socket.send(JSON.stringify({ type: "repeater_result", ok: !!saved, text: saved ? `Saved ${saved.name}` : "Not saved (frequency?)", id: saved?.id ?? null }));
        }
        else if (command.type === "repeater_delete") {
            const ok = deleteRepeater(String(command.id ?? ""));
            sendRepeaters(null);
            socket.send(JSON.stringify({ type: "repeater_result", ok, text: ok ? "Deleted" : "Not found" }));
        }
        else if (command.type === "repeaters_import") {
            const csv = String(command.csv ?? "");
            if (csv.length > 2_000_000) throw new Error("file too large (max. 2 MB)");
            const result = importRepeatersCsv(csv);
            sendRepeaters(null);
            socket.send(JSON.stringify({
                type: "repeater_result",
                ok: result.added + result.updated > 0,
                text: `Import (${result.format}): ${result.added} added, ${result.updated} updated, ${result.skipped} skipped`
            }));
        }
    }
    catch (error) {
        socket.send(JSON.stringify({ type: "repeater_result", ok: false, text: "Repeater list: " + (error instanceof Error ? error.message : String(error)) }));
    }
}

function stopListen(socket: WebSocket): void {
    if (!listeners.delete(socket)) return;
    if (listeners.size > 0) {
        sendListenStatus();
        return;
    }
    listen = null;
    listenUnsub?.();
    listenUnsub = null;
    pcmChunks = [];
    pcmSamples = 0;
    cwDecoder = null;
    cwText = "";
    if (!hunterWants) sdrCommand("demod 0 off");
    sendListenStatus();
}

export function sdrCenter(): { centerHz: number; fsHz: number } {
    return { centerHz, fsHz };
}

export function subscribeSdrSpectrum(listener: SpectrumListener): () => void {
    spectrumListeners.add(listener);
    syncFft();
    return () => {
        spectrumListeners.delete(listener);
        syncFft();
    };
}

/* a transceiver page shows a scope made from the SDR: keep it running */
export function sdrForScope(want: boolean): void {
    if (scopeWants === want) {
        if (want && !sdrProcess) void startSdrProcess();
        return;
    }
    scopeWants = want;
    updateSdr(want ? "connect" : "request");
}

function emitSpectrum(frame: Buffer): void {
    const now = Date.now();
    if (!spectrumListeners.size || now - lastSpectrumAt < 50) return;
    lastSpectrumAt = now;
    const bins = frame.readUInt16LE(0);
    const db = new Float32Array(bins);
    for (let i = 0; i < bins; i++) db[i] = frame.readFloatLE(2 + i * 4);
    for (const listener of spectrumListeners) {
        try { listener(db, centerHz, fsHz); } catch { /* listener error */ }
    }
}

function broadcastSpectrum(frame: Buffer): void {

    for (const client of clients) {

        if (client.readyState !== WebSocket.OPEN) {
            continue;
        }

        client.send(frame);
    }
}

function processSdrData(data: Buffer): void {

    rxBuffer = Buffer.concat([
        rxBuffer,
        data
    ]);

    for (;;) {

        if (rxBuffer.length < 2) {
            break;
        }

        const bins =
            rxBuffer.readUInt16LE(0);

        if (bins === 0 || bins > 65535) {
            console.error(
                `SDR WS: invalid bin count ${bins}`
            );
            rxBuffer = Buffer.alloc(0);
            break;
        }

        /*
         * Sweep frames (512 bins) carry the hop's
         * center frequency as trailing float32.
         */
        const frameLen =
            2 + bins * 4 + (bins === 512 ? 4 : 0);

        if (rxBuffer.length < frameLen) {
            break;
        }

        const frame =
            rxBuffer.subarray(
                0,
                frameLen
            );

        rxBuffer =
            rxBuffer.subarray(
                frameLen
            );

        if (bins !== 512) emitSpectrum(frame);

        const now = Date.now();

        if (now - lastBroadcastTime < STREAM_INTERVAL_MS) {
            continue;
        }

        lastBroadcastTime = now;
        broadcastSpectrum(frame);
    }
}

/*
 * The RSP1B runs only while it is needed - the native process takes a
 * whole CPU core while streaming:
 *   - every connected page "wants" the SDR, unless it sent "sdr_stop"
 *     (DISCONNECT on /sdr, or a remote page hidden for 60 s)
 *   - nobody wants it any more: stop at once after "sdr_stop", 60 s
 *     after the last page closed (a reload does not restart it)
 *   - a FULL SCAN keeps it running (until scan_stop, at most 15 min)
 */
const IDLE_STOP_MS = 60_000;
const SWEEP_MAX_MS = 15 * 60_000;
const KILL_AFTER_MS = 5_000;

const wanting = new WeakMap<WebSocket, boolean>();
let idleTimer: NodeJS.Timeout | null = null;
let sweepUntil = 0;
let stopping: Promise<void> | null = null;
let orphansChecked = false;

function wantedBy(): number {
    let count = (hunterWants ? 1 : 0) + (scopeWants ? 1 : 0);
    for (const client of clients) {
        if (wanting.get(client) !== false) count++;
    }
    return count;
}

function sweepRunning(): boolean {
    return sweepUntil > Date.now();
}

export function sdrStatus() {
    return {
        running: !!sdrProcess,
        pid: sdrProcess?.pid ?? null,
        clients: clients.size,
        wantedBy: wantedBy(),
        sweep: sweepRunning(),
        autoStopInSeconds: idleTimer ? Math.round(IDLE_STOP_MS / 1000) : null
    };
}

function broadcastStatus(): void {
    syncFft();

    const status = sdrStatus();

    for (const client of clients) {
        if (client.readyState !== WebSocket.OPEN) continue;
        client.send(JSON.stringify({
            type: "sdr-status",
            status: status.running ? "running" : "stopped",
            wanted: wanting.get(client) !== false,
            clients: status.clients,
            wantedBy: status.wantedBy,
            sweep: status.sweep,
            centerHz,
            fsHz
        }));
    }

}

/* a shack-sdr left over from an earlier server run (would block the RSP1B) */
function killOrphans(): void {

    if (orphansChecked) return;
    orphansChecked = true;

    try {
        execFileSync("pkill", ["-x", "shack-sdr"], { stdio: "ignore", timeout: 3000 });
        console.log("SDR: stopped a leftover shack-sdr process");
    }
    catch {
        // none running (pkill exit 1)
    }

}

let starting = false;

async function startSdrProcess(): Promise<void> {

    if (starting || sdrProcess) return;

    // Pi with little RAM (Pi Zero 2 W): no SDR
    if (!sdrAvailable()) {
        console.log("SDR: not available on this Pi (less than 768 MB RAM, e.g. Pi Zero 2 W) - not started");
        return;
    }

    starting = true;

    try {
        if (stopping) await stopping;
    }
    finally {
        starting = false;
    }

    // stopped meanwhile by everybody, or started by another call
    if (sdrProcess || wantedBy() === 0) {
        return;
    }

    killOrphans();

    console.log(
        "SDR: starting native SDR process"
    );

    const child =
        spawn(
            SDR_BINARY,
            [],
            {
                stdio: [
                    "pipe",
                    "pipe",
                    "pipe",
                    "pipe"      // fd 3: audio of the demodulator
                ]
            }
        ) as unknown as ChildProcessByStdio<Writable, Readable, Readable>;

    sdrProcess = child;
    fftSent = null;
    audioCapable = false;
    demodVersion = 0;
    audioBuffer = Buffer.alloc(0);
    const audioPipe = (child as unknown as { stdio: Array<Readable | null> }).stdio[3];
    audioPipe?.on("data", (data: Buffer) => processSdrAudio(data));
    audioPipe?.on("error", () => { /* process gone */ });

    child.stdout.on(
        "data",
        (data: Buffer) => {
            processSdrData(data);
        }
    );

    child.stderr.on(
        "data",
        (data: Buffer) => {

            const message =
                data.toString().trim();

            /* received subtone (FM): "ctcss <0.1 Hz>" */
            let toneLine = false;
            for (const match of message.matchAll(/^ctcss (\d+)$/gm)) {
                toneLine = true;
                const tenths = Number(match[1]);
                if (tenths > 0) ctcssHeard = tenths / 10;
                ctcssLive = tenths > 0;
                sendListenStatus();
            }
            if (toneLine && /^(ctcss \d+\s*)+$/.test(message)) return;

            if (message) {
                if (message.includes("audio demodulator")) {
                    audioCapable = true;
                    demodVersion = /demodulator v(\d+)/.exec(message) ? Number(/demodulator v(\d+)/.exec(message)![1]) : 1;
                    applyListen();      // a page listened before the program was up
                }
                console.log(
                    `[SDR] ${message}`
                );
            }
        }
    );

    child.stdin.on("error", () => { /* process gone */ });

    child.on(
        "error",
        (error) => {

            console.error(
                "SDR: native process error:",
                error
            );

            if (sdrProcess === child) sdrProcess = null;
            rxBuffer = Buffer.alloc(0);
            broadcastStatus();
        }
    );

    child.on(
        "exit",
        (code, signal) => {

            console.log(
                `SDR: native process exited code=${code} signal=${signal}`
            );

            if (sdrProcess === child) sdrProcess = null;
            rxBuffer = Buffer.alloc(0);
            broadcastStatus();
        }
    );

    broadcastStatus();
}

/* SIGTERM, wait for the exit; SIGKILL when it hangs (SDRplay API) */
function stopSdrProcess(reason = ""): Promise<void> {

    if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
    }

    const child = sdrProcess;

    if (!child) {
        return stopping ?? Promise.resolve();
    }

    console.log(
        `SDR: stopping native SDR process${reason ? ` (${reason})` : ""}`
    );

    sdrProcess = null;
    sweepUntil = 0;

    stopping = new Promise<void>(resolve => {

        const done = () => {
            clearTimeout(killer);
            stopping = null;
            resolve();
        };

        const killer = setTimeout(() => {
            console.warn("SDR: native process did not stop - SIGKILL");
            try { child.kill("SIGKILL"); } catch { /* gone */ }
        }, KILL_AFTER_MS);

        if (child.exitCode !== null || child.signalCode !== null) {
            done();
            return;
        }

        child.once("exit", done);

        try { child.kill("SIGTERM"); } catch { done(); }

    });

    broadcastStatus();

    return stopping;
}

/* after every change: start, stop now, or stop in 60 s */
function updateSdr(trigger: "request" | "disconnect" | "connect"): void {

    if (wantedBy() > 0) {
        if (idleTimer) {
            clearTimeout(idleTimer);
            idleTimer = null;
        }
        void startSdrProcess();
        return;
    }

    if (!sdrProcess) return;

    if (sweepRunning()) {
        // FULL SCAN still running: check again later
        if (!idleTimer) {
            idleTimer = setTimeout(() => {
                idleTimer = null;
                updateSdr("disconnect");
            }, Math.min(IDLE_STOP_MS, sweepUntil - Date.now() + 1000));
        }
        return;
    }

    if (trigger === "request") {
        void stopSdrProcess("stopped by the user");
        return;
    }

    if (!idleTimer) {
        console.log(`SDR: nobody uses the SDR - stopping in ${IDLE_STOP_MS / 1000} s`);
        idleTimer = setTimeout(() => {
            idleTimer = null;
            if (wantedBy() === 0 && !sweepRunning()) void stopSdrProcess("idle");
            else updateSdr("disconnect");
        }, IDLE_STOP_MS);
        broadcastStatus();
    }

}

export function startSdrWebSocket(server: Server): void {

    const wss =
        new WebSocketServer({
            noServer: true
        });

    server.on(
        "upgrade",
        (request, socket, head) => {

            const pathname =
                new URL(
                    request.url ?? "/",
                    "http://localhost"
                ).pathname;

            if (pathname !== "/sdr") {
                return;
            }

            wss.handleUpgrade(
                request,
                socket,
                head,
                (ws) => {

                    wss.emit(
                        "connection",
                        ws,
                        request
                    );
                }
            );
        }
    );

    /*
     * Heartbeat: a page whose connection died without a close (laptop
     * lid closed, phone asleep, WiFi gone) would keep the RSP1B running
     * for ever. Every 30 s a ping; no pong until the next one -> gone.
     */
    const alive = new WeakMap<WebSocket, boolean>();

    setInterval(() => {
        for (const client of clients) {
            if (alive.get(client) === false) {
                console.log("SDR WS: no answer from a page - connection closed");
                clients.delete(client);
                try { client.terminate(); } catch { /* gone */ }
                updateSdr("disconnect");
                broadcastStatus();
                continue;
            }
            alive.set(client, false);
            try { client.ping(); } catch { /* closed */ }
        }
    }, 30_000).unref();

    wss.on(
        "connection",
        (socket, request: { url?: string }) => {

            alive.set(socket, true);
            socket.on("pong", () => alive.set(socket, true));

            console.log(
                "SDR WS: client connected"
            );

            clients.add(socket);

            console.log(
                `SDR WS: clients=${clients.size}`
            );

            /* "?standby=1": only status, the page was stopped (DISCONNECT) */
            const standby =
                new URL(request?.url ?? "/sdr", "http://localhost").searchParams.get("standby") === "1";

            wanting.set(socket, !standby);

            /* start the RSP1B (or keep it running) */
            updateSdr("connect");
            broadcastStatus();
            socket.send(JSON.stringify(listenStatus()));

            /*
             * JSON-Kommandos vom Browser an den
             * nativen SDR-Prozess weiterleiten.
             */
            socket.on(
                "message",
                (data) => {

                    let text: string;

                    try {
                        text = data.toString();
                    } catch (_) {
                        return;
                    }

                    let command: any;

                    try {
                        command = JSON.parse(text);
                    } catch (_) {
                        return;
                    }

                    /*
                     * DISCONNECT on /sdr ("all": true) is the main switch:
                     * the RSP1B stops for every page. A page gets it
                     * again with CONNECT, a reload or when it is shown again.
                     */
                    if (command.type === "sdr_stop" && command.all === true) {
                        for (const client of clients) wanting.set(client, false);
                        hunterWants = false;
                        userStoppedAt = Date.now();
                        sweepUntil = 0;
                        void stopSdrProcess("DISCONNECT by the user");
                        broadcastStatus();
                        return;
                    }

                    /* CONNECT / DISCONNECT on /sdr, idle remote pages */
                    if (command.type === "sdr_stop" || command.type === "sdr_start") {
                        wanting.set(socket, command.type === "sdr_start");
                        updateSdr("request");
                        broadcastStatus();
                        if (command.type === "sdr_stop" && sdrProcess && wantedBy() > 0) {
                            socket.send(JSON.stringify({
                                type: "info",
                                text: `SDR keeps running - still used by ${wantedBy()} other page(s) (e.g. a remote page)`
                            }));
                        }
                        return;
                    }

                    if (command.type === "listen") {
                        setListen(socket, command);
                        return;
                    }
                    if (command.type === "listen_stop") {
                        stopListen(socket);
                        return;
                    }

                    /* repeater list (data/repeaters.json) */
                    if (typeof command.type === "string" && command.type.startsWith("repeater")) {
                        handleRepeaters(socket, command);
                        return;
                    }

                    if (command.type === "scan") sweepUntil = Date.now() + SWEEP_MAX_MS;
                    if (command.type === "scan_stop") sweepUntil = 0;

                    if (!sdrProcess || !sdrProcess.stdin) {
                        return;
                    }

                    let line: string | null = null;

                    switch (command.type) {

                        case "center":
                        case "tune":
                            if (typeof command.freq === "number") {
                                line = `freq ${command.freq}\n`;
                            }
                            break;

                        case "gain": {
                            const grdb =
                                typeof command.if === "number"
                                    ? command.if
                                    : 40;
                            const lna =
                                typeof command.lna === "number"
                                    ? command.lna
                                    : 0;
                            line = `gain ${grdb} ${lna}\n`;
                            break;
                        }

                        case "start":
                            if (typeof command.sample_rate === "number") {
                                line = `fs ${command.sample_rate}\n`;
                            }
                            break;

                        case "scan":
                            if (
                                typeof command.start === "number" &&
                                typeof command.stop === "number" &&
                                typeof command.step === "number"
                            ) {
                                line = `sweep ${command.start} ${command.stop} ${command.step}\n`;
                            }
                            break;

                        case "scan_stop":
                            line = "sweep_stop\n";
                            break;

                        case "stop":
                            /*
                             * Stream-Stop nicht an das Geraet
                             * durchreichen; der Prozess dient
                             * allen verbundenen Clients.
                             */
                            break;

                        default:
                            socket.send(
                                JSON.stringify({
                                    type: "info",
                                    text: `Command not supported: ${command.type}`
                                })
                            );
                            return;
                    }

                    if (line) {
                        noteCommand(line);
                        sdrProcess.stdin.write(line);
                        // the SDR moved: keep the listening frequency (new offset)
                        if (listen && /^(freq|fs) /.test(line)) applyListen();
                        if (/^(freq|fs) /.test(line)) sendListenStatus();
                    }
                }
            );

            socket.on(
                "close",
                () => {

                    clients.delete(socket);
                    stopListen(socket);

                    console.log(
                        `SDR WS: client disconnected, clients=${clients.size}`
                    );

                    /* nobody left: stop in 60 s (a page reload does not restart the RSP1B) */
                    updateSdr("disconnect");
                    broadcastStatus();
                }
            );

            socket.on(
                "error",
                () => {

                    clients.delete(socket);
                    stopListen(socket);
                    updateSdr("disconnect");
                }
            );
        }
    );

    /*
     * Make sure PM2 shutdown also stops the
     * native SDR process.
     */
    /*
     * pm2 stop / restart: stop the native SDR process too, then exit
     * (a signal listener would otherwise keep Node running until pm2
     * kills it - and leave shack-sdr behind).
     */
    const shutdown = () => {
        void stopSdrProcess("shutdown").finally(() => process.exit(0));
    };

    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);

    console.log(
        "SDR WS: listening on /sdr"
    );
}
