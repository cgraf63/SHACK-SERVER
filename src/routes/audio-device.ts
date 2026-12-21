import { Router } from "express";
import { DEMO_MODE } from "../services/demo/demo-mode.js";
import { settingsService } from "../services/settings/settings.service.js";
import { shackSettings } from "../config/settings.config.js";
import { listAudioCards, measureCard, selectedCardKey, resolveAudioDevice, validAudioDevice, DEFAULT_AUDIO_DEVICE } from "../services/audio/audio-devices.js";
import { audioSettings, liveAudioLevel, restartAudio } from "../services/audio/audio-ws.service.js";

/*
 * /api/audio-device - which sound card is the transceiver's RX audio
 * (remote audio, CW decoder, beacons, DX Hunter via TRX, TX audio).
 */

const router = Router();

function stored(): string {
    const audio = (settingsService.get() as { audio?: { device?: string } }).audio;
    return audio?.device || shackSettings.audio.device || DEFAULT_AUDIO_DEVICE;
}

router.get("/", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const live = liveAudioLevel();
    const current = resolveAudioDevice(stored());
    res.json({
        stored: stored(),
        selected: selectedCardKey(stored()),
        resolved: current,
        live,
        cards: listAudioCards().filter(card => card.capture).map(card => ({
            ...card,
            inUse: !!live && live.device.replace(/^plug/, "") === card.device
        }))
    });
});

/* 1 s level of every capture card (the one in use: the live level) */
router.post("/test", async (_req, res) => {
    if (DEMO_MODE) return res.json({ ok: false, results: [] });
    const { sampleRate, channels } = audioSettings();
    const live = liveAudioLevel();
    const results = [];
    for (const card of listAudioCards().filter(c => c.capture)) {
        if (live && live.device.replace(/^plug/, "") === card.device) {
            /* busy with the capture - its level is known */
            await new Promise(r => setTimeout(r, 1000));
            const now = liveAudioLevel();
            results.push({ key: card.key, peakDb: now?.peakDb ?? null, rmsDb: null, error: null, live: true });
            continue;
        }
        results.push({ key: card.key, ...(await measureCard(card.device, sampleRate, channels)), live: false });
    }
    res.json({ ok: true, results });
});

/* body: { device: "usb:usb-0000:01:00.0-1.3" | "hw:CARD=CODEC,DEV=0" } */
router.post("/", (req, res) => {
    if (DEMO_MODE) return res.json({ ok: false, message: "Not available in the demo version" });
    const device = String(req.body?.device ?? "");
    if (!validAudioDevice(device)) return res.status(400).json({ ok: false, message: "Invalid device" });
    const current = settingsService.get();
    const audio = { ...shackSettings.audio, ...((current as { audio?: object }).audio ?? {}), device };
    settingsService.update({ ...current, audio } as typeof current);
    restartAudio();
    res.json({ ok: true, device, resolved: resolveAudioDevice(device) });
});

export default router;
