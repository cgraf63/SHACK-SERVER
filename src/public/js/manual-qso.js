(() => {

    const callInput =
        document.getElementById(
            "manual-qso-call"
        );

const viewButton =
    document.getElementById(
        "manual-qso-view"
    );
	const qsoButton =
    	    document.getElementById(
            "manual-qso-open"
    );

    if (
        !callInput ||
        !viewButton ||
 	!qsoButton
    ) {
        return;
    }

    callInput.addEventListener(
        "input",
        () => {

            callInput.value =
                callInput.value.toUpperCase();

        }
    );

    async function lookupCall() {

        const call =
            callInput.value
                .trim()
                .toUpperCase();

        if (!call) {
            return;
        }


        try {

            const response =
                await fetch(
                    `/api/qso/qrz/${encodeURIComponent(call)}`
                );


            if (!response.ok) {

                console.warn(
                    "QRZ lookup returned:",
                    response.status
                );

                return;
            }


            const result =
                await response.json();


            const qrz =
                result?.qrz;


            if (!qrz) {
                return;
            }


            console.log(
                "MANUAL QSO QRZ:",
                qrz
            );


            const nameInput =
                document.getElementById(
                    "manual-qso-name"
                );

            if (nameInput) {
                nameInput.value =
                    qrz.name || "";
            }


            const countryInput =
                document.getElementById(
                    "manual-qso-country"
                );

            if (countryInput) {
                countryInput.value =
                    qrz.country || "";
            }


            const ituInput =
                document.getElementById(
                    "manual-qso-itu"
                );

            if (ituInput) {
                ituInput.value =
                    qrz.ituZone ?? "";
            }


            const cqInput =
                document.getElementById(
                    "manual-qso-cq"
                );

            if (cqInput) {
                cqInput.value =
                    qrz.cqZone ?? "";
            }


            const flag =
                document.getElementById(
                    "manual-qso-flag"
                );

            if (flag) {

                flag.src = "";
                flag.alt = "";
                flag.title = "";

                if (qrz.countryCode) {

                    flag.src =
                        `/assets/flags/${qrz.countryCode}.svg`;

                    flag.alt =
                        qrz.country || "";

                    flag.title =
                        qrz.country || "";

                }

            }

            // QRZ values may be replaced when another call is typed
            for (const id of ["manual-qso-name", "manual-qso-country", "manual-qso-itu", "manual-qso-cq", "manual-qso-flag"]) {
                const element = document.getElementById(id);
                if (element) element.dataset.fromPrefix = "1";
            }

	return qrz;
        }

        catch (error) {

            console.error(
                "Manual QSO QRZ lookup failed:",
                error
            );

        }

    }

    callInput.addEventListener(
        "keydown",
        event => {

            if (event.key !== "Enter") {
                return;
            }

            event.preventDefault();

            // a suggestion is highlighted: take it
            if (window.shackCallCheck?.pickHighlighted()) {
                return;
            }

            window.shackCallCheck?.close();

            lookupCall();

        }
    );

    /*
        Band, mode and frequency follow the transceiver (CAT).
        Every change of the radio (VFO knob, spot click, tune) updates
        the fields again - also after an own entry. An own entry stays
        only until the radio moves. A spot click fills them at once,
        also without CAT.
    */
    const radioFollow = (() => {

        const unit = document.querySelector(".manual-qso-frequency-unit");
        const field = id => document.getElementById(id);

        const FT8 = [1840, 3573, 7074, 10136, 14074, 18100, 21074, 24915, 28074, 50313];
        const FT4 = [3575.5, 7047.5, 10140, 14080, 18104, 21140, 24919, 28180, 50318];

        const near = (list, khz) => list.some(value => Math.abs(value - khz) <= 3);

        let lastKhz = null;
        let lastMode = null;

        function bandFromKhz(khz) {
            return typeof qsoBandFromKHz === "function" ? qsoBandFromKHz(khz) : "";
        }

        function logMode(radioMode, khz) {
            const mode = String(radioMode || "").toUpperCase();
            if (mode.startsWith("CW")) return "CW";
            if (["USB", "LSB", "AM", "FM", "FT8", "FT4"].includes(mode)) return mode;
            if (mode === "SSB") return khz < 10000 ? "LSB" : "USB";
            if (mode.startsWith("RTTY")) return "RTTY";
            if (/DATA|PKT|-D$|DIG/.test(mode)) {
                if (near(FT8, khz)) return "FT8";
                if (near(FT4, khz)) return "FT4";
            }
            return "";
        }

        function setOption(input, value) {
            if (!input || !value) return;
            if (![...input.options].some(option => option.value === value)) return;
            input.value = value;
        }

        function formatKhz(khz) {
            return khz.toFixed(3).replace(/0+$/, "").replace(/\.$/, ".0");
        }

        function setFrequency(khz) {
            const frequency = field("manual-qso-frequency");
            if (frequency) frequency.value = formatKhz(khz);
            setOption(field("manual-qso-band"), bandFromKhz(khz));
        }

        /* a typed frequency sets its band */
        field("manual-qso-frequency")?.addEventListener("input", event => {
            const value = Number(String(event.target.value).replace(",", "."));
            const khz = value > 0 && value < 1000 ? value * 1000 : value;
            setOption(field("manual-qso-band"), bandFromKhz(khz));
        });

        /* spot click in the live spots: take it at once */
        window.addEventListener("shack:spot-tuned", event => {
            const khz = Number(event.detail?.frequencyHz) / 1000;
            if (!(khz > 0)) return;
            setFrequency(khz);
            setOption(field("manual-qso-mode"), logMode(event.detail.mode, khz));
            /* the spot's call into the form: name / country and "worked before?" */
            const spotCall = String(event.detail?.call || "").trim().toUpperCase();
            if (/^[A-Z0-9/]{3,20}$/.test(spotCall) && callInput.value.trim().toUpperCase() !== spotCall) {
                callInput.value = spotCall;
                lookupCall();
            }
            window.dispatchEvent(new Event("shack:manual-call-picked"));
            setTimeout(poll, 600);
        });

        async function poll() {

            if (document.hidden) return;

            let following = false;

            try {
                const response = await fetch("/api/radio", { cache: "no-store" });
                if (response.ok) {
                    const data = await response.json();
                    const hz = Number(data.frequency);
                    if (data.connected && hz > 0) {
                        following = true;
                        const khz = hz / 1000;
                        const frequency = field("manual-qso-frequency");
                        // only when the radio moved - an own entry stays until then
                        if (khz !== lastKhz && document.activeElement !== frequency) {
                            lastKhz = khz;
                            setFrequency(khz);
                        }
                        const mode = String(data.mode || "");
                        if (mode !== lastMode) {
                            lastMode = mode;
                            setOption(field("manual-qso-mode"), logMode(mode, khz));
                        }
                    }
                    else {
                        lastKhz = lastMode = null;
                    }
                }
            }
            catch {
                // no server / no radio - leave the fields alone
            }

            if (unit) {
                unit.classList.toggle("following", following);
                unit.title = following ? "Follows the transceiver (CAT)" : "";
            }

        }

        poll();
        setInterval(poll, 1000);

        return { poll };

    })();

    /*
        Call check while typing (js/callcheck.js): country / zones from
        the prefix at once, suggestions from spots, log, watch list, SCP.
    */
    (() => {

        const field = id => document.getElementById(id);

        /* country, zones and flag from the prefix while typing - only into
           fields that are empty or were filled this way before */
        function fillFromPrefix(entity) {

            const set = (id, value) => {
                const input = field(id);
                if (!input) return;
                if (input.value && input.dataset.fromPrefix !== "1") return;
                input.value = value ?? "";
                input.dataset.fromPrefix = value ? "1" : "";
            };

            set("manual-qso-country", entity?.name || "");
            set("manual-qso-cq", entity?.cqZone || "");
            set("manual-qso-itu", entity?.ituZone || "");

            const flag = field("manual-qso-flag");
            if (flag && (!flag.getAttribute("src") || flag.dataset.fromPrefix === "1")) {
                if (entity?.flag) {
                    flag.src = `/assets/flags/${entity.flag}.svg`;
                    flag.alt = flag.title = entity.name;
                    flag.dataset.fromPrefix = "1";
                }
                else {
                    flag.removeAttribute("src");
                    flag.alt = flag.title = "";
                    flag.dataset.fromPrefix = "";
                }
            }

        }

        /* own edits of these fields win */
        for (const id of ["manual-qso-name", "manual-qso-country", "manual-qso-cq", "manual-qso-itu"]) {
            field(id)?.addEventListener("input", event => { event.target.dataset.fromPrefix = ""; });
        }

        // the name from QRZ belongs to the previous call
        callInput.addEventListener("input", () => {
            const name = field("manual-qso-name");
            if (name && name.dataset.fromPrefix === "1") {
                name.value = "";
                name.dataset.fromPrefix = "";
            }
        });

        if (typeof window.attachCallCheck !== "function") return;

        window.shackCallCheck = window.attachCallCheck(callInput, {

            escShowsOnAir: true,

            frequencyKhz() {
                const value = Number(String(field("manual-qso-frequency")?.value || "").replace(",", "."));
                if (!Number.isFinite(value) || value <= 0) return "";
                return value < 1000 ? value * 1000 : value;
            },

            onEntity: fillFromPrefix,

            onPick(match) {
                if (match.onAir) {
                    const band = field("manual-qso-band");
                    if (band && [...band.options].some(o => o.value === match.onAir.band)) band.value = match.onAir.band;
                    const mode = field("manual-qso-mode");
                    const modeValue = String(match.onAir.mode || "").toUpperCase();
                    if (mode && [...mode.options].some(o => o.value === modeValue)) mode.value = modeValue;
                    const frequency = field("manual-qso-frequency");
                    if (frequency) frequency.value = String(match.onAir.frequency);
                }
                lookupCall();
                window.dispatchEvent(new Event("shack:manual-call-picked"));
            }

        });

    })();

    /*
        Worked before? Under the call: on this band (green), only on
        other bands (amber, new band), or a new call (cyan).
    */
    (() => {

        const box = document.getElementById("manual-qso-worked");
        const bandSelect = document.getElementById("manual-qso-band");
        if (!box) return;

        let current = null;     // { call, total, bands, last }
        let timer = null;
        let asked = "";

        const esc = text => String(text ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

        function render() {
            const call = callInput.value.trim().toUpperCase();
            if (!current || current.call !== call || call.length < 3) {
                box.hidden = true;
                box.innerHTML = "";
                return;
            }
            const band = String(bandSelect?.value || "").toLowerCase();
            const bands = current.bands || [];
            const here = bands.find(b => b.band === band);
            const others = bands.filter(b => b.band !== band).map(b => b.band.toUpperCase());
            let html;
            if (!current.total) {
                html = `<span class="mq-worked-badge new">NEW CALL</span> never worked`;
            }
            else if (here) {
                html = `<span class="mq-worked-badge here">WORKED ${esc(band.toUpperCase())}</span>`
                    + ` ${here.count} QSO${here.count === 1 ? "" : "s"} · ${esc(here.modes.join("/"))} · last ${esc(here.last)}`
                    + (others.length ? ` · also ${esc(others.join(" "))}` : "");
            }
            else {
                html = `<span class="mq-worked-badge other">NEW BAND</span>`
                    + ` worked on ${esc(others.join(" "))}`
                    + (current.last ? ` · last ${esc(current.last.date)}` : "");
            }
            box.innerHTML = html;
            box.hidden = false;
        }

        async function lookup() {
            const call = callInput.value.trim().toUpperCase();
            if (!/^[A-Z0-9/]{3,20}$/.test(call)) {
                current = null;
                render();
                return;
            }
            asked = call;
            try {
                const response = await fetch(`/api/qso/worked/${encodeURIComponent(call)}`, { cache: "no-store" });
                if (!response.ok) return;
                const data = await response.json();
                if (asked !== call) return;         // typed on meanwhile
                current = data;
            }
            catch {
                current = null;
            }
            render();
        }

        let typedAt = 0;
        callInput.addEventListener("input", () => {
            typedAt = Date.now();
            clearTimeout(timer);
            render();
            timer = setTimeout(lookup, 350);
        });
        callInput.addEventListener("change", lookup);
        window.addEventListener("shack:manual-call-picked", () => setTimeout(lookup, 50));
        bandSelect?.addEventListener("change", render);

        /* the band also follows the radio (CAT) without a change event */
        let lastBand = bandSelect?.value;
        setInterval(() => {
            if (bandSelect && bandSelect.value !== lastBand) {
                lastBand = bandSelect.value;
                render();
            }
            /* a call filled in without typing: suggestion picked, spot / cluster click */
            const call = callInput.value.trim().toUpperCase();
            if (call !== asked && call.length >= 3 && Date.now() - typedAt > 600) lookup();
        }, 1000);

        /* after logging a QSO: count again */
        window.addEventListener("shack:qso-logged", () => { asked = ""; });
    })();

    /*View callsign */

    viewButton.addEventListener(
        "click",
        async () => {

            const qrz =
                await lookupCall();

            if (!qrz) {
                return;
            }

            if (
                typeof window.showSpotDetails !==
                "function"
            ) {

                console.error(
                    "showSpotDetails() is not available."
                );

                return;
            }

            const spot = {

                call:
                    qrz.call ||
                    callInput.value
                        .trim()
                        .toUpperCase(),

                name:
                    qrz.name || "",

                country:
                    qrz.country || "",

                countryCode:
                    qrz.countryCode || "",

                image:
                    qrz.image || "",

                locator:
                    qrz.locator || "",

                ituZone:
                    qrz.ituZone,

                cqZone:
                    qrz.cqZone,

                dxcc:
                    qrz.dxcc,

                latitude:
                    qrz.latitude,

                longitude:
                    qrz.longitude

            };

            window.showSpotDetails(
                spot
            );

        }
    );

    /*
        Manual QSO Watch
    */

    const watchCheckbox =
        document.getElementById(
            "manual-qso-watch"
        );

    const watchAlert =
        document.getElementById(
            "manual-qso-watch-alert"
        );

    const watchAddButton =
        document.getElementById(
            "manual-qso-add-watch"
        );

    const watchListElement =
        document.getElementById(
            "manual-qso-watch-list-items"
        );

    /*
        The watch list lives on the server (/api/watchlist): the same
        list on all devices, and the server sends push notifications
        when a callsign is spotted (Settings -> Watch list notifications).
        Entries of the old browser list (localStorage) are moved to the
        server once.
    */
    let watchList = [];
    let watchPush = new Map();

    let watchDetectedCalls = new Set();
    let watchDetectedTimers = new Map();

    let watchBaselinePending = true;
    let watchSeenSpots = new Set();
    let watchTimer = null;


    function getWatchSpotKey(spot) {

        return [
            spot.callsign || spot.call || "",
            spot.frequency || "",
            spot.mode || "",
            spot.time || ""
        ]
            .join("|")
            .toUpperCase();

    }


    function clearWatchAlert() {

        if (watchTimer !== null) {

            clearTimeout(watchTimer);
            watchTimer = null;

        }


        callInput.classList.remove(
            "manual-qso-call-detected"
        );

        callInput.classList.remove(
            "manual-qso-call-detected-blink"
        );


        if (watchAlert) {

            watchAlert.classList.remove(
                "active"
            );

            watchAlert.innerHTML = "";

        }

    }


    function showWatchDetection(spot) {

        const callsign =
            (
                spot.callsign ||
                spot.call ||
                ""
            )
                .toUpperCase();


        const frequency =
            Number(spot.frequency);


        const frequencyMHz =
            Number.isFinite(frequency)
                ? (frequency / 1000).toFixed(3)
                : "";


        const mode =
            spot.mode || "";


        callInput.classList.add(
            "manual-qso-call-detected"
        );

        callInput.classList.add(
            "manual-qso-call-detected-blink"
        );


        if (watchAlert) {

            watchAlert.innerHTML = `
                <div class="manual-qso-watch-detected">
                    ${callsign} DETECTED!
                </div>
                <div class="manual-qso-watch-info">
                    ${frequencyMHz} MHz&nbsp;&nbsp; ${mode}
                </div>
            `;

            watchAlert.classList.add(
                "active"
            );

        }


        if (watchTimer !== null) {

            clearTimeout(watchTimer);

        }


        watchTimer =
            setTimeout(
                () => {

                    clearWatchAlert();

                },
                30000
            );

    }


    function applyServerWatchList(entries) {

        const list =
            (Array.isArray(entries) ? entries : [])
                .map(entry => ({
                    callsign: String(entry.callsign || "").toUpperCase(),
                    push: entry.push !== 0 && entry.push !== false
                }))
                .filter(entry => entry.callsign);

        const changed =
            JSON.stringify(list) !==
            JSON.stringify(watchList.map(call => ({ callsign: call, push: watchPush.get(call) !== false })));

        watchList = list.map(entry => entry.callsign);
        watchPush = new Map(list.map(entry => [entry.callsign, entry.push]));

        if (changed) {
            renderWatchList();
            window.dispatchEvent(new CustomEvent("watchlistChanged"));
        }

    }

    async function loadWatchList() {

        try {
            const response = await fetch("/api/watchlist", { cache: "no-store" });
            if (response.ok) {
                applyServerWatchList(await response.json());
            }
        }
        catch {
            // server not reachable: keep the current list
        }

    }

    /* Old browser list -> server, once */
    async function migrateLocalWatchList() {

        let local = [];

        try {
            local = JSON.parse(localStorage.getItem("shack-server-watch-list") || "[]");
        }
        catch {
            local = [];
        }

        if (!Array.isArray(local) || !local.length) {
            return;
        }

        let allOk = true;

        for (const callsign of local) {
            try {
                const response = await fetch("/api/watchlist", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ callsign })
                });
                if (!response.ok && response.status !== 400) allOk = false;
            }
            catch {
                allOk = false;
            }
        }

        if (allOk) {
            try { localStorage.removeItem("shack-server-watch-list"); } catch { /* ignore */ }
        }

    }

    async function addToWatchList(callsign) {

        const response = await fetch("/api/watchlist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ callsign })
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.error || `HTTP ${response.status}`);
        }

        await loadWatchList();

    }

    async function removeFromWatchList(callsign) {

        await fetch(`/api/watchlist/${encodeURIComponent(callsign)}`, { method: "DELETE" });

        await loadWatchList();

    }

    async function setWatchPush(callsign, push) {

        await fetch(`/api/watchlist/${encodeURIComponent(callsign)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ push })
        });

        await loadWatchList();

    }

    /* used by the settings (push on / off per callsign) */
    window.shackWatchList = {
        reload: loadWatchList,
        setPush: setWatchPush
    };


    function renderWatchList() {

        if (!watchListElement) {
            return;
        }

        watchListElement.innerHTML = "";

        for (const callsign of watchList) {

            const row =
                document.createElement("div");

            row.className =
                "manual-qso-watch-item";

            const detected =
                watchDetectedCalls.has(callsign);

            const push =
                watchPush.get(callsign) !== false;

            row.innerHTML = `
                <span class="manual-qso-watch-item-call">
                    ${callsign}
                </span>

                <span class="manual-qso-watch-item-status">
                    ${
                        detected
                            ? '<span class="manual-qso-watch-detected-button">DETECTED!</span>'
                            : ""
                    }
                </span>

                <button
                    type="button"
                    class="manual-qso-watch-push ${push ? "on" : "off"}"
                    data-callsign="${callsign}"
                    title="${push ? "Push notification to the phone: on (click to switch off)" : "Push notification to the phone: off (click to switch on)"}"
                >${push ? "🔔" : "🔕"}</button>

                <button
                    type="button"
                    class="manual-qso-watch-remove"
                    data-callsign="${callsign}"
                    title="Remove from watch list"
                >×</button>
            `;

            watchListElement.appendChild(row);

        }

    }


    function markWatchDetected(callsign) {

        watchDetectedCalls.add(
            callsign
        );

        if (
            watchDetectedTimers.has(callsign)
        ) {
            clearTimeout(
                watchDetectedTimers.get(callsign)
            );
        }

        watchDetectedTimers.set(
            callsign,
            setTimeout(
                () => {

                    watchDetectedCalls.delete(
                        callsign
                    );

                    watchDetectedTimers.delete(
                        callsign
                    );

                    renderWatchList();

                },
                30000
            )
        );

        renderWatchList();

    }


    if (watchAddButton) {

        watchAddButton.addEventListener(
            "click",
            () => {

                const callsign =
                    callInput.value
                        .trim()
                        .toUpperCase();

                if (
                    !callsign ||
                    watchList.includes(callsign)
                ) {
                    return;
                }

                watchList.push(callsign);
                watchPush.set(callsign, true);
                renderWatchList();

                addToWatchList(callsign).catch(error => {
                    alert(`Watch list: ${error.message}`);
                    void loadWatchList();
                });

                watchCheckbox.checked = true;

                clearWatchAlert();

                watchSeenSpots =
                    new Set();

                watchBaselinePending = true;

            }
        );

    }


    if (watchListElement) {

        watchListElement.addEventListener(
            "click",
            (event) => {

                const pushButton =
                    event.target.closest(
                        ".manual-qso-watch-push"
                    );

                if (pushButton) {
                    const call = pushButton.dataset.callsign;
                    void setWatchPush(call, watchPush.get(call) === false);
                    return;
                }

                const button =
                    event.target.closest(
                        ".manual-qso-watch-remove"
                    );

                if (!button) {
                    return;
                }

                const callsign =
                    button.dataset.callsign;

                watchList =
                    watchList.filter(
                        call => call !== callsign
                    );

                renderWatchList();

                void removeFromWatchList(callsign);

                clearWatchAlert();

            }
        );

    }


    renderWatchList();

    (async () => {
        await migrateLocalWatchList();
        await loadWatchList();
    })();

    /* other devices / the settings may change the list */
    setInterval(loadWatchList, 60000);


    window.checkManualQsoWatch =
        function(spots) {

            if (
                !watchCheckbox ||
                !watchCheckbox.checked
            ) {
                return;
            }


            if (!watchList.length) {
                return;
            }


            if (!Array.isArray(spots)) {
                return;
            }


            /*
                First update after WATCH is enabled:
                establish a baseline.

                Existing spots must NOT trigger
                a detection.
            */

            if (watchBaselinePending) {

                watchSeenSpots =
                    new Set(
                        spots.map(
                            getWatchSpotKey
                        )
                    );

                watchBaselinePending =
                    false;

                return;

            }


            for (const spot of spots) {

                const spotCall =
                    (
                        spot.callsign ||
                        spot.call ||
                        ""
                    )
                        .trim()
                        .toUpperCase();


                if (
                    !watchList.includes(spotCall)
                ) {
                    continue;
                }


                const key =
                    getWatchSpotKey(spot);


                if (
                    watchSeenSpots.has(key)
                ) {
                    continue;
                }


                watchSeenSpots.add(key);

                showWatchDetection(
                    spot
                );

                if (
                    watchList.includes(
                        spotCall
                    )
                ) {
                    markWatchDetected(
                        spotCall
                    );
                }

                break;

            }

        };


    if (watchCheckbox) {

        watchCheckbox.addEventListener(
            "change",
            () => {

                clearWatchAlert();

                watchSeenSpots =
                    new Set();

                watchBaselinePending =
                    watchCheckbox.checked;

            }
        );

    }

qsoButton.addEventListener(
    "click",
    () => {

        const call =
            document.getElementById(
                "manual-qso-call"
            )?.value
                .trim()
                .toUpperCase() || "";

        if (!call) {
            return;
        }


        const name =
            document.getElementById(
                "manual-qso-name"
            )?.value
                .trim() || "";


        const country =
            document.getElementById(
                "manual-qso-country"
            )?.value
                .trim() || "";


        const band =
            document.getElementById(
                "manual-qso-band"
            )?.value || "";


        const mode =
            document.getElementById(
                "manual-qso-mode"
            )?.value || "";


        const ituZone =
            Number(
                document.getElementById(
                    "manual-qso-itu"
                )?.value
            ) || undefined;


        const cqZone =
            Number(
                document.getElementById(
                    "manual-qso-cq"
                )?.value
            ) || undefined;


        const frequencyMHz =
            Number(
                document.getElementById(
                    "manual-qso-frequency"
                )?.value
            );


        const spot = {

            call,

            name,

            country,

            band,

            mode,

            ituZone,

            cqZone,

            frequency:
                frequencyMHz

        };


        if (
            typeof window.openQsoDialog !==
            "function"
        ) {

            console.error(
                "openQsoDialog() is not available."
            );

            return;
        }


        window.openQsoDialog(
            spot,
            {}
        );

    }
);

})();
