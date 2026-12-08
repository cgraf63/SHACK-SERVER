import { lotwDownload } from "./services/lotw/lotw-download.service.js";
import app from './app.js';
import { callCheckService } from "./services/callcheck/call-check.service.js";
import { DEMO_MODE } from "./services/demo/demo-mode.js";
import { seedDemoData } from "./services/demo/demo-data.js";
import { createServer } from "node:http";
import { startAudioWebSocket } from "./services/audio/audio-ws.service.js";
import { startSdrWebSocket } from "./services/sdr/sdr-ws.service.js";
import { startIc7300ScopeWebSocket } from "./services/radio/ic7300-scope-ws.js";

import {
    fusionEngine
} from './services/fusion/fusion-instance.js';

import {
    sourceManager,
    sourceStatus
} from "./services/sources/source-manager-instance.js";

import {
    radioManager
} from "./services/radio/radio-manager.js";

import {
    sotaPotaService
} from "./services/activities/sota-pota-instance.js";

import {
    uploadQueue
} from "./services/upload/upload-queue.service.js";

import {
    wsjtxService
} from "./services/wsjtx/wsjtx.service.js";

import {
    rotatorService
} from "./services/rotator/rotator.service.js";

import {
    audioMixerBridge
} from "./services/audio-mixer/audio-mixer.service.js";

import {
    dxpeditionService
} from "./services/dxpeditions/dxpedition.service.js";

import {
    backupService
} from "./services/backup/backup.service.js";

import {
    watchNotifier
} from "./services/notifications/watch-notifier.service.js";

import {
    neededNotifier
} from "./services/needed/needed-notifier.service.js";

import {
    attachHeardService
} from "./services/needed/heard.service.js";

import {
    pskReporterService
} from "./services/needed/pskreporter.service.js";

import "./services/rbn/rbn-instance.js";

import "./services/telnet/telnet-server.js";
radioManager.start();

/* call check while typing (Manual QSO): SCP database, weekly */
callCheckService.start();

sotaPotaService.start();

/* DXpeditions list (NG3K ADXO, refreshed every 6 hours; also in the demo) */
dxpeditionService.start();

if (DEMO_MODE) {

    /* Demo version: sample data, no uploads, no WSJT-X */
    seedDemoData();

}
else {

    /* Online logbook uploads (QRZ.com, Club Log, LoTW) */
    uploadQueue.start();

    /* LoTW confirmations (every 6 hours, accounts with a LoTW login) */
    lotwDownload.start();

    /* WSJT-X / JTDX: QSOs logged there arrive via UDP */
    wsjtxService.start();

    /* Antenna rotator (Hamlib rotctld) */
    rotatorService.start();

    /* SHACK AUDIO MIXER: transmit state of all transceivers -> mute receivers */
    audioMixerBridge.start();

    /* Backup (daily, Settings -> Backup) */
    backupService.start();

    /* Watch list: push notification when a watched callsign is spotted */
    watchNotifier.start(fusionEngine);

    /* Needed alerts (new DXCC entity / band) and "heard near you" */
    attachHeardService(fusionEngine);
    neededNotifier.start(fusionEngine);

    /* PSK Reporter live feed for "heard near you" (Settings, optional) */
    pskReporterService.start();

}


const PORT =
    Number(process.env.PORT) || 3000;



/*
    Start data sources
*/
app.get(
    "/api/source-status",
    (req, res) => {

        res.json(
            sourceStatus.getStatus()
        );

    }
);

app.get(
    "/api/source-status",
    (req, res) => {

        res.json(
            sourceStatus.getStatus()
        );

    }
);



const server =
    createServer(app);

/* Demo version: no remote audio, no SDR (no hardware). */
if (!DEMO_MODE) {
    startAudioWebSocket(server);
    startSdrWebSocket(server);
    startIc7300ScopeWebSocket(server);
}

server.listen(PORT, () => {


    console.log('');

    console.log('===================================');

    console.log(' SHACK SERVER');

    console.log('===================================');

    console.log(` Listening on port ${PORT}`);

    console.log('');


});
