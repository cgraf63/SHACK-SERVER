import type { AudioMixerSettings } from "../../config/settings.config.js";
import { radioManager } from "../radio/radio-manager.js";
import { settingsService } from "../settings/settings.service.js";

/*
 * Bridge to the SHACK AUDIO MIXER (own Raspberry Pi, receive audio of up
 * to 4 transceivers): while a transceiver transmits, the mixer mutes its
 * receive channels - the operator does not hear the own signal through
 * the other receivers of the shack.
 *
 * Every 100 ms the transmit state of all mapped transceivers is read from
 * their CAT services - also of the transceivers that are not the active
 * one in the dropdown. A change is sent at once, otherwise the state is
 * repeated every 2 s (heartbeat). The mixer releases a mute by itself when
 * no message arrives for 10 s, so a crash here never leaves a receiver
 * muted.
 *
 *   GET http://audiomix.local:8080/api/tx?all=0,1,0,0   (channel 1..4)
 */

const CHANNELS = 4;
const TICK_MS = 100;
const HEARTBEAT_MS = 2000;
const RETRY_MS = 5000;
const REQUEST_TIMEOUT_MS = 1500;

interface TxSource {
    getTxState?(): boolean;
}

export interface AudioMixerStatus {
    enabled: boolean;
    connected: boolean;
    host: string;
    port: number;
    /* transmit state per mixer channel 1..4 */
    tx: boolean[];
    /* time of the last answer from the mixer (ms since epoch, 0 = never) */
    lastOkAt: number;
    error: string;
}

export interface AudioMixerTestResult {
    ok: boolean;
    message: string;
    /* channel names configured in the mixer */
    channels?: string[];
}

export function mixerUrl(config: Pick<AudioMixerSettings, "host" | "port">, path: string): string {

    // IPv6 addresses need brackets in a URL
    const host =
        config.host.includes(":") && !config.host.startsWith("[")
            ? `[${config.host}]`
            : config.host;

    return `http://${host}:${config.port}${path}`;

}

async function getJson(url: string): Promise<any> {

    const response = await fetch(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    return response.json();

}

function errorText(error: unknown): string {

    const err = error as { name?: string; message?: string; cause?: { code?: string; message?: string } };

    if (err?.name === "TimeoutError" || err?.name === "AbortError") return "no answer (timeout)";
    if (err?.cause?.code === "ENOTFOUND") return "host name not found";
    if (err?.cause?.code === "ECONNREFUSED") return "connection refused (mixer not running?)";
    if (err?.cause?.code === "EHOSTUNREACH") return "host unreachable";

    return err?.cause?.message || err?.message || String(error);

}

/* Settings → Audio mixer → Test: is the mixer there, what are its channels? */
export async function testAudioMixer(config: AudioMixerSettings): Promise<AudioMixerTestResult> {

    try {

        const state = await getJson(mixerUrl(config, "/api/state"));
        const channels: string[] = Array.isArray(state?.state?.ch)
            ? state.state.ch.map((ch: any, i: number) => String(ch?.name || `Channel ${i + 1}`))
            : [];

        if (channels.length !== CHANNELS) {
            return { ok: false, message: "Answer is not from a SHACK AUDIO MIXER" };
        }

        return {
            ok: true,
            message: `Connected - channels: ${channels.join(", ")}`,
            channels
        };

    }
    catch (error) {

        return { ok: false, message: `Mixer not reachable: ${errorText(error)}` };

    }

}


export class AudioMixerBridge {

    private config: AudioMixerSettings = settingsService.get().audioMixer;
    private timer: ReturnType<typeof setInterval> | null = null;

    private tx: boolean[] = new Array(CHANNELS).fill(false);
    private sent = "";
    private lastSentAt = 0;
    private retryAt = 0;
    private inFlight = false;

    private lastOkAt = 0;
    private error = "";
    private reachable: boolean | null = null;


    start(): void {

        settingsService.onUpdate(() => this.reconfigure());
        this.reconfigure();

    }

    stop(): void {

        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }

    }

    getStatus(): AudioMixerStatus {

        return {
            enabled: this.config.enabled,
            connected: this.config.enabled && Date.now() - this.lastOkAt < HEARTBEAT_MS * 3,
            host: this.config.host,
            port: this.config.port,
            tx: [...this.tx],
            lastOkAt: this.lastOkAt,
            error: this.error
        };

    }


    private reconfigure(): void {

        const old = this.config;
        const next = settingsService.get().audioMixer;

        this.config = next;

        const mixerChanged = old.host !== next.host || old.port !== next.port;

        // switched off or a different mixer: release the mutes on the old one
        if (old.enabled && (!next.enabled || mixerChanged)) {
            void this.send(old, "0,0,0,0", false);
        }

        // send the new state at once
        this.sent = "";
        this.retryAt = 0;

        if (mixerChanged) {
            this.lastOkAt = 0;
            this.error = "";
            this.reachable = null;
        }

        if (next.enabled && !this.timer) {
            console.log(`AUDIO MIXER: reporting transmit state to ${mixerUrl(next, "")}`);
            this.timer = setInterval(() => this.tick(), TICK_MS);
        }

        if (!next.enabled && this.timer) {
            clearInterval(this.timer);
            this.timer = null;
            this.tx = new Array(CHANNELS).fill(false);
            this.lastOkAt = 0;
            this.error = "";
            this.reachable = null;
        }

    }

    /* Transmit state per mixer channel from the CAT services (any transceiver, not only the active one) */
    private readTx(): boolean[] {

        const tx = new Array(CHANNELS).fill(false);

        for (const [radioId, channel] of Object.entries(this.config.channels)) {

            const radio = radioManager.getRadio(radioId) as TxSource | undefined;

            try {
                if (radio?.getTxState?.()) {
                    tx[channel - 1] = true;
                }
            }
            catch {
                // a driver error must not stop the others
            }

        }

        return tx;

    }

    private tick(): void {

        this.tx = this.readTx();

        const all = this.tx.map(on => (on ? "1" : "0")).join(",");
        const now = Date.now();

        if (this.inFlight) return;

        const changed = all !== this.sent;

        // mixer not reachable: try again every few seconds only
        if (now < this.retryAt) return;

        if (!changed && now - this.lastSentAt < HEARTBEAT_MS) return;

        this.lastSentAt = now;
        void this.send(this.config, all, true);

    }

    private async send(config: AudioMixerSettings, all: string, current: boolean): Promise<void> {

        if (current) this.inFlight = true;

        try {

            await getJson(mixerUrl(config, `/api/tx?all=${all}`));

            if (current) {
                this.sent = all;
                this.lastOkAt = Date.now();
                this.error = "";
                this.retryAt = 0;

                if (this.reachable !== true) {
                    console.log(`AUDIO MIXER: connected (${config.host}:${config.port})`);
                    this.reachable = true;
                }
            }

        }
        catch (error) {

            if (current) {
                this.sent = "";
                this.error = errorText(error);
                this.retryAt = Date.now() + RETRY_MS;

                if (this.reachable !== false) {
                    console.warn(`AUDIO MIXER: ${config.host}:${config.port} - ${this.error}`);
                    this.reachable = false;
                }
            }

        }
        finally {

            if (current) this.inFlight = false;

        }

    }

}


export const audioMixerBridge = new AudioMixerBridge();
