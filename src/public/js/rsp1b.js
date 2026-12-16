
/*
 * SHACK-SERVER - RSP1B SDR
 * WebSocket /sdr
 * Audio: LISTEN (USB / LSB / CW) - the server demodulates one frequency
 * and sends it (binary frames starting with uint16 0), CW also as text.
 * No CAT, no transceiver control.
 */

const $ = id => document.getElementById(id);

let sdrSocket = null;

/*
 * CONNECT / DISCONNECT: DISCONNECT stops the RSP1B on the server
 * (shack-sdr takes a whole CPU core while it runs). The page stays
 * connected for the status. Tab hidden for 60 s -> stopped as well,
 * back -> started again.
 */
let sdrRunning = false;
let sdrWanted = true;
let userStopped = false;
let autoPaused = false;
let sdrFrames = 0;

let freeze = false;
let peakHold = false;
let peakData = null;

let smoothValues = null;

let lastValues = null;
let lastDbMax = -Infinity;

/* the spectrum covers the sample rate; zoom shows the middle part */
let fsHz = 2000000;
let centerHz = 14074000;
let zoom = 1;
let centerSentAt = 0;

function viewSpan() {
    return fsHz / zoom;
}

/* =========================================================
   LISTEN: audio from the SDR (USB / LSB / CW) + CW text
   One receiver on the server for all pages: every page shows
   where it listens, a page plays the audio after LISTEN here.
   ========================================================= */

const FILTERS = {
    usb: [[1800, "1.8 kHz"], [2400, "2.4 kHz"], [2800, "2.8 kHz"]],
    lsb: [[1800, "1.8 kHz"], [2400, "2.4 kHz"], [2800, "2.8 kHz"]],
    cw: [[250, "250 Hz"], [500, "500 Hz"], [1000, "1 kHz"]],
    fm: [[12500, "12.5 kHz"], [25000, "25 kHz"]],
    am: [[6000, "6 kHz"], [8000, "8 kHz"]]
};

/* tuning steps: click raster, wheel / arrow keys */
function rxStep(mode, wheel) {
    if (mode === "cw") return 10;
    if (mode === "fm") return wheel ? 6250 : 12500;
    if (mode === "am") return wheel ? 500 : 1000;
    return 50;
}

let listenMode = null;          // this page listens: "usb" | "lsb" | "cw"
let rxHz = null;                // the receiver (from the server, all pages)
let rxMode = null;
let rxBw = 2400;
let rxState = "off";
let cwFilterOk = true;
let fmOk = true;
let squelch = true;
let toneSq = 0;                 // FM tone squelch, Hz (0 = off)
let ctcssHeard = null;          // last subtone heard on this frequency, Hz
let ctcssLive = false;          // ... right now
let ctcssCapable = true;
let repeaters = [];
let rptSelected = null;         // id
let rptOnInput = false;
let rxSentAt = 0;
let rxTimer = null;

let audioCtx = null;
let audioGain = null;
let audioNext = 0;

function ensureAudio() {
    if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) {
            log("This browser cannot play audio (Web Audio)");
            return;
        }
        audioCtx = new Ctx();
        audioGain = audioCtx.createGain();
        audioGain.connect(audioCtx.destination);
        setVolume();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
}

function setVolume() {
    const value = $("vol") ? Number($("vol").value) / 100 : 0.7;
    if ($("volValue")) $("volValue").textContent = Math.round(value * 100) + " %";
    if (audioGain) audioGain.gain.value = value * value * 2;
}

/* small jitter buffer: 150 ms ahead, never more than 0.6 s (latency) */
function playAudio(buffer, rate) {
    if (!listenMode || !audioCtx || audioCtx.state !== "running") return;
    const pcm = new Int16Array(buffer.slice(6));
    if (!pcm.length) return;
    const now = audioCtx.currentTime;
    if (audioNext < now + 0.02) audioNext = now + 0.15;
    if (audioNext > now + 0.6) return;
    const chunk = audioCtx.createBuffer(1, pcm.length, rate);
    const out = chunk.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768;
    const source = audioCtx.createBufferSource();
    source.buffer = chunk;
    source.connect(audioGain);
    source.start(audioNext);
    audioNext += chunk.duration;
}

function fillFilters(mode, bw) {
    const select = $("filter");
    if (!select) return;
    const list = FILTERS[mode] || FILTERS.usb;
    const key = list.map(f => f[0]).join(",");
    if (select.dataset.key !== key) {
        select.innerHTML = list.map(f => `<option value="${f[0]}">${f[1]}</option>`).join("");
        select.dataset.key = key;
    }
    const wanted = list.find(f => f[0] === bw) ? bw : (mode === "cw" ? 500 : 2400);
    select.value = String(wanted);
}

function sendListen() {
    if (!listenMode || rxHz === null) return;
    rxSentAt = Date.now();
    sendCommand({ type: "listen", freq: Math.round(rxHz), mode: listenMode, bw: rxBw, squelch, tone: listenMode === "fm" ? toneSq : 0 });
}

/* a new receive frequency (click, wheel, keys) - sent at most every 40 ms */
function tuneRx(hz, wheel) {
    const step = rxStep(listenMode, wheel);
    rxHz = Math.round(hz / step) * step;
    rxMode = listenMode;
    placeRxMarks();
    showRx();
    if (rxTimer) return;
    sendListen();
    rxTimer = setTimeout(() => {
        rxTimer = null;
        if (Date.now() - rxSentAt >= 40) sendListen();
    }, 40);
}

function startListen(mode) {
    if (mode === "off") {
        if (listenMode) {
            sendCommand({ type: "listen_stop" });
            log("LISTEN off");
        }
        listenMode = null;
        if (audioCtx) audioCtx.suspend();
        $("cwText").textContent = "";
        $("cwWpm").textContent = "";
        markListenButtons();
        showRx();
        return;
    }
    ensureAudio();
    if (listenMode !== mode) {
        $("cwText").textContent = "";
        $("cwWpm").textContent = "";
    }
    /* the frequency: the one already listened to, otherwise in the view (not on the DC spike in the middle) */
    const half = viewSpan() / 2;
    if (rxHz === null || Math.abs(rxHz - centerHz) > half) {
        const raster = mode === "fm" ? 12500 : 1000;
        rxHz = Math.round((centerHz + viewSpan() / 8) / raster) * raster;
    }
    if (mode === "fm") rxHz = Math.round(rxHz / 6250) * 6250;
    if (listenMode !== mode) rxBw = mode === "cw" ? 500 : mode === "fm" ? 12500 : mode === "am" ? 6000 : 2400;
    listenMode = mode;
    rxMode = mode;
    fillFilters(mode, rxBw);
    markListenButtons();
    sendListen();
    placeRxMarks();
    showRx();
    log("LISTEN " + mode.toUpperCase() + " " + formatFrequency(rxHz));
}


const MIN_HZ = 1000000;
const MAX_HZ = 1000000000;

/* HAM-Band-Anzeige (Bandzonen aus BANDPLAN_DATA) */
let hamView = false;

function drawBandOverlay(context, width, height) {
    if (typeof BANDPLAN_DATA === "undefined" || !Array.isArray(BANDPLAN_DATA)) return;

    const half = viewSpan() / 2;
    const viewMin = (centerHz - half) / 1000000;   /* MHz */
    const viewMax = (centerHz + half) / 1000000;   /* MHz */

    const barH = 14;

    for (const band of BANDPLAN_DATA) {
        if (band.max <= viewMin || band.min >= viewMax) continue;

        const x1 = Math.max(0, (band.min - viewMin) / (viewMax - viewMin) * width);
        const x2 = Math.min(width, (band.max - viewMin) / (viewMax - viewMin) * width);

        context.fillStyle = "rgba(57,230,161,0.22)";
        context.fillRect(x1, height - barH, x2 - x1, barH);

        context.strokeStyle = "rgba(57,230,161,0.6)";
        context.lineWidth = 1;
        context.strokeRect(x1 + 0.5, height - barH + 0.5, x2 - x1 - 1, barH - 1);

        context.fillStyle = "#39e6a1";
        context.font = "10px monospace";
        context.textAlign = "center";
        context.fillText(
            band.band + " " + band.min.toFixed(3) + "-" + band.max.toFixed(3),
            (x1 + x2) / 2,
            height - 4
        );
    }

    context.textAlign = "left";
}

function formatFrequency(hz) {
    if (hz >= 1000000) {
        return (hz / 1000000).toFixed(6) + " MHz";
    }
    return (hz / 1000).toFixed(1) + " kHz";
}

function formatShort(hz) {
    if (hz >= 1000000) {
        return (hz / 1000000).toFixed(3) + " MHz";
    }
    return (hz / 1000).toFixed(0) + " kHz";
}

function log(message) {
    const element = $("log");
    if (!element) return;
    element.textContent +=
        new Date().toLocaleTimeString() + "  " + message + "\n";
    element.scrollTop = element.scrollHeight;
}

function setStatus(connected) {
    const socketOpen =
        connected && sdrSocket && sdrSocket.readyState === WebSocket.OPEN;
    const running = socketOpen && sdrRunning;
    if ($("dot")) {
        $("dot").classList.toggle("on", !!running);
    }
    if ($("status")) {
        $("status").textContent =
            !socketOpen ? "DISCONNECTED"
            : running ? "CONNECTED"
            : sdrWanted ? "STARTING …"
            : autoPaused ? "STOPPED (IDLE)"
            : "STOPPED";
    }
    if ($("connect")) {
        const on = socketOpen && sdrWanted;
        $("connect").textContent = on ? "DISCONNECT" : "CONNECT";
        $("connect").classList.toggle("active", on);
    }
}

function requestSdr(want) {
    sdrWanted = want;
    if (sdrSocket && sdrSocket.readyState === WebSocket.OPEN) {
        // DISCONNECT here stops the RSP1B for every page (main switch)
        sdrSocket.send(JSON.stringify(want ? { type: "sdr_start" } : { type: "sdr_stop", all: !autoPaused }));
    }
    setStatus(true);
}

function sendCommand(command) {
    if (!sdrSocket || sdrSocket.readyState !== WebSocket.OPEN) {
        log("Not connected - command ignored: " + command.type);
        return;
    }
    sdrSocket.send(JSON.stringify(command));
}

function sdrUrl() {
    const protocol =
        window.location.protocol === "https:" ? "wss:" : "ws:";
    return protocol + "//" + window.location.host + "/sdr";
}

function handleInfo(message) {
    console.log("SDR:", message);

    if (message.type === "scan") {
        if ($("scanStatus")) {
            $("scanStatus").textContent =
                "SCAN " + message.progress + "%  " +
                formatShort(message.freq);
        }
    }

    if (message.type === "scan_done") {
        if ($("scanStatus")) {
            $("scanStatus").textContent = "SCAN STOPPED";
        }
        log("Full scan finished");
    }

    if (message.type === "info" && message.text) {
        log(message.text);
    }

    if (message.type === "listen") handleListen(message);
    if (message.type === "repeaters" || message.type === "repeater_result") handleRepeaterMessage(message);
    if (message.type === "cw") handleCw(message);

    if ((message.type === "sdr-status" || message.type === "listen") && typeof message.fsHz === "number") {
        syncFromServer(message.centerHz, message.fsHz);
    }

    if (message.type === "sdr-status") {
        const wasRunning = sdrRunning;
        sdrRunning = message.status === "running";
        if (typeof message.wanted === "boolean") sdrWanted = message.wanted;
        if (wasRunning !== sdrRunning) {
            log(sdrRunning ? "RSP1B running" : "RSP1B stopped" +
                (message.wantedBy ? "" : " - CPU free"));
        }
        if (!sdrRunning && $("eventStatus")) {
            $("eventStatus").textContent = "RSP1B STOPPED";
        }
        setStatus(true);
    }
}

function connectSdr() {
    if (sdrSocket &&
        (sdrSocket.readyState === WebSocket.OPEN ||
         sdrSocket.readyState === WebSocket.CONNECTING)) {
        return;
    }

    // stopped by the user / idle: reconnect for the status only
    const url = sdrUrl() + (userStopped || autoPaused ? "?standby=1" : "");
    sdrWanted = !(userStopped || autoPaused);
    log("Connecting to " + url);

    try {
        sdrSocket = new WebSocket(url);
    } catch (error) {
        log("WebSocket error: " + error.message);
        return;
    }

    sdrSocket.binaryType = "arraybuffer";

    sdrSocket.onopen = () => {
        sdrRunning = false;
        setStatus(true);
        log("SHACK-SERVER SDR connected");
        sendCommand({ type: "repeaters_get" });
    };

    sdrSocket.onmessage = event => {

        if (typeof event.data === "string") {
            try {
                const message = JSON.parse(event.data);
                handleInfo(message);
            } catch (_) {}
            return;
        }

        if (!(event.data instanceof ArrayBuffer)) return;

        const data = new DataView(event.data);

        if (data.byteLength < 2) return;

        const bins = data.getUint16(0, true);

        /* audio (LISTEN): uint16 0, uint32 rate, int16 samples */
        if (bins === 0) {
            if (data.byteLength > 6) playAudio(event.data, data.getUint32(2, true));
            return;
        }

        if (bins <= 0 || data.byteLength < 2 + bins * 4) {
            log("Invalid FFT frame");
            return;
        }

        /*
         * Sweep frame: 512 bins + center frequency.
         */
        if (bins === 512 && data.byteLength >= 2 + bins * 4 + 4) {

            const cf =
                data.getFloat32(2 + bins * 4, true);

            setCenter(cf, false);

            if ($("scanStatus")) {
                $("scanStatus").textContent =
                    "SCAN " + formatShort(cf);
            }
        }

        sdrFrames++;

        const values = new Float32Array(bins);
        let maxDb = -Infinity;

        for (let i = 0; i < bins; i++) {
            const value = data.getFloat32(2 + i * 4, true);
            values[i] = value;
            if (Number.isFinite(value) && value > maxDb) {
                maxDb = value;
            }
        }

        if (Date.now() < staleUntil) return;

        lastValues = values;
        lastDbMax = maxDb;

        if (!freeze) {
            drawSpectrum(values);
            drawWaterfall(data, bins);
        }

        if ($("eventStatus")) {
            $("eventStatus").textContent = "RSP1B DATA";
        }

        if (sdrFrames === 1 || sdrFrames % 100 === 0) {
            log("FFT frame " + sdrFrames + " / " + bins + " bins");
        }
    };

    sdrSocket.onerror = () => {
        log("SDR WebSocket error");
    };

    sdrSocket.onclose = () => {
        sdrRunning = false;
        setStatus(false);
        log("SDR WebSocket disconnected");
        sdrSocket = null;
        setTimeout(connectSdr, 2000);
    };
}

function clampFreq(hz) {
    return Math.min(MAX_HZ, Math.max(MIN_HZ, Math.round(hz)));
}

/* the SDR moved by deltaHz: move what is on the screen along (smoothed
   spectrum, peak hold, waterfall) instead of smearing the old picture */
let staleUntil = 0;

function shiftDisplay(deltaHz) {
    if (!deltaHz) return;
    const shiftArray = (data, empty) => {
        if (!data) return data;
        const bins = data.length;
        const by = Math.round(deltaHz / (fsHz / bins));
        if (Math.abs(by) >= bins) return null;
        const out = new Float32Array(bins).fill(empty);
        for (let i = 0; i < bins; i++) {
            const j = i + by;
            if (j >= 0 && j < bins) out[i] = data[j];
        }
        return out;
    };
    smoothValues = shiftArray(smoothValues, NaN);      // NaN: take the next frame as it is
    peakData = shiftArray(peakData, -Infinity);
    lastValues = shiftArray(lastValues, NaN);

    const canvas = $("waterfall");
    if (canvas && canvas.width) {
        const context = canvas.getContext("2d");
        const px = Math.round(-deltaHz / viewSpan() * canvas.width);
        const copy = document.createElement("canvas");
        copy.width = canvas.width;
        copy.height = canvas.height;
        copy.getContext("2d").drawImage(canvas, 0, 0);
        context.fillStyle = "#030b0f";
        context.fillRect(0, 0, canvas.width, canvas.height);
        if (Math.abs(px) < canvas.width) context.drawImage(copy, px, 0);
    }
}

function setCenter(hz, send) {
    const before = centerHz;
    centerHz = clampFreq(hz);
    if (send && centerHz !== before) {
        shiftDisplay(centerHz - before);
        /* frames from the old frequency are still on the way: skip them */
        staleUntil = Date.now() + 350;
    }

    const half = viewSpan() / 2;

    if ($("freq")) {
        $("freq").textContent = formatFrequency(centerHz);
    }
    if ($("range")) {
        $("range").textContent =
            formatShort(centerHz - half) +
            "–" + formatShort(centerHz + half);
    }
    if ($("leftLabel")) {
        $("leftLabel").textContent = formatShort(centerHz - half);
    }
    if ($("rightLabel")) {
        $("rightLabel").textContent = formatShort(centerHz + half);
    }

    if ($("zoomValue")) {
        $("zoomValue").textContent = zoom + "× · " + formatShort(viewSpan());
    }

    redraw();
    placeRxMarks();

    if (send) {
        centerSentAt = Date.now();
        sendCommand({ type: "center", freq: centerHz });
    }
}

/* another scale (zoom, sample rate): the old picture no longer fits */
function clearDisplay() {
    smoothValues = null;
    peakData = null;
    const canvas = $("waterfall");
    if (canvas && canvas.width) {
        const context = canvas.getContext("2d");
        context.fillStyle = "#030b0f";
        context.fillRect(0, 0, canvas.width, canvas.height);
    }
}

function setZoom(value) {
    const before = zoom;
    zoom = Math.max(1, Math.min(8, Math.round(value)));
    if (zoom !== before) clearDisplay();
    if ($("zoom")) {
        $("zoom").value = zoom;
        paintRange($("zoom"));
    }
    setCenter(centerHz, false);
}

function stepDown() {
    setCenter(centerHz - viewSpan() / 10, true);
}

function stepUp() {
    setCenter(centerHz + viewSpan() / 10, true);
}

function displayRange() {
    const ref = $("ref") ? Number($("ref").value) : -30;
    const base = $("base") ? Number($("base").value) : -120;
    return {
        top: Math.max(ref, base + 1),
        bottom: base
    };
}

function resizeCanvas(canvas) {
    if (!canvas) return null;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));

    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
    }

    return { width, height };
}

function drawGrid(context, width, height) {
    context.strokeStyle = "rgba(0,217,255,.08)";
    context.lineWidth = 1;

    for (let i = 1; i < 10; i++) {
        const x = i * width / 10;
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, height);
        context.stroke();
    }

    for (let i = 1; i < 8; i++) {
        const y = i * height / 8;
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(width, y);
        context.stroke();
    }
}

function zoomWindow(bins) {
    if (zoom <= 1) return [0, bins];

    const half = bins / (2 * zoom);
    const center = bins / 2;

    return [
        Math.max(0, Math.floor(center - half)),
        Math.min(bins, Math.ceil(center + half))
    ];
}

/*
 * Vertikale dB-Skala am linken Rand des Spektrums.
 */
function drawDbScale(context, width, height, top, bottom) {

    const dpr = window.devicePixelRatio || 1;

    context.font = (10 * dpr) + "px monospace";
    context.textBaseline = "bottom";

    for (let db = Math.ceil(bottom / 10) * 10; db <= top; db += 10) {

        const level = (db - bottom) / (top - bottom);
        const y = height - level * height * 0.88 - height * 0.04;

        if (y < 12 * dpr || y > height - 2) continue;

        /* Label-Hintergrund fuer Lesbarkeit */
        const text = db + " dB";
        const tw = context.measureText(text).width;

        context.fillStyle = "rgba(2,9,12,.75)";
        context.fillRect(2 * dpr, y - 12 * dpr, tw + 6 * dpr, 13 * dpr);

        /* Label */
        context.fillStyle = "rgba(120,200,230,.85)";
        context.fillText(text, 4 * dpr, y);

        /* dezente Markenlinie bis knapp hinter das Label */
        context.strokeStyle = "rgba(0,217,255,.15)";
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(tw + 10 * dpr, y);
        context.lineTo(width, y);
        context.stroke();
    }
}


function drawSpectrum(values) {
    const canvas = $("spectrum");
    if (!canvas) return;

    const context = canvas.getContext("2d");
    const size = resizeCanvas(canvas);
    if (!size) return;

    const { width, height } = size;
    const bins = values.length;

    /*
     * Zeitliche Glaettung: exponentieller Mittelwert
     * ueber das vorherige Frame.
     */
    if (!freeze) {
        if (!smoothValues || smoothValues.length !== bins) {
            smoothValues = Float32Array.from(values);
        } else {
            for (let i = 0; i < bins; i++) {
                smoothValues[i] = Number.isFinite(smoothValues[i])
                    ? smoothValues[i] * 0.92 + values[i] * 0.08
                    : values[i];
            }
        }
    }

    const shown = smoothValues || values;

    context.fillStyle = "#02090c";
    context.fillRect(0, 0, width, height);

    drawGrid(context, width, height);

    const { top, bottom } = displayRange();
    const range = top - bottom;

    drawDbScale(context, width, height, top, bottom);

    /* Zoom-Fenster */
    const [startBin, endBin] = zoomWindow(bins);
    const windowBins = Math.max(1, endBin - startBin);

    /* Peak hold auf Rohdaten */
    if (peakHold) {
        if (!peakData || peakData.length !== bins) {
            peakData = values.slice();
        } else {
            for (let i = 0; i < bins; i++) {
                peakData[i] = Math.max(peakData[i], values[i]);
            }
        }
    } else {
        peakData = null;
    }

    /*
     * Auf Displaybreite dezimieren: pro Pixelspalte
     * Maximum (Kurve) aus allen Bins der Spalte.
     */
    const columns = Math.min(width, windowBins);

    const colMax = new Float32Array(columns);

    for (let c = 0; c < columns; c++) {

        const b0 = startBin + Math.floor(c * windowBins / columns);
        const b1 = startBin + Math.max(b0 - startBin + 1,
            Math.floor((c + 1) * windowBins / columns));

        let hi = -Infinity;

        for (let b = b0; b < b1 && b < startBin + windowBins; b++) {
            if (Number.isFinite(shown[b]) && shown[b] > hi) {
                hi = shown[b];
            }
        }

        if (!Number.isFinite(hi)) hi = bottom;

        colMax[c] = hi;
    }

    function levelOf(db) {
        return Math.max(0, Math.min(1, (db - bottom) / range));
    }

    function yOf(level) {
        return height - level * height * 0.88 - height * 0.04;
    }

    /*
     * Gefuellte Flaeche unter der Kurve.
     */
    const gradient = context.createLinearGradient(0, 0, 0, height);

    gradient.addColorStop(0.00, "rgba(0,217,255,0.35)");
    gradient.addColorStop(0.60, "rgba(0,150,220,0.12)");
    gradient.addColorStop(1.00, "rgba(0,100,180,0.02)");

    context.beginPath();

    for (let c = 0; c < columns; c++) {
        const x = (c + 0.5) / columns * width;
        const y = yOf(levelOf(colMax[c]));

        if (c === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
    }

    context.lineTo(width, height);
    context.lineTo(0, height);
    context.closePath();

    context.fillStyle = gradient;
    context.fill();

    /*
     * Kurvenlinie.
     */
    context.beginPath();

    for (let c = 0; c < columns; c++) {
        const x = (c + 0.5) / columns * width;
        const y = yOf(levelOf(colMax[c]));

        if (c === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
    }

    context.strokeStyle = "#00d9ff";
    context.lineWidth = 1.2;
    context.stroke();

    /* Peak-Spur */
    if (peakData) {
        context.beginPath();

        for (let c = 0; c < columns; c++) {

            const b0 = startBin + Math.floor(c * windowBins / columns);
            const b1 = startBin + Math.max(b0 - startBin + 1,
                Math.floor((c + 1) * windowBins / columns));

            let hi = -Infinity;

            for (let b = b0; b < b1 && b < startBin + windowBins; b++) {
                if (Number.isFinite(peakData[b]) && peakData[b] > hi) {
                    hi = peakData[b];
                }
            }

            if (!Number.isFinite(hi)) continue;

            const x = (c + 0.5) / columns * width;

            if (c === 0) context.moveTo(x, yOf(levelOf(hi)));
            else context.lineTo(x, yOf(levelOf(hi)));
        }

        context.strokeStyle = "#39e6a1";
        context.lineWidth = 1;
        context.stroke();
    }

    updateMeters(values, shown, startBin, windowBins);
}

/* ---------- SIGNAL / SNR meters: robust value, meter ballistics ----------
   noise floor = median of the smoothed spectrum in the view; signal =
   strongest bin in the receive pass band (listening) or in the view;
   fast up (~120 ms), slow down (~1.5 s), peak mark held 1.5 s, the
   number updated 4 x per second */
const meterState = {
    power: { v: null, peak: -Infinity, peakAt: 0, text: 0 },
    snr: { v: null, peak: -Infinity, peakAt: 0, text: 0 }
};
let metersAt = 0;

function rxBand() {
    const mode = listenMode || rxMode;
    if (!mode || rxHz === null) return null;
    if (mode === "cw" || mode === "fm" || mode === "am") return [rxHz - rxBw / 2, rxHz + rxBw / 2];
    const edge = rxBw >= 2800 ? 200 : 300;
    return mode === "lsb" ? [rxHz - rxBw - edge, rxHz - edge] : [rxHz + edge, rxHz + rxBw + edge];
}

function meterStep(m, target, dt, now) {
    if (m.v === null || !Number.isFinite(m.v)) m.v = target;
    const tau = target > m.v ? 0.12 : 1.5;
    m.v += (target - m.v) * (1 - Math.exp(-dt / tau));
    if (target >= m.peak || now - m.peakAt > 1500) {
        if (target >= m.peak) {
            m.peak = target;
            m.peakAt = now;
        } else {
            m.peak = Math.max(m.v, m.peak - 12 * dt);      // falls 12 dB/s after the hold
        }
    }
}

function showMeter(m, id, fillId, low, high, unit, now) {
    const pct = v => Math.max(0, Math.min(100, (v - low) / (high - low) * 100));
    const fill = $(fillId);
    if (fill) {
        fill.style.width = pct(m.v) + "%";
        let mark = fill.parentElement.querySelector(".peakmark");
        if (!mark) {
            mark = document.createElement("i");
            mark.className = "peakmark";
            fill.parentElement.appendChild(mark);
        }
        mark.style.left = pct(m.peak) + "%";
    }
    if ($(id) && now - m.text >= 250) {
        m.text = now;
        $(id).textContent = Math.round(m.v) + unit;
    }
}

function updateMeters(values, shown, startBin, windowBins) {
    const now = performance.now();
    const dt = metersAt ? Math.min(0.5, (now - metersAt) / 1000) : 0.04;
    metersAt = now;

    /* noise floor: median (every 4th bin is enough) */
    const sample = [];
    for (let i = startBin; i < startBin + windowBins; i += 4) {
        if (Number.isFinite(shown[i])) sample.push(shown[i]);
    }
    if (!sample.length) return;
    sample.sort((a, b) => a - b);
    const floor = sample[Math.floor(sample.length / 2)];

    /* signal: receive pass band when listening, else the whole view */
    let from = startBin;
    let to = startBin + windowBins - 1;
    const band = rxBand();
    if (band) {
        const binHz = fsHz / values.length;
        const a = Math.floor((band[0] - centerHz) / binHz + values.length / 2);
        const b = Math.ceil((band[1] - centerHz) / binHz + values.length / 2);
        if (b >= 0 && a < values.length) {
            from = Math.max(0, a);
            to = Math.min(values.length - 1, Math.max(a, b));
        }
    }
    let signal = -Infinity;
    for (let i = from; i <= to; i++) {
        const v = Number.isFinite(shown[i]) ? shown[i] : values[i];
        if (Number.isFinite(v) && v > signal) signal = v;
    }
    if (!Number.isFinite(signal)) return;

    meterStep(meterState.power, signal, dt, now);
    meterStep(meterState.snr, Math.max(0, signal - floor), dt, now);
    showMeter(meterState.power, "power", "powerFill", -130, -30, " dBFS", now);
    showMeter(meterState.snr, "snr", "snrFill", 0, 50, " dB", now);

    const label = band ? " · RX" : "";
    const h1 = $("powerTitle");
    const h2 = $("snrTitle");
    if (h1) h1.textContent = "SIGNAL" + label;
    if (h2) h2.textContent = "SNR" + label;
}

function drawWaterfall(data, bins) {
    const canvas = $("waterfall");
    if (!canvas) return;

    const context = canvas.getContext("2d");
    const size = resizeCanvas(canvas);
    if (!size) return;

    const { width, height } = size;

    if (height > 1) {
        context.drawImage(
            canvas,
            0, 0, width, height - 1,
            0, 1, width, height - 1
        );
    }

    const { top, bottom } = displayRange();
    const range = top - bottom;

    const [startBin, endBin] = zoomWindow(bins);
    const windowBins = Math.max(1, endBin - startBin);

    const image = context.createImageData(width, 1);

    for (let x = 0; x < width; x++) {
        const bin = startBin + Math.min(
            windowBins - 1,
            Math.floor(x * windowBins / width)
        );

        const db = data.getFloat32(2 + bin * 4, true);

        const level = Math.max(0, Math.min(1, (db - bottom) / range));

        let r;
        let g;
        let b;

        if (level < 0.25) {
            const t = level / 0.25;
            r = Math.round(2 + 4 * t);
            g = Math.round(12 + 25 * t);
            b = Math.round(35 + 70 * t);
        } else if (level < 0.50) {
            const t = (level - 0.25) / 0.25;
            r = Math.round(6 + 4 * t);
            g = Math.round(37 + 75 * t);
            b = Math.round(105 + 85 * t);
        } else if (level < 0.75) {
            const t = (level - 0.50) / 0.25;
            r = Math.round(10 + 10 * t);
            g = Math.round(112 + 90 * t);
            b = Math.round(190 + 45 * t);
        } else {
            const t = (level - 0.75) / 0.25;
            r = Math.round(20 + 50 * t);
            g = Math.round(202 + 53 * t);
            b = 235;
        }

        const index = x * 4;
        image.data[index] = r;
        image.data[index + 1] = g;
        image.data[index + 2] = b;
        image.data[index + 3] = 255;
    }

    context.putImageData(image, 0, 0);
}

function redraw() {
    if (lastValues && !freeze) {
        drawSpectrum(lastValues);
    }
}

function hzAt(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    const fraction = (event.clientX - rect.left) / rect.width;
    return centerHz + (fraction - 0.5) * viewSpan();
}

/* CW: a click is a few 100 Hz to kHz wide - take the strongest bin within 4 px
   (of the smoothed spectrum: a keyed signal is not in every frame) */
function cwPeak(hz, canvas) {
    const values = smoothValues && lastValues && smoothValues.length === lastValues.length ? smoothValues : lastValues;
    if (!values) return hz;
    const bins = values.length;
    const binHz = fsHz / bins;
    const range = viewSpan() / Math.max(1, canvas.getBoundingClientRect().width) * 4;
    const from = Math.max(0, Math.floor((hz - range - centerHz) / binHz + bins / 2));
    const to = Math.min(bins - 1, Math.ceil((hz + range - centerHz) / binHz + bins / 2));
    let best = -1;
    let bestDb = -Infinity;
    for (let i = from; i <= to; i++) {
        if (values[i] > bestDb) {
            bestDb = values[i];
            best = i;
        }
    }
    return best < 0 ? hz : centerHz + (best - bins / 2) * binHz;
}

function canvasClickTune(canvas, event) {
    if (!canvas) return;

    /* listening: click = receive there, the SDR stays (Shift: move the SDR) */
    if (listenMode && !event.shiftKey) {
        const hz = hzAt(canvas, event);
        tuneRx(listenMode === "cw" ? cwPeak(hz, canvas) : hz);
        return;
    }
    if (!lastValues) return;

    setCenter(hzAt(canvas, event), true);
    log("Tuned to " + formatFrequency(centerHz));
}

if ($("waterfall")) {
    $("waterfall").addEventListener("click", event => {
        canvasClickTune($("waterfall"), event);
    });
}

if ($("spectrum")) {
    $("spectrum").addEventListener("click", event => {
        canvasClickTune($("spectrum"), event);
    });
}

if ($("connect")) {
    $("connect").onclick = () => {
        autoPaused = false;
        if (!sdrSocket || sdrSocket.readyState !== WebSocket.OPEN) {
            userStopped = false;
            connectSdr();
            return;
        }
        if (sdrWanted) {
            userStopped = true;
            requestSdr(false);
            log("DISCONNECT - RSP1B stopped on the server");
        } else {
            userStopped = false;
            requestSdr(true);
            log("CONNECT - starting the RSP1B");
        }
    };

    /* tab in the background for 60 s: stop the RSP1B; back: start again */
    let hiddenTimer = null;
    document.addEventListener("visibilitychange", () => {
        clearTimeout(hiddenTimer);
        if (document.hidden) {
            hiddenTimer = setTimeout(() => {
                if (sdrWanted && !userStopped) {
                    autoPaused = true;
                    requestSdr(false);
                    log("Page hidden for 60 s - RSP1B stopped");
                }
            }, 60000);
        }
        else if (autoPaused) {
            autoPaused = false;
            if (!userStopped) {
                requestSdr(true);
                log("Page visible again - starting the RSP1B");
            }
        }
    });
}

if ($("freeze")) {
    $("freeze").onclick = () => {
        freeze = !freeze;
        $("freeze").classList.toggle("active", freeze);
        log(freeze ? "Spectrum frozen" : "Spectrum live");
    };
}

if ($("peak")) {
    $("peak").onclick = () => {
        peakHold = !peakHold;
        $("peak").classList.toggle("active", peakHold);
        if (!peakHold) peakData = null;
        log(peakHold ? "Peak hold ON" : "Peak hold OFF");
    };
}

if ($("scan")) {
    $("scan").onclick = () => {
        const running =
            $("scanStatus").textContent.indexOf("SCAN") === 0 &&
            $("scanStatus").textContent !== "SCAN STOPPED";

        if (running) {
            sendCommand({ type: "scan_stop" });
            $("scanStatus").textContent = "SCAN STOPPED";
            $("scan").classList.remove("active");
            log("Full scan stopped");
        } else {
            // a FULL SCAN needs the RSP1B running (it takes ~2 s to start)
            const startScan = () => sendCommand({
                type: "scan",
                start: MIN_HZ,
                stop: MAX_HZ,
                step: Number($("scanStep").value)
            });
            if (!sdrRunning) {
                userStopped = false;
                autoPaused = false;
                requestSdr(true);
                setTimeout(startScan, 2500);
            } else {
                startScan();
            }
            $("scanStatus").textContent = "SCAN RUNNING …";
            $("scan").classList.add("active");
            log("Full scan 1-1000 MHz started");
        }
    };
}

document.querySelectorAll("[data-view]").forEach(button => {
    button.onclick = () => {
        document.querySelectorAll("[data-view]").forEach(b =>
            b.classList.remove("active"));
        button.classList.add("active");

        const view = button.dataset.view;

        if ($("mode")) {
            $("mode").textContent =
                view === "ham" ? "HAM BANDS" : "OVERVIEW";
        }

        if (view === "ham") {
            hamView = true;
            setCenter(14074000, true);
            log("View: HAM bands - band zones on");
        } else {
            hamView = false;
            redraw();
            setCenter(500000000, true);
            log("View: overview 1-1000 MHz - band zones off");
        }
    };
});

document.querySelectorAll("[data-f]").forEach(button => {
    button.onclick = () => {
        const mhz = Number(button.dataset.f);
        const name = button.textContent.trim();

        let band = null;

        if (typeof BANDPLAN_DATA !== "undefined" && Array.isArray(BANDPLAN_DATA)) {
            band = BANDPLAN_DATA.find(b =>
                mhz >= b.min && mhz <= b.max) || null;
        }

        if (band) {
            const bwHz = (band.max - band.min) * 1000000;

            /* largest zoom that still shows the whole band */
            const newZoom = Math.max(1, Math.min(8, Math.floor(fsHz / (bwHz * 1.15))));
            if (newZoom !== zoom) clearDisplay();
            zoom = newZoom;
            if ($("zoom")) {
                $("zoom").value = zoom;
                paintRange($("zoom"));
            }

            const center = (band.min + band.max) / 2 * 1000000;
            setCenter(center, true);

            hamView = true;
            redraw();

            log(name + ": " + band.min.toFixed(3) +
                " - " + band.max.toFixed(3) + " MHz" +
                " (" + formatShort(viewSpan()) + " shown)");
        } else {
            setCenter(mhz * 1000000, true);
            log("Band " + name + " -> " + formatFrequency(centerHz));
        }
    };
});

if ($("minus")) $("minus").onclick = stepDown;
if ($("plus")) $("plus").onclick = stepUp;

if ($("center")) {
    $("center").onclick = () => {
        setCenter(centerHz, true);
        log("Re-centered " + formatFrequency(centerHz));
    };
}

if ($("sample")) {
    $("sample").onchange = () => {
        const rate = Number($("sample").value);
        fsHz = rate;
        clearDisplay();
        setCenter(centerHz, false);
        log("Sample rate " + (rate / 1000000) + " MS/s");
        sendCommand({ type: "start", sample_rate: rate });
    };
}


if ($("lna")) {
    $("lna").oninput = () => {
        $("lnaValue").textContent = $("lna").value;
        sendCommand({ type: "gain", lna: Number($("lna").value) });
    };
}

if ($("ifgr")) {
    $("ifgr").oninput = () => {
        $("ifValue").textContent = $("ifgr").value + " dB";
        sendCommand({ type: "gain", if: Number($("ifgr").value) });
    };
}


if ($("ref")) {
    $("ref").oninput = () => {
        $("refValue").textContent = $("ref").value + " dB";
        redraw();
    };
}

if ($("base")) {
    $("base").oninput = () => {
        $("baseValue").textContent = $("base").value + " dB";
        redraw();
    };
}

if ($("zoom")) {
    $("zoom").oninput = () => setZoom(Number($("zoom").value));
}

window.addEventListener("resize", () => { redraw(); placeRxMarks(); });

function markListenButtons() {
    document.querySelectorAll("[data-listen]").forEach(button => {
        button.classList.toggle("active", (listenMode || "off") === button.dataset.listen);
    });
    const label = document.querySelector(".waterlabel");
    if (label) {
        label.textContent = listenMode
            ? "RSP1B · LIVE WATERFALL · CLICK = RECEIVE THERE · SHIFT+CLICK = MOVE SDR"
            : "RSP1B · LIVE WATERFALL · CLICK TO TUNE SDR";
    }
    if ($("sqlRow")) $("sqlRow").style.display = listenMode === "fm" ? "" : "none";
    if ($("toneRow")) $("toneRow").style.display = listenMode === "fm" ? "" : "none";
    if ($("sql")) {
        $("sql").textContent = squelch ? "ON" : "OFF";
        $("sql").classList.toggle("active", squelch);
    }
}

function handleListen(message) {
    rxState = message.state || "off";
    cwFilterOk = message.cwFilter !== false;
    fmOk = message.fm !== false;
    if (typeof message.squelch === "boolean") squelch = message.squelch;
    ctcssHeard = typeof message.ctcss === "number" ? message.ctcss : null;
    ctcssLive = !!message.ctcssLive;
    ctcssCapable = message.ctcssCapable !== false;
    if (typeof message.tone === "number" && Date.now() - rxSentAt > 400) {
        toneSq = message.tone;
        if ($("toneSq")) $("toneSq").value = String(toneSq);
    }
    if (message.on && typeof message.freq === "number") {
        /* our own fast tuning: do not jump back to an older echo */
        if (Date.now() - rxSentAt > 400) {
            rxHz = message.freq;
            rxMode = message.mode;
            rxBw = message.bw || rxBw;
            if (listenMode && message.mode !== listenMode) {
                listenMode = message.mode;          // another page switched the mode
                markListenButtons();
            }
            if (listenMode) fillFilters(listenMode, rxBw);
        }
    } else if (!message.on) {
        rxMode = null;
        if (listenMode && message.listening === 0) {
            /* the server forgot us (restart): listen again */
            sendListen();
        }
    }
    markListenButtons();
    placeRxMarks();
    showRx();
}

function handleCw(message) {
    const box = $("cwText");
    if (!box || !listenMode) return;
    let text = (box.dataset.text || "") + message.text;
    text = text.replace(/\s+/g, " ").slice(-300);
    box.dataset.text = text;
    box.innerHTML = "<span></span>";
    box.firstChild.textContent = text;
    if ($("cwWpm")) $("cwWpm").textContent = message.wpm ? message.wpm + " WPM · " + message.tone + " Hz" : "";
}

function showRx() {
    const bar = $("rxbar");
    if (!bar) return;
    const visible = !!listenMode || (rxMode && rxHz !== null);
    bar.classList.toggle("on", !!visible);
    if (!visible) return;
    $("rxFreq").textContent = "RX " + formatFrequency(rxHz);
    const fm = (listenMode || rxMode) === "fm";
    const match = fm ? repeaterAt(rxHz) : null;
    const parts = [];
    if (match) parts.push((match.input ? "INPUT " : "") + match.repeater.name);
    if (fm && ctcssHeard) parts.push("CTCSS " + ctcssHeard.toFixed(1) + " Hz");
    if (fm && toneSq) parts.push("TSQ " + toneSq.toFixed(1));
    $("rxTone").textContent = parts.join(" · ");
    $("rxTone").classList.toggle("dim", !ctcssLive);
    $("rxTone").title = ctcssHeard ? (ctcssLive ? "Subtone received now" : "Subtone last received on this frequency") : "";
    const mode = (listenMode || rxMode || "").toUpperCase();
    $("rxMode").textContent = mode + " · " + (FILTERS[listenMode || rxMode] || []).reduce((label, f) => f[0] === rxBw ? f[1] : label, rxBw + " Hz");
    const state = $("rxState");
    let text = "";
    let warn = false;
    if (!listenMode) text = "another page listens – LISTEN to hear it here";
    else if (rxState === "outside") { text = "outside the SDR range – click in the waterfall"; warn = true; }
    else if (rxState === "no-audio") { text = "SDR program without audio – run Settings → Software update"; warn = true; }
    else if (!sdrRunning) { text = "SDR stopped – CONNECT"; warn = true; }
    else if (audioCtx && audioCtx.state !== "running") { text = "click LISTEN again to allow audio"; warn = true; }
    else if (rxState === "no-am") { text = "AM needs the new SDR program – run Settings → Software update"; warn = true; }
    else if (rxState === "no-fm") { text = "FM needs the new SDR program – run Settings → Software update"; warn = true; }
    else if (listenMode === "fm" && toneSq && !ctcssCapable) { text = "tone squelch needs the new SDR program – Software update"; warn = true; }
    else if (listenMode === "fm" && toneSq) text = "♪ audio · tone squelch " + toneSq.toFixed(1) + " Hz";
    else if (listenMode === "fm" && squelch) text = "♪ audio · squelch on";
    else if (listenMode === "cw" && !cwFilterOk) { text = "CW with the SSB filter – Software update for the narrow CW filter"; warn = true; }
    else text = "♪ audio";
    state.textContent = text;
    state.classList.toggle("warn", warn);
    $("cwText").style.display = (listenMode === "cw") ? "" : "none";
    $("cwWpm").style.display = (listenMode === "cw") ? "" : "none";
}

/* the yellow pass band + the receive line over spectrum and waterfall */
function placeRxMarks() {
    for (const id of ["rxSpec", "rxWater"]) {
        const mark = $(id);
        if (!mark) continue;
        const mode = listenMode || rxMode;
        if (!mode || rxHz === null) {
            mark.classList.remove("on");
            continue;
        }
        let lo;
        let hi;
        if (mode === "cw" || mode === "fm" || mode === "am") { lo = rxHz - rxBw / 2; hi = rxHz + rxBw / 2; }
        else {
            const edge = rxBw >= 2800 ? 200 : 300;      // as the server's filter
            if (mode === "lsb") { lo = rxHz - rxBw - edge; hi = rxHz - edge; }
            else { lo = rxHz + edge; hi = rxHz + rxBw + edge; }
        }
        const span = viewSpan();
        const x = hz => ((hz - centerHz) / span + 0.5) * 100;
        const left = x(lo);
        const right = x(hi);
        const line = x(rxHz);
        if (right < 0 || left > 100) {
            mark.classList.remove("on");
            continue;
        }
        mark.classList.add("on");
        /* at least 3 px wide, the pass band is narrow at 2 MHz */
        mark.style.left = left + "%";
        mark.style.width = "max(3px, " + (right - left) + "%)";
        const inner = mark.firstChild || mark.appendChild(document.createElement("i"));
        const width = right - left || 1;
        inner.style.left = ((line - left) / width * 100) + "%";
    }
}

/* centre and sample rate from the server (other pages, the hunter) */
function syncFromServer(center, fs) {
    let changed = false;
    if (typeof fs === "number" && fs > 0 && fs !== fsHz) {
        fsHz = fs;
        clearDisplay();
        if ($("sample")) $("sample").value = String(fs);
        changed = true;
    }
    if (typeof center === "number" && center > 0 && Math.abs(center - centerHz) > 1
        && Date.now() - centerSentAt > 1500 && !(typeof $ === "function" && $("scan") && $("scan").classList.contains("active"))) {
        centerHz = center;
        changed = true;
    }
    if (changed) setCenter(centerHz, false);
}

document.querySelectorAll("[data-listen]").forEach(button => {
    button.onclick = () => startListen(button.dataset.listen);
});

if ($("filter")) {
    $("filter").onchange = () => {
        rxBw = Number($("filter").value);
        sendListen();
        placeRxMarks();
        showRx();
    };
}

/* receive there; outside the view (or near the edge): move the SDR,
   the receiver a bit beside the middle (DC spike of the RSP1B) */
function gotoRx(hz) {
    const half = viewSpan() / 2;
    if (Math.abs(hz - centerHz) > half * 0.9) {
        setCenter(hz - Math.min(viewSpan() / 8, 100000), true);
    }
    tuneRx(hz, true);
}

/* ---------- repeaters (FM): list on the Pi, tone squelch, input ---------- */
const CTCSS = [67.0, 69.3, 71.9, 74.4, 77.0, 79.7, 82.5, 85.4, 88.5, 91.5, 94.8, 97.4,
    100.0, 103.5, 107.2, 110.9, 114.8, 118.8, 123.0, 127.3, 131.8, 136.5, 141.3, 146.2,
    151.4, 156.7, 159.8, 162.2, 165.5, 167.9, 171.3, 173.8, 177.3, 179.9, 183.5, 186.2,
    189.9, 192.8, 196.6, 199.5, 203.5, 206.5, 210.7, 218.1, 225.7, 229.1, 233.6, 241.8,
    250.3, 254.1];

function repeaterAt(hz) {
    if (hz === null) return null;
    for (const repeater of repeaters) {
        if (Math.abs(repeater.out - hz) < 1000) return { repeater, input: false };
    }
    for (const repeater of repeaters) {
        if (repeater.shift && Math.abs(repeater.out + repeater.shift - hz) < 1000) return { repeater, input: true };
    }
    return null;
}

function repeaterLabel(r) {
    const shift = r.shift ? (r.shift > 0 ? " +" : " ") + (r.shift / 1e6).toFixed(r.shift % 1e5 ? 2 : 1) : "";
    return (r.out / 1e6).toFixed(4) + "  " + r.name + (r.tone ? "  " + r.tone.toFixed(1) : "") + shift;
}

function renderRepeaters() {
    const select = $("rptList");
    if (!select) return;
    select.innerHTML = '<option value="">– repeater list (' + repeaters.length + ') –</option>'
        + repeaters.map(r => `<option value="${r.id}"></option>`).join("");
    /* text by textContent: names come from imported files */
    repeaters.forEach((r, i) => {
        const option = select.options[i + 1];
        option.textContent = repeaterLabel(r);
        if (r.note) option.title = r.note;
    });
    select.value = rptSelected && repeaters.some(r => r.id === rptSelected) ? rptSelected : "";
    if (!select.value) rptSelected = null;
    $("rptInput").classList.toggle("active", rptOnInput);
}

function rptMessage(text, ok) {
    const box = $("rptMsg");
    if (!box) return;
    box.textContent = text;
    box.className = "help " + (ok === true ? "ok" : ok === false ? "bad" : "");
}

function tuneRepeater(repeater, input) {
    if (!repeater) return;
    rptSelected = repeater.id;
    rptOnInput = !!input && !!repeater.shift;
    if (listenMode !== "fm") startListen("fm");
    /* tone squelch on: follow the repeater's tone */
    if (toneSq && repeater.tone) {
        toneSq = repeater.tone;
        $("toneSq").value = String(toneSq);
    }
    gotoRx(rptOnInput ? repeater.out + repeater.shift : repeater.out);
    renderRepeaters();
    showRx();
    log("Repeater " + repeater.name + (rptOnInput ? " (input) " : " ") + formatFrequency(rxHz));
}

function handleRepeaterMessage(message) {
    if (message.type === "repeaters") {
        repeaters = Array.isArray(message.list) ? message.list : [];
        renderRepeaters();
        showRx();
    }
    if (message.type === "repeater_result") {
        rptMessage(message.text || "", !!message.ok);
        if (message.ok && message.id) {
            rptSelected = message.id;
            renderRepeaters();
        }
    }
}

/* frequency entry: "14.025" MHz, "145500" kHz, "7074k", "438.65M", "14025000" Hz */
function parseFrequency(text) {
    const match = /^\s*([\d]+(?:[.,]\d*)?)\s*(hz|k|khz|m|mhz)?\s*$/i.exec(text || "");
    if (!match) return null;
    const value = Number(match[1].replace(",", "."));
    const unit = (match[2] || "").toLowerCase();
    let hz;
    if (unit.startsWith("m")) hz = value * 1e6;
    else if (unit.startsWith("k")) hz = value * 1e3;
    else if (unit === "hz") hz = value;
    else if (value < 2000) hz = value * 1e6;        // 14.025, 145.5, 432
    else if (value < 2e6) hz = value * 1e3;         // 14025, 145500
    else hz = value;                                // 14025000
    return hz >= MIN_HZ && hz <= MAX_HZ ? Math.round(hz) : null;
}

if ($("freqForm")) {
    $("freqForm").onsubmit = event => {
        event.preventDefault();
        const input = $("freqInput");
        const hz = parseFrequency(input.value);
        input.classList.toggle("bad", hz === null);
        if (hz === null) {
            log("Frequency not understood: " + input.value + " (e.g. 14.025, 145500, 7074k)");
            return;
        }
        input.blur();
        if (listenMode) {
            gotoRx(hz);
            log("RX " + formatFrequency(rxHz));
        } else {
            setCenter(hz, true);
            log("Tuned to " + formatFrequency(centerHz));
        }
    };
    $("freqInput").addEventListener("input", () => $("freqInput").classList.remove("bad"));
}

if ($("vol")) $("vol").oninput = setVolume;

if ($("toneSq")) {
    $("toneSq").innerHTML = '<option value="0">OFF</option>'
        + CTCSS.map(t => `<option value="${t}">${t.toFixed(1)} Hz</option>`).join("");
    $("toneSq").onchange = () => {
        toneSq = Number($("toneSq").value) || 0;
        sendListen();
        showRx();
    };
}

if ($("rptList")) {
    $("rptList").onchange = () => {
        const repeater = repeaters.find(r => r.id === $("rptList").value);
        if (repeater) tuneRepeater(repeater, false);
        else rptSelected = null;
    };
    $("rptInput").onclick = () => {
        const repeater = repeaters.find(r => r.id === rptSelected);
        if (!repeater) {
            rptMessage("Choose a repeater first", false);
            return;
        }
        if (!repeater.shift) {
            rptMessage("This repeater has no shift (simplex)", false);
            return;
        }
        tuneRepeater(repeater, !rptOnInput);
    };
    $("rptDelete").onclick = () => {
        const repeater = repeaters.find(r => r.id === rptSelected);
        if (!repeater) {
            rptMessage("Choose a repeater first", false);
            return;
        }
        /* two clicks instead of a browser dialog */
        const button = $("rptDelete");
        if (button.dataset.armed !== repeater.id) {
            button.dataset.armed = repeater.id;
            button.textContent = "SURE?";
            setTimeout(() => {
                button.dataset.armed = "";
                button.textContent = "DELETE";
            }, 3000);
            return;
        }
        button.dataset.armed = "";
        button.textContent = "DELETE";
        rptSelected = null;
        sendCommand({ type: "repeater_delete", id: repeater.id });
    };
    $("rptSave").onclick = () => {
        if (rxHz === null || !listenMode) {
            rptMessage("Listen (FM) on the repeater output first", false);
            return;
        }
        const match = repeaterAt(rxHz);
        const existing = match && !match.input ? match.repeater : null;
        const name = $("rptName").value.trim() || (existing ? existing.name : "");
        sendCommand({
            type: "repeater_save",
            repeater: {
                id: existing ? existing.id : undefined,
                name,
                out: rxHz,
                shift: existing ? existing.shift : undefined,
                tone: ctcssHeard || toneSq || (existing ? existing.tone : null),
                note: existing ? existing.note : ""
            }
        });
        $("rptName").value = "";
    };
    $("rptImport").onclick = () => $("rptFile").click();
    $("rptFile").onchange = () => {
        const file = $("rptFile").files[0];
        $("rptFile").value = "";
        if (!file) return;
        if (file.size > 2000000) {
            rptMessage("File too large (max. 2 MB)", false);
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            rptMessage("Importing " + file.name + " …");
            sendCommand({ type: "repeaters_import", csv: String(reader.result || "") });
        };
        reader.readAsText(file);
    };
}

if ($("sql")) {
    $("sql").onclick = () => {
        squelch = !squelch;
        markListenButtons();
        sendListen();
        showRx();
    };
}

/* fine tuning: mouse wheel over spectrum / waterfall, arrow keys */
function wheelTune(event) {
    if (!listenMode || rxHz === null) return;
    event.preventDefault();
    const step = rxStep(listenMode, true) * (event.shiftKey ? 10 : 1);
    tuneRx(rxHz + (event.deltaY < 0 ? step : -step), true);
}
for (const id of ["spectrum", "waterfall"]) {
    if ($(id)) $(id).addEventListener("wheel", wheelTune, { passive: false });
}
document.addEventListener("keydown", event => {
    if (!listenMode || rxHz === null) return;
    if (event.target && /INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = rxStep(listenMode, true) * (event.shiftKey ? 10 : 1);
    tuneRx(rxHz + (event.key === "ArrowRight" ? step : -step), true);
});

markListenButtons();

setStatus(false);

setCenter(centerHz, false);

log("RSP1B SDR interface ready");
log("Using SHACK-SERVER /sdr");
log("LISTEN: USB / LSB / CW / FM audio from the SDR, CW as text");

connectSdr();


/* =========================================================
   DESIGN HOOKS
   ========================================================= */

/* Slider-Fuellung (--val) initial + bei jeder Bewegung */
function paintRange(el){
    const pct = (el.value - el.min) / (el.max - el.min) * 100;
    el.style.setProperty("--val", pct + "%");
}
document.querySelectorAll('input[type=range]').forEach(el => {
    paintRange(el);
    el.addEventListener("input", () => paintRange(el));
});

/* Spectrum-Card leuchtet, sobald der Stream laeuft:
   beobachtet den Status-Dot (.on) — kein Eingriff in die Stream-Logik. */
(function(){
    const dot = $("dot");
    const card = $("spectrum") ? $("spectrum").closest(".card") : null;
    if (!dot || !card) return;
    const sync = () => card.classList.toggle("live", dot.classList.contains("on"));
    new MutationObserver(sync).observe(dot, { attributes: true, attributeFilter: ["class"] });
    sync();
})();
