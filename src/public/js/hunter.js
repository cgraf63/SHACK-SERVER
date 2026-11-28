/*
 * DX HUNTER page (hunter.html) - the transceiver listens for the
 * stations you still need.
 *
 *   GET  /api/hunter           state, queue, results
 *   POST /api/hunter/config    { enabled, cw, ssb, bands }
 *   POST /api/hunter/clear
 *
 * Radar: azimuthal map around the own QTH, the needed stations at their
 * bearing and distance in the colours of the live spots (new country
 * white, country on a new band violet, station on a new band yellow);
 * a station heard here blinks green, a signal without the callsign has
 * a green ring. NEAR = a spotter near you hears it (as in the dashboard).
 */
(() => {

    const BANDS = ["160m", "80m", "60m", "40m", "30m", "20m", "17m", "15m", "12m", "10m", "6m"];
    const LEVEL_COLORS = {
        "NEW COUNTRY": "#e8e8e8",
        "NEW BAND COUNTRY": "#9c6ade",
        "NEW BAND": "#ffe14d",
        "NEW MODE": "#00c853"
    };
    const LEVEL_SHORT = { "NEW COUNTRY": "NEW COUNTRY", "NEW BAND COUNTRY": "NEW BAND (COUNTRY)", "NEW BAND": "NEW BAND (STATION)", "NEW MODE": "NEW MODE" };
    const GREEN = "#2ee88c";

    let data = null;
    let offset = 0;
    let qth = null;
    let busy = false;
    let sweep = 0;
    let points = [];            // drawn stations { x, y, item, kind }
    let hover = null;

    const $ = id => document.getElementById(id);
    const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const now = () => Date.now() + offset;
    const flagUrl = code => code ? `/assets/flags/${code}.svg` : "";
    const near = item => item?.nearby ? `<span class="heard-near-badge" title="${esc(item.near || "Heard near you")}">NEAR</span>` : "";

    /* ------------------------------------------------------------ geo */

    function locatorToLatLon(locator) {
        const loc = String(locator || "").trim().toUpperCase();
        if (!/^[A-R]{2}[0-9]{2}/.test(loc)) return null;
        let lon = (loc.charCodeAt(0) - 65) * 20 - 180 + Number(loc[2]) * 2;
        let lat = (loc.charCodeAt(1) - 65) * 10 - 90 + Number(loc[3]);
        if (/^[A-X]{2}$/.test(loc.slice(4, 6))) {
            lon += (loc.charCodeAt(4) - 65) / 12 + 1 / 24;
            lat += (loc.charCodeAt(5) - 65) / 24 + 1 / 48;
        }
        else {
            lon += 1;
            lat += 0.5;
        }
        return { lat, lon };
    }

    function bearingDistance(from, to) {
        const rad = Math.PI / 180;
        const φ1 = from.lat * rad, φ2 = to.lat * rad, Δλ = (to.lon - from.lon) * rad;
        const y = Math.sin(Δλ) * Math.cos(φ2);
        const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
        const bearing = (Math.atan2(y, x) / rad + 360) % 360;
        const a = Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
        return { bearing, distance: 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) };
    }

    function geoOf(item) {
        if (!qth || item.lat == null || item.lon == null) return null;
        return bearingDistance(qth, { lat: item.lat, lon: item.lon });
    }

    /* ------------------------------------------------------------ server */

    async function load() {
        try {
            const response = await fetch("/api/hunter", { cache: "no-store" });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            data = await response.json();
            offset = data.now - Date.now();
            render();
        }
        catch (error) {
            showAlert(`DX Hunter not reachable (${error.message})`, "error");
        }
    }

    async function post(url, body) {
        busy = true;
        renderControls();
        try {
            const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body ?? {})
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
            data = result;
            offset = data.now - Date.now();
        }
        catch (error) {
            showAlert(error.message, "error");
        }
        busy = false;
        render();
    }

    function config(patch) {
        post("/api/hunter/config", { ...(data?.config || {}), ...patch });
    }

    /* ------------------------------------------------------------ render */

    function showAlert(text) {
        const box = $("dh-alert");
        box.hidden = !text;
        box.textContent = text || "";
    }

    function renderControls() {
        const c = data?.config || { enabled: false, cw: true, ssb: true, bands: [] };
        document.querySelectorAll("[data-opt]").forEach(button => button.classList.toggle("on", Boolean(c[button.dataset.opt])));
        document.querySelectorAll("[data-source]").forEach(button => {
            button.classList.toggle("active", (c.source || "radio") === button.dataset.source);
            if (button.dataset.source === "sdr" && data?.sdr && !data.sdr.available) {
                button.disabled = true;
                button.title = "No SDR on this SHACK-SERVER (RSP1B with SDRplay API)";
            }
        });
        document.querySelectorAll("#dh-bands [data-band]").forEach(button => button.classList.toggle("on", c.bands.includes(button.dataset.band)));
        const start = $("dh-start");
        start.classList.toggle("running", c.enabled);
        $("dh-start-text").textContent = busy ? "…" : c.enabled ? "STOP" : "HUNT";
        start.disabled = busy;
    }

    function render() {
        if (!data) return;
        renderControls();

        const state = $("dh-state");
        const labels = { off: "OFF", hunting: "HUNTING", waiting: "WAITING", paused: "PAUSED", error: "ERROR" };
        state.textContent = `${labels[data.status] || data.status.toUpperCase()}${data.config.enabled ? ` · ${data.source === "sdr" ? "SDR" : "TRX"}` : ""}`;
        state.className = `bm-source ${data.status}`;

        let alert = "";
        if (data.status === "paused") alert = `${data.message || "Paused"} – the hunter goes on in ${Math.ceil(data.pausedFor / 60)} min`;
        else if (data.status === "error") alert = data.message;
        showAlert(alert);

        const heard = data.results.filter(r => r.status === "heard").length;
        $("dh-count").textContent = data.config.enabled
            ? `${data.queue.length} to check · ${data.results.length} checked`
            : "switched off";
        $("dh-summary").textContent = data.results.length ? `${heard} heard · ${data.results.length} checked` : "";

        renderNow();
        renderResults();
    }

    function renderNow() {
        const c = data.current;
        const img = $("dh-flag");
        if (c?.flag) img.src = flagUrl(c.flag);
        else img.removeAttribute("src");
        img.style.visibility = c?.flag ? "visible" : "hidden";
        $("dh-call").innerHTML = c ? `${esc(c.call)}${near(c)}` : "—";
        $("dh-entity").textContent = c ? c.entity
            : data.config.enabled ? (data.message || "Waiting for needed spots")
            : data.config.source === "sdr" ? "Press HUNT – the SDR listens, the transceiver stays free" : "Press HUNT to start";
        $("dh-qrg").textContent = c ? `${c.band} · ${(c.frequency / 1000).toFixed(3)} · ${c.mode}` : "—";
        $("dh-level").textContent = c ? LEVEL_SHORT[c.level] || c.level : "—";
        $("dh-level").style.color = c ? LEVEL_COLORS[c.level] : "";
        $("dh-sm").textContent = c?.smeter || "—";

        const decoded = $("dh-decoded");
        if (c && c.mode === "CW") {
            const text = c.decoded || "";
            const core = (c.call.split("/").sort((a, b) => b.length - a.length)[0] || "").replace(/[^A-Z0-9]/g, "");
            decoded.innerHTML = !text ? "listening …"
                : core.length >= 3 ? esc(text).split(core).join(`<mark>${core}</mark>`) : esc(text);
        }
        else {
            decoded.textContent = c ? "SSB – signal level only" : "—";
        }
    }

    function age(at) {
        const minutes = Math.max(0, Math.round((now() - at) / 60000));
        return minutes < 1 ? "now" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
    }

    function renderResults() {
        const list = $("dh-results");
        const rows = [...data.results].sort((a, b) =>
            ({ heard: 0, signal: 1, quiet: 2 })[a.status] - ({ heard: 0, signal: 1, quiet: 2 })[b.status] || b.at - a.at);
        if (!rows.length) {
            list.innerHTML = `<div class="bm-empty">${data.config.enabled ? "Nothing checked yet" : "Press HUNT – the transceiver checks the needed spots one after the other"}</div>`;
            return;
        }
        list.innerHTML = rows.map(r => `
            <div class="bm-onair-row ${r.status}" data-khz="${r.frequency}" data-mode="${r.mode}" title="${esc(r.text ? `Decoded: ${r.text}` : r.status === "signal" ? "A signal, but no callsign decoded" : "Not heard")} – click to tune">
                <span class="dh-badge ${r.status}">${r.status === "heard" ? "HEARD" : r.status === "signal" ? "SIGNAL" : "—"}</span>
                <span class="bm-onair-band">${(r.frequency / 1000).toFixed(3)}</span>
                ${r.flag ? `<img src="${flagUrl(r.flag)}" alt="" title="${esc(r.entity)}">` : "<span></span>"}
                <span><b style="color:${LEVEL_COLORS[r.level]}">${esc(r.call)}</b>${near(r)}<small>${esc(r.entity)}</small></span>
                <span class="meta">${esc(r.mode)} ${r.smeter ? `· ${esc(r.smeter)}` : ""} · ${age(r.at)}</span>
            </div>`).join("");
    }

    /* ------------------------------------------------------------ canvas */

    const radar = $("dh-radar");
    const trace = $("dh-trace");

    function sizeCanvas(canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const w = Math.max(1, Math.round(rect.width * dpr));
        const h = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        return { w, h, dpr };
    }

    function drawRadar(time) {

        const { w, h, dpr } = sizeCanvas(radar);
        const ctx = radar.getContext("2d");
        const cx = w / 2, cy = h / 2;
        const R = Math.min(w, h) / 2 - 26 * dpr;

        ctx.clearRect(0, 0, w, h);

        const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.05);
        bg.addColorStop(0, "rgba(0, 229, 255, 0.10)");
        bg.addColorStop(0.6, "rgba(0, 60, 80, 0.10)");
        bg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineWidth = dpr;
        ctx.font = `${10 * dpr}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        [5000, 10000, 15000, 20000].forEach(km => {
            const r = R * km / 20000;
            ctx.strokeStyle = km === 20000 ? "rgba(0, 229, 255, 0.35)" : "rgba(0, 229, 255, 0.12)";
            ctx.setLineDash(km === 20000 ? [] : [3 * dpr, 5 * dpr]);
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = "rgba(111, 141, 153, 0.8)";
            if (km < 20000) ctx.fillText(`${km / 1000}k km`, cx + 4 * dpr, cy - r - 2 * dpr);
        });
        ctx.setLineDash([]);

        for (let a = 0; a < 360; a += 30) {
            const rad = (a - 90) * Math.PI / 180;
            ctx.strokeStyle = a % 90 === 0 ? "rgba(0, 229, 255, 0.16)" : "rgba(0, 229, 255, 0.06)";
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(rad) * R, cy + Math.sin(rad) * R);
            ctx.stroke();
        }
        ctx.fillStyle = "#7ceaff";
        ctx.font = `700 ${12 * dpr}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        [["N", 0], ["E", 90], ["S", 180], ["W", 270]].forEach(([label, a]) => {
            const rad = (a - 90) * Math.PI / 180;
            ctx.fillText(label, cx + Math.cos(rad) * (R + 14 * dpr), cy + Math.sin(rad) * (R + 14 * dpr));
        });

        // sweep: towards the station we listen to, otherwise slowly round
        const current = data?.current;
        const currentGeo = current ? geoOf(current) : null;
        const target = currentGeo ? currentGeo.bearing : ((now() % 60000) / 60000) * 360;
        const diff = ((target - sweep + 540) % 360) - 180;
        sweep = (sweep + diff * (currentGeo ? 0.08 : 1) + 360) % 360;

        if (data?.config?.enabled) {
            const sweepRad = (sweep - 90) * Math.PI / 180;
            if (ctx.createConicGradient) {
                const cone = ctx.createConicGradient(sweepRad - Math.PI / 3, cx, cy);
                cone.addColorStop(0, "rgba(0, 229, 255, 0)");
                cone.addColorStop(1 / 6, "rgba(0, 229, 255, 0.22)");
                cone.addColorStop(1 / 6 + 0.001, "rgba(0, 229, 255, 0)");
                cone.addColorStop(1, "rgba(0, 229, 255, 0)");
                ctx.fillStyle = cone;
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                ctx.arc(cx, cy, R, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.strokeStyle = "rgba(0, 229, 255, 0.85)";
            ctx.lineWidth = 2 * dpr;
            ctx.shadowColor = "#00e5ff";
            ctx.shadowBlur = 12 * dpr;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(sweepRad) * R, cy + Math.sin(sweepRad) * R);
            ctx.stroke();
            ctx.shadowBlur = 0;
        }

        // QTH
        const pulse = (Math.sin(time / 400) + 1) / 2;
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "#00e5ff";
        ctx.shadowBlur = (10 + pulse * 10) * dpr;
        ctx.beginPath();
        ctx.arc(cx, cy, 4 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        if (!data) return;

        // stations: results + queue + current (one dot per call)
        const items = new Map();
        for (const q of data.queue) items.set(`${q.call}|${q.band}`, { item: q, kind: "queue" });
        for (const r of data.results) items.set(`${r.call}|${r.band}`, { item: r, kind: r.status });
        if (current) items.set(`${current.call}|${current.band}`, { item: current, kind: "current" });

        const blinkOn = Math.floor(time / 450) % 2 === 0;
        points = [];
        ctx.font = `700 ${11 * dpr}px Inter, system-ui, sans-serif`;
        ctx.textBaseline = "middle";

        const order = { quiet: 0, queue: 1, signal: 2, heard: 3, current: 4 };
        [...items.values()].sort((a, b) => order[a.kind] - order[b.kind]).forEach(({ item, kind }) => {

            const g = geoOf(item);
            if (!g) return;
            const r = Math.min(1, g.distance / 20000) * R;
            const rad = (g.bearing - 90) * Math.PI / 180;
            const x = cx + Math.cos(rad) * r;
            const y = cy + Math.sin(rad) * r;
            points.push({ x: x / dpr, y: y / dpr, item, kind });

            const base = LEVEL_COLORS[item.level] || "#e8e8e8";
            const isHover = hover && hover.item === item;
            let color = base;
            let size = (4.5 + (isHover ? 2 : 0)) * dpr;

            ctx.globalAlpha = kind === "quiet" ? 0.4 : 1;

            // listening now: path + pulsing ring
            if (kind === "current") {
                const grad = ctx.createLinearGradient(cx, cy, x, y);
                grad.addColorStop(0, "rgba(0,229,255,0.0)");
                grad.addColorStop(1, "rgba(255,255,255,0.75)");
                ctx.strokeStyle = grad;
                ctx.lineWidth = 1.5 * dpr;
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                ctx.lineTo(x, y);
                ctx.stroke();
                const phase = (time / 1400) % 1;
                ctx.strokeStyle = `rgba(255,255,255,${1 - phase})`;
                ctx.lineWidth = 2 * dpr;
                ctx.beginPath();
                ctx.arc(x, y, (8 + phase * 22) * dpr, 0, Math.PI * 2);
                ctx.stroke();
                size = 6 * dpr;
            }

            // heard here: blinks green
            if (kind === "heard") {
                size = 6.5 * dpr;
                color = blinkOn ? GREEN : base;
                if (blinkOn) {
                    ctx.shadowColor = GREEN;
                    ctx.shadowBlur = 18 * dpr;
                }
            }

            // NEAR: small lime tick ring
            if (item.nearby && kind !== "heard") {
                ctx.strokeStyle = "rgba(155, 224, 90, 0.75)";
                ctx.lineWidth = dpr;
                ctx.setLineDash([2 * dpr, 2 * dpr]);
                ctx.beginPath();
                ctx.arc(x, y, size + 4 * dpr, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x, y, size, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;

            // signal without the callsign: green ring
            if (kind === "signal") {
                ctx.strokeStyle = GREEN;
                ctx.lineWidth = 2 * dpr;
                ctx.beginPath();
                ctx.arc(x, y, size + 3 * dpr, 0, Math.PI * 2);
                ctx.stroke();
            }

            const right = x <= cx;
            ctx.textAlign = right ? "right" : "left";
            ctx.fillStyle = kind === "current" ? "#ffffff" : kind === "heard" ? GREEN : "rgba(216, 238, 245, 0.85)";
            ctx.fillText(item.call, x + (right ? -1 : 1) * (size + 7 * dpr), y);
            ctx.globalAlpha = 1;
        });
    }

    function drawTrace() {

        const { w, h, dpr } = sizeCanvas(trace);
        const ctx = trace.getContext("2d");
        ctx.clearRect(0, 0, w, h);

        const c = data?.current;
        const span = c ? Math.max(1000, c.until - c.startedAt) : 20000;
        const pad = 6 * dpr;
        const maxDb = 40;
        const yOf = db => h - pad - Math.max(0, Math.min(maxDb, db)) / maxDb * (h - 2 * pad);
        const xOf = t => pad + (t / span) * (w - 2 * pad);

        ctx.strokeStyle = "rgba(255,255,255,0.05)";
        ctx.lineWidth = dpr;
        for (let s = 0; s <= span; s += 1000) {
            ctx.beginPath();
            ctx.moveTo(xOf(s), pad);
            ctx.lineTo(xOf(s), h - pad);
            ctx.stroke();
        }

        const pts = c?.trace || [];
        if (pts.length > 1) {
            const grad = ctx.createLinearGradient(0, pad, 0, h - pad);
            grad.addColorStop(0, "rgba(46, 232, 140, 0.55)");
            grad.addColorStop(1, "rgba(0, 229, 255, 0.02)");
            ctx.beginPath();
            ctx.moveTo(xOf(pts[0][0]), h - pad);
            pts.forEach(([t, db]) => ctx.lineTo(xOf(t), yOf(db)));
            ctx.lineTo(xOf(pts[pts.length - 1][0]), h - pad);
            ctx.closePath();
            ctx.fillStyle = grad;
            ctx.fill();
            ctx.beginPath();
            pts.forEach(([t, db], i) => (i ? ctx.lineTo(xOf(t), yOf(db)) : ctx.moveTo(xOf(t), yOf(db))));
            ctx.strokeStyle = GREEN;
            ctx.lineWidth = 1.5 * dpr;
            ctx.shadowColor = GREEN;
            ctx.shadowBlur = 6 * dpr;
            ctx.stroke();
            ctx.shadowBlur = 0;
        }
        else {
            ctx.fillStyle = "rgba(111, 141, 153, 0.8)";
            ctx.font = `${11 * dpr}px Inter, system-ui, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(c ? "listening …" : "signal of the station we listen to", w / 2, h / 2);
        }

        if (c) {
            const t = Math.min(span, now() - c.startedAt);
            ctx.strokeStyle = "rgba(0, 229, 255, 0.8)";
            ctx.lineWidth = dpr;
            ctx.beginPath();
            ctx.moveTo(xOf(t), pad);
            ctx.lineTo(xOf(t), h - pad);
            ctx.stroke();
        }
    }

    function frame(time) {
        drawRadar(time);
        drawTrace();

        const c = data?.current;
        if (c) {
            const span = Math.max(1000, c.until - c.startedAt);
            const left = Math.max(0, c.until - now());
            $("dh-sec").textContent = String(Math.ceil(left / 1000));
            $("dh-ring").style.strokeDashoffset = String(326.7 * (left / span));
        }
        else {
            $("dh-sec").textContent = "--";
            $("dh-ring").style.strokeDashoffset = "326.7";
        }

        requestAnimationFrame(frame);
    }

    /* ------------------------------------------------------------ events */

    $("dh-bands").innerHTML = BANDS.map(b => `<button type="button" data-band="${b}">${b.replace("m", "")}</button>`).join("");

    document.addEventListener("click", async event => {

        const source = event.target.closest("[data-source]");
        if (source) {
            if (!source.disabled) config({ source: source.dataset.source });
            return;
        }

        if (event.target.closest("#dh-start")) {
            config({ enabled: !data?.config?.enabled });
            return;
        }

        const opt = event.target.closest("[data-opt]");
        if (opt) {
            const key = opt.dataset.opt;
            const next = !data?.config?.[key];
            const other = key === "cw" ? "ssb" : "cw";
            // at least one mode
            config(next || data?.config?.[other] ? { [key]: next } : { [key]: false, [other]: true });
            return;
        }

        const band = event.target.closest("#dh-bands [data-band]");
        if (band) {
            const bands = new Set(data?.config?.bands || []);
            if (bands.has(band.dataset.band)) bands.delete(band.dataset.band);
            else bands.add(band.dataset.band);
            config({ bands: [...bands] });
            return;
        }

        if (event.target.closest("#dh-clear")) {
            post("/api/hunter/clear");
            return;
        }

        const row = event.target.closest(".dh-results [data-khz]");
        if (row) {
            try {
                await fetch("/api/radio/tune", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ frequency: Math.round(Number(row.dataset.khz) * 1000), mode: row.dataset.mode })
                });
            }
            catch { /* radio not reachable */ }
        }
    });

    radar.addEventListener("mousemove", event => {
        const rect = radar.getBoundingClientRect();
        const x = event.clientX - rect.left, y = event.clientY - rect.top;
        let found = null, best = 14;
        for (const p of points) {
            const d = Math.hypot(p.x - x, p.y - y);
            if (d < best) { best = d; found = p; }
        }
        hover = found;
        const tip = $("dh-tip");
        if (!found) { tip.hidden = true; return; }
        const it = found.item;
        const g = geoOf(it);
        const state = { heard: "HEARD here", signal: "signal, callsign not decoded", quiet: "not heard", queue: "waiting to be checked", current: "listening now" }[found.kind];
        tip.innerHTML = `<b>${esc(it.call)}</b> · ${esc(it.entity)}${it.nearby ? " · NEAR" : ""}<br>${esc(it.band)} · ${(it.frequency / 1000).toFixed(3)} · ${esc(it.mode)}<br>${esc(LEVEL_SHORT[it.level] || it.level)}<br>${g ? `${Math.round(g.distance).toLocaleString("de-CH")} km · ${Math.round(g.bearing)}°<br>` : ""}<span style="color:${found.kind === "heard" || found.kind === "signal" ? GREEN : "#6f8d99"}">${state}</span>`;
        tip.style.left = `${x}px`;
        tip.style.top = `${y}px`;
        tip.hidden = false;
    });

    radar.addEventListener("mouseleave", () => {
        hover = null;
        $("dh-tip").hidden = true;
    });

    /* ------------------------------------------------------------ start */

    fetch("/api/station", { cache: "no-store" })
        .then(r => r.json())
        .then(station => { qth = locatorToLatLon(station.locator); })
        .catch(() => undefined);

    function schedule() {
        setTimeout(async () => {
            if (!document.hidden) await load();
            schedule();
        }, data?.current ? 500 : 2000);
    }

    load().then(schedule);
    requestAnimationFrame(frame);

})();
