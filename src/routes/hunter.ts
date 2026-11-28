import { Router } from "express";

import { dxHunter } from "../services/hunter/dx-hunter.service.js";


/*
 * DX Hunter
 *
 *   GET  /api/hunter           state, queue, results
 *   GET  /api/hunter/badges    { "CALL|band": { status, at, smeter } } for the dashboard
 *   POST /api/hunter/config    { enabled, cw, ssb, bands, cwSeconds, pauseMinutes }
 *   POST /api/hunter/clear     forget the results
 */

const router = Router();

router.get("/", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(dxHunter.state());
});

router.get("/badges", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(dxHunter.badges());
});

router.post("/config", (req, res) => {
    dxHunter.setConfig(req.body ?? {});
    res.json(dxHunter.state());
});

router.post("/clear", (_req, res) => {
    dxHunter.clear();
    res.json(dxHunter.state());
});

export default router;
