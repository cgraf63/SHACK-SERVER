import { Router } from "express";
import { audioMixerBridge, testAudioMixer } from "../services/audio-mixer/audio-mixer.service.js";
import { DEMO_MODE } from "../services/demo/demo-mode.js";
import { normalizeAudioMixer } from "../services/settings/settings.service.js";

/*
 * /api/audio-mixer - SHACK AUDIO MIXER (mute the receivers while transmitting)
 */

const router = Router();

router.get("/status", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(audioMixerBridge.getStatus());
});

/* Settings → Audio mixer → Test, body: { host, port } */
router.post("/test", async (req, res) => {

    if (DEMO_MODE) {
        return res.json({ ok: false, message: "Not available in the demo version" });
    }

    res.json(await testAudioMixer(normalizeAudioMixer({ ...(req.body ?? {}), enabled: true })));

});

export default router;
