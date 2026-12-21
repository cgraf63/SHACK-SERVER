import "dotenv/config";

import express from "express";
import compression from "compression";
import cors from "cors";
import bestBandRouter from "./routes/best-band.js";
import radioRouter from "./routes/radio.js";
import radioConfigRouter from "./routes/radio-config.js";
import qsoRouter from "./routes/qso.js";
import watchlistRouter from "./routes/watchlist.js";
import systemRouter from "./routes/system.js";
import diagnosticsRouter from "./routes/diagnostics.js";
import settingsRouter from "./routes/settings.js";
import { DEMO_MODE, DEMO_LIMITS } from "./services/demo/demo-mode.js";
import { demoGuard, demoCounts } from "./services/demo/demo-guard.js";
import uploadsRouter from "./routes/uploads.js";
import lotwRouter from "./routes/lotw.js";
import wsjtxRouter from "./routes/wsjtx.js";
import rotatorRouter from "./routes/rotator.js";
import audioMixerRouter from "./routes/audio-mixer.js";
import audioDeviceRouter from "./routes/audio-device.js";
import ftx1Router from "./routes/ftx1.js";
import ic7300Router from "./routes/ic7300.js";
import qmxRouter from "./routes/qmx.js";
import rgoRouter from "./routes/rgo.js";
import beaconsRouter from "./routes/beacons.js";
import voiceRouter from "./routes/voice.js";
import whenRouter from "./routes/when.js";
import hunterRouter from "./routes/hunter.js";
import cwRouter from "./routes/cw.js";
import dxpeditionsRouter from "./routes/dxpeditions.js";
import backupRouter from "./routes/backup.js";
import neededRouter from "./routes/needed.js";
import dxccRouter from "./routes/dxcc.js";
import callCheckRouter from "./routes/callcheck.js";
import networkRouter from "./routes/network.js";
import indexRouter from "./routes/index.js";
import propagationRouter from "./routes/propagation.js";
import spotsRouter from "./routes/spots.js";
import stationRouter from "./routes/station.js";
import systemStatusRouter from "./routes/system-status.js";
import contestsRouter from "./routes/contests.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import rbnRouter from "./routes/rbn.js";
import sdrRouter from "./routes/sdr.js";

const __filename =
    fileURLToPath(import.meta.url);

const __dirname =
    path.dirname(__filename);


const app =
    express();






/*
    Middleware
*/

app.use(
    "/api/network",
    networkRouter
);


app.use(
    compression()
);


app.use(
    cors()
);


/*
    Body parsers

    IMPORTANT:
    These must be registered before
    routes that need req.body.
*/

app.use(
express.json({ limit: "1mb" })
);


app.use(
    express.urlencoded({
        extended: true
    })
);


/*
    Demo version (SHACK_DEMO=1): server-side limits before all routes,
    and /api/demo for the DEMO banner in the web interface.
*/

app.get(
    "/api/demo",
    (_req, res) => {
        res.set("Cache-Control", "no-store");
        res.json({
            demo: DEMO_MODE,
            limits: DEMO_LIMITS,
            counts: DEMO_MODE ? demoCounts() : null
        });
    }
);

if (DEMO_MODE) {
    app.use(demoGuard);
    console.log("DEMO MODE: limited demo version (SHACK_DEMO=1)");
}


/*
    API Routes
*/


// System
app.use(
    "/api/system",
    systemRouter
);


// Best Band
app.use(
    "/api/best-band",
    bestBandRouter
);


// Transceiver configuration (Settings → Transceivers)
app.use(
    "/api/radios",
    radioConfigRouter
);

// Radio
app.use(
    "/api",
    radioRouter
);


// QSO
app.use(
    "/api/qso",
    qsoRouter
);

app.use(
    "/api/watchlist",
    watchlistRouter
);


// Station
app.use(
    "/api/station",
    stationRouter
);


// Settings
app.use(
    "/api/settings",
    settingsRouter
);


// Online logbook uploads (QRZ.com, ...)
app.use(
    "/api/uploads",
    uploadsRouter
);

// ARRL Logbook of the World (certificate, confirmations)
app.use(
    "/api/lotw",
    lotwRouter
);


// WSJT-X / JTDX UDP interface
app.use(
    "/api/wsjtx",
    wsjtxRouter
);


// Yaesu FTX-1 remote page
app.use(
    "/api/ftx1",
    ftx1Router
);

// Icom IC-7300 remote page
app.use(
    "/api/ic7300",
    ic7300Router
);

// QRP Labs QMX / QMX+ remote page
app.use(
    "/api/qmx",
    qmxRouter
);

// RGO ONE remote page
app.use(
    "/api/rgo",
    rgoRouter
);

// DX Hunter (listens for needed stations)
app.use(
    "/api/hunter",
    hunterRouter
);

// "When can I work it?" (openings per entity and band)
app.use(
    "/api/when",
    whenRouter
);

// Voice keyer (SSB)
app.use(
    "/api/voice",
    voiceRouter
);

// Beacon monitor (NCDXF / IARU)
app.use(
    "/api/beacons",
    beaconsRouter
);

// CW decoder and CW sending (dashboard)
app.use(
    "/api/cw",
    cwRouter
);

// Antenna rotator (Hamlib rotctld)
app.use(
    "/api/rotator",
    rotatorRouter
);

// SHACK AUDIO MIXER: mute the receivers while transmitting
app.use(
    "/api/audio-mixer",
    audioMixerRouter
);

// RX audio sound card (which USB sound card is the transceiver)
app.use(
    "/api/audio-device",
    audioDeviceRouter
);

// DXpeditions (NG3K ADXO)
app.use(
    "/api/dxpeditions",
    dxpeditionsRouter
);

// Backup (Dropbox / NAS)
app.use(
    "/api/backup",
    backupRouter
);

// Needed alerts (new DXCC entity / band)
app.use(
    "/api/needed",
    neededRouter
);

// Call check while typing a callsign (Manual QSO)
app.use(
    "/api/callcheck",
    callCheckRouter
);

// DXCC table (entities x bands, worked / confirmed)
app.use(
    "/api/dxcc",
    dxccRouter
);


// Propagation
app.use(
    "/api/propagation",
    propagationRouter
);


// Live Spots
app.use(
    "/api/spots",
    spotsRouter
);


// RBN
app.use(
    "/api/sdr",
    sdrRouter
);

app.use(
    "/api/rbn",
    rbnRouter
);

// System Status
app.use(
    "/api/system-status",
    systemStatusRouter
);

/*


/*
    Contest Manager
*/

app.use(
    "/api/contests",
    contestsRouter
);

// Diagnostics
app.use(
    "/api/diagnostics",
    diagnosticsRouter
);

/*
    Static Frontend
*/

app.use(
    express.static(
        path.join(
            __dirname,
            "public"
        )
    )
);


/*
    Frontend Routes
*/


// Dashboard
app.use(
    "/",
    indexRouter
);


export default app;
