let liveSpotsTimer = null;
console.log("LIVE SPOTS JS LOADED");

let currentSpots = [];

/*
 * Rows of the live spots table: as many as fit between the table head
 * and the bottom of the window (minus the CW lines), so the dashboard
 * does not scroll and no row hides behind the CW bar.
 */
let liveSpotRowHeight = 32;

/*
 * Country name for a flag code. Intl.DisplayNames throws for codes
 * like "gb-sct" (Scotland) - that stopped the rendering of the table
 * at that spot, the rest of the page stayed empty.
 */
const spotRegionNames = (() => {
    try { return new Intl.DisplayNames(["de-CH"], { type: "region" }); }
    catch { return null; }
})();

function spotRegionName(spot) {
    const code = String(spot?.countryCode ?? "").toUpperCase();
    if (code && spotRegionNames && /^[A-Z]{2}$/.test(code)) {
        try { return spotRegionNames.of(code) || spot.country || ""; }
        catch { /* not a region code */ }
    }
    return spot?.country || "";
}

function getLiveSpotPageSize() {

    const fallback = (window.screen.height < 1100 ? 17 : 21) - (window.shackCwLines || 0);

    const body = document.querySelector(".live-table tbody");
    if (!body || !window.innerHeight) return fallback;

    // row height of the last render (32 px before the first one)
    const row = body.querySelector("tr");
    const measured = row ? row.getBoundingClientRect().height : 0;
    if (measured > 10 && measured < 80) liveSpotRowHeight = measured;
    const rowHeight = liveSpotRowHeight;

    const top = body.getBoundingClientRect().top + window.scrollY;
    const bar = document.querySelector("main > .cw-line:not([hidden])");
    let barHeight = bar ? bar.getBoundingClientRect().height + 6 : 0;
    /* tablet: the tab bar at the bottom */
    const tabbar = document.querySelector(".tablet-tabbar:not([hidden])");
    if (tabbar && document.body.classList.contains("tablet-tabs")) barHeight += tabbar.getBoundingClientRect().height + 6;

    // small screens (phone, tablet): the page scrolls anyway
    if (window.innerWidth < 900) return fallback;

    const rows = Math.floor((window.innerHeight - top - barHeight - 12) / rowHeight);

    return Math.max(8, Math.min(40, rows));

}

window.addEventListener("shack:cw-lines", () => {
    try { renderLiveSpots(); } catch (error) { console.error(error); }
});

/* window size changed: fit the rows again */
(() => {
    let timer = null;
    window.addEventListener("resize", () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            try { renderLiveSpots(); } catch (error) { console.error(error); }
        }, 200);
    });
})();
let liveSpotOffset = 0;

let liveSpotOrder = [];

let workedStatus = {

    calls: new Set(),

    callsOnBand: new Set(),

    countries: new Set(),

    countriesOnBand: new Set()

};

let liveSpotsUpdating =
    false;

async function loadWorkedStatus() {

    try {

        const response =
            await fetch(
                "/api/qso/worked"
            );


        if (!response.ok) {

            throw new Error(
                `HTTP ${response.status}`
            );

        }


        const data =
            await response.json();


        workedStatus.calls =
            new Set(
                data.calls || []
            );


        workedStatus.callsOnBand =
            new Set(
                data.callsOnBand || []
            );


        /*
            DXCC entities (cty.dat main prefix, e.g. "EA9" Ceuta & Melilla)
            when the server provides them - otherwise flags (ISO code).
        */
        workedStatus.useDxcc =
            Array.isArray(data.dxcc);

        workedStatus.countries =
            new Set(
                workedStatus.useDxcc
                    ? data.dxcc
                    : (data.countries || [])
            );


        workedStatus.countriesOnBand =
            new Set(
                workedStatus.useDxcc
                    ? (data.dxccOnBand || [])
                    : (data.countriesOnBand || [])
            );

    }

    catch (error) {

        console.error(
            "Worked status load failed:",
            error
        );

    }

}

/* key of the spot's country for the worked sets: DXCC entity or flag */
function spotCountryKey(spot) {

    return workedStatus.useDxcc
        ? String(spot?.dxccKey || "").trim().toUpperCase()
        : String(spot?.countryCode || "").trim().toLowerCase();

}


function getWorkedStatus(spot) {

    const call =
        String(spot.call || "")
            .trim()
            .toUpperCase();

    const band =
        String(spot.band || "")
            .trim()
            .toUpperCase();

    const country =
        spotCountryKey(spot);


    const stationOnBand =
        workedStatus.callsOnBand.has(
            `${call}|${band}`
        );


    const countryOnBand =
        workedStatus.countriesOnBand.has(
            `${country}|${band}`
        );


    const station =
        workedStatus.calls.has(
            call
        );


    const countryWorked =
        workedStatus.countries.has(
            country
        );


    if (stationOnBand) {

        return "station-band";

    }


    if (countryOnBand) {

        return "country-band";

    }


    if (station) {

        return "station";

    }


    if (countryWorked) {

        return "country";

    }


    return "new";

}


let selectedModes = [];
let selectedBand = "ALL";
let selectedCountry = "ALL";
let selectedSource = "ALL";
let selectedConfidence = 0;

let sortField = "age";


let sortDirection = "asc";





function sortSpots(spots) {

    const numericFields = new Set([
        "frequency",
        "distance",
        "azimuth",
        "age",
        "confidence",
        "score"
    ]);


    return spots.sort(
        (a, b) => {

            let valueA =
                sortField === "score"
                    ? calculateSpotScore(a)
                    : a[sortField];

            let valueB =
                sortField === "score"
                    ? calculateSpotScore(b)
                    : b[sortField];


            /*
                Numeric fields
            */

            if (
                numericFields.has(sortField)
            ) {

                valueA =
                    Number(
                        String(
                            valueA ?? ""
                        ).replace(
                            /[^0-9.-]/g,
                            ""
                        )
                    );

                valueB =
                    Number(
                        String(
                            valueB ?? ""
                        ).replace(
                            /[^0-9.-]/g,
                            ""
                        )
                    );


                if (
                    !Number.isFinite(valueA)
                ) {

                    valueA =
                        sortDirection === "asc"
                            ? Infinity
                            : -Infinity;

                }


                if (
                    !Number.isFinite(valueB)
                ) {

                    valueB =
                        sortDirection === "asc"
                            ? Infinity
                            : -Infinity;

                }

            }


            /*
                Text fields
            */

            else {

                valueA =
                    String(
                        valueA ?? ""
                    ).toLowerCase();

                valueB =
                    String(
                        valueB ?? ""
                    ).toLowerCase();

            }


            if (
                valueA < valueB
            ) {

                return sortDirection === "asc"
                    ? -1
                    : 1;

            }


            if (
                valueA > valueB
            ) {

                return sortDirection === "asc"
                    ? 1
                    : -1;

            }


            return 0;

        }
    );

}

function filterSpots(spots) {

    return spots.filter(
        spot =>

            (
                                selectedModes.length === 0 ||
                selectedModes.some(
                    selectedMode => {

                        const mode =
                            String(
                                spot.mode || ""
                            ).toUpperCase();

                        if (selectedMode === "SSB") {
                            return [
                                "SSB",
                                "USB",
                                "LSB",
                                "AM"
                            ].includes(mode);
                        }

                        if (selectedMode === "DIGITAL") {
                            return [
                                "FT8",
                                "FT4",
                                "RTTY",
                                "PSK31"
                            ].includes(mode);
                        }

                        return mode ===
                            selectedMode;
                    }
                )
            )

            &&

            (
                !selectedBand ||
                selectedBand === "ALL" ||
                spot.band === selectedBand
            )

            &&

            (
                !selectedCountry ||
                selectedCountry === "ALL" ||
                spot.countryCode === selectedCountry
            )

            &&

            (
                !selectedSource ||
                selectedSource === "ALL" ||
                spot.source.includes(selectedSource)
            )

            &&

            (
                selectedConfidence === 0 ||
                spot.confidence >= selectedConfidence
            )

            &&

            spotMatchesSearch(spot)

    );

}


/*
 * Search field: every word must appear in callsign, country, comment,
 * mode, band, frequency or source ("3x 40m", "ft8 japan", "14074").
 */
let spotSearchText = "";

function spotMatchesSearch(spot) {

    if (!spotSearchText) return true;

    const haystack = [
        spot.call, spot.country, spot.comment, spot.mode, spot.band,
        spot.frequency, spot.source, spot.spotter
    ].map(value => String(value ?? "")).join(" ").toLowerCase();

    return spotSearchText.split(/\s+/).every(word => haystack.includes(word));

}

/* delegated: the component (live-spots.html) may come after this script */
(() => {

    let timer = null;

    document.addEventListener("input", event => {
        if (event.target?.id !== "spotSearch") return;
        const input = event.target;
        clearTimeout(timer);
        timer = setTimeout(() => {
            spotSearchText = input.value.trim().toLowerCase();
            renderLiveSpots();
        }, 150);
    });

    // Esc empties the field
    document.addEventListener("keydown", event => {
        if (event.target?.id !== "spotSearch" || event.key !== "Escape" || !event.target.value) return;
        event.target.value = "";
        spotSearchText = "";
        renderLiveSpots();
    });

})();

function updateModeFilter(spots) {

    const button =
        document.getElementById(
            "modeFilterButton"
        );

    const menu =
        document.getElementById(
            "modeFilterMenu"
        );


    if (
        !button ||
        !menu
    ) {
        return;
    }
if (
    button.dataset.modeFilterReady !== "1"
) {

    button.dataset.modeFilterReady = "1";

    button.addEventListener(
        "click",
        event => {

            event.stopPropagation();

            menu.hidden =
                !menu.hidden;

        }
    );


    menu.addEventListener(
        "click",
        event => {

            event.stopPropagation();

        }
    );


    document.addEventListener(
        "click",
        () => {

            menu.hidden =
                true;

        }
    );

}

    const modes = [
        ...new Set(
            spots
                .map(
                    spot =>
                        String(
                            spot.mode || ""
                        ).toUpperCase()
                )
                .filter(
                    mode =>
                        mode &&
                        mode !== "UNKNOWN"
                )
        )
    ].sort();


    const groups = [
        {
            value: "SSB",
            label: "SSB"
        },
        {
            value: "CW",
            label: "CW"
        },
        {
            value: "DIGITAL",
            label: "DIGITAL"
        },
        {
            value: "FM",
            label: "FM"
        }
    ];


    const groupMembers = {
        SSB: [
            "SSB",
            "USB",
            "LSB",
            "AM"
        ],

        CW: [
            "CW"
        ],

        DIGITAL: [
            "FT8",
            "FT4",
            "RTTY",
            "PSK31"
        ],

        FM: [
            "FM"
        ]
    };


    menu.innerHTML = "";


    const createSection =
        title => {

            const section =
                document.createElement(
                    "div"
                );

            section.className =
                "mode-filter-section";

            section.textContent =
                title;

            menu.appendChild(
                section
            );
        };


    const createOption =
        (
            value,
            label,
            isGroup
        ) => {

            const wrapper =
                document.createElement(
                    "label"
                );

            wrapper.className =
                isGroup
                    ? "mode-filter-option mode-filter-group"
                    : "mode-filter-option";


            const checkbox =
                document.createElement(
                    "input"
                );

            checkbox.type =
                "checkbox";

            checkbox.value =
                value;

            checkbox.checked =
                selectedModes.includes(
                    value
                );


            checkbox.addEventListener(
                "change",
                () => {

                    if (
                        checkbox.checked
                    ) {

                        if (
                            !selectedModes.includes(
                                value
                            )
                        ) {

                            selectedModes.push(
                                value
                            );

                        }

                    }
                    else {

                        selectedModes =
                            selectedModes.filter(
                                mode =>
                                    mode !== value
                            );

                    }


                    updateModeFilter(
                        spots
                    );

                    renderLiveSpots();

                }
            );


            wrapper.appendChild(
                checkbox
            );

            wrapper.append(
                document.createTextNode(
                    label
                )
            );

            menu.appendChild(
                wrapper
            );
        };


    createSection(
        "GROUPS"
    );


    groups.forEach(
        group => {

            createOption(
                group.value,
                group.label,
                true
            );

        }
    );


    createSection(
        "MODES"
    );


    modes.forEach(
        mode => {

            const belongsToGroup =
                Object.values(
                    groupMembers
                )
                    .some(
                        members =>
                            members.includes(
                                mode
                            )
                    );


            if (
                belongsToGroup &&
                [
                    "SSB",
                    "CW",
                    "DIGITAL",
                    "FM"
                ].includes(mode)
            ) {
                return;
            }


            createOption(
                mode,
                mode,
                false
            );

        }
    );


    if (
        selectedModes.length === 0
    ) {

        button.textContent =
            "ALL MODES";

    }
    else {

        button.textContent =
            selectedModes.join(
                ", "
            );

    }

}


function updateBandFilter(spots) {

    const select =
        document.getElementById(
            "bandFilter"
        );


    if (!select) {
        return;
    }


    const current =
        select.value;


    const bandSet =
        new Set(
            spots
                .map(
                    s => s.band
                )
                .filter(
                    b => b
                )
        );

    // Keep the selected band selectable even if it has no spots
    // at the moment, otherwise the dropdown would jump to ALL BANDS
    // while the filter is still active.
    if (current) {
        bandSet.add(current);
    }

    // Sort by frequency (160m ... 6m), not alphabetically.
    const bandOrder = [
        "160m", "80m", "60m", "40m", "30m", "20m",
        "17m", "15m", "12m", "10m", "6m", "4m", "2m", "70cm"
    ];

    const bands =
        [...bandSet]
        .sort(
            (a, b) => {
                const ia = bandOrder.indexOf(a);
                const ib = bandOrder.indexOf(b);
                return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) ||
                    String(a).localeCompare(String(b));
            }
        );


    select.innerHTML =
        `
        <option value="">
            ALL BANDS
        </option>
        `;


    bands.forEach(
        band => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                band;

            option.textContent =
                band;

            select.appendChild(
                option
            );

        }
    );


    select.value =
        current;

}


function updateCountryFilter(spots) {

    const select =
        document.getElementById(
            "countryFilter"
        );


    if (!select) {
        return;
    }


    const current =
        select.value;


    const countries =
        [
            ...new Set(
                spots
                    .map(
                        s => s.countryCode
                    )
                    .filter(
                        c => c
                    )
            )
        ]
        .sort();


    select.innerHTML =
        `
        <option value="">
            ALL COUNTRIES
        </option>
        `;


    countries.forEach(
        country => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                country;

            option.textContent =
                country.toUpperCase();

            select.appendChild(
                option
            );

        }
    );


    select.value =
        current;

}


function updateSourceFilter(spots) {

    const select =
        document.getElementById(
            "sourceFilter"
        );


    if (!select) {
        return;
    }


    const current =
        select.value;


    const sources =
        [
            ...new Set(
                spots
                    .flatMap(
                        s =>
                            s.source
                                .split(", ")
                    )
                    .filter(
                        s => s
                    )
            )
        ]
        .sort();


    select.innerHTML =
        `
        <option value="">
            ALL SOURCES
        </option>
        `;


    sources.forEach(
        source => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                source;

            option.textContent =
                source;

            select.appendChild(
                option
            );

        }
    );


    select.value =
        current;

}






function updateSortIcons() {


    document
        .querySelectorAll(
            "th[data-sort]"
        )
        .forEach(
            th => {


                const icon =
                    th.querySelector(
                        ".sort-icon"
                    );


                if (!icon) {

                    return;

                }


                if (
                    th.dataset.sort === sortField
                ) {

                    icon.textContent =
                        sortDirection === "asc"
                        ?
                        "↑"
                        :
                        "↓";

                }
                else {

                    icon.textContent =
                        "↕";

                }


            }
        );
}

function mapSpotModeToRgo(
    mode,
    frequencyHz
) {

    const normalized =
        String(mode || "").toUpperCase();

    /*
        All CW signals are tuned as CW-L.
        This also covers CW-R.
    */

    if (
        normalized === "CW" ||
        normalized === "CW-R"
    ) {

        return "CW-L";

    }

    /*
        All other modes:
        below 10 MHz -> LSB
        10 MHz+      -> USB
    */

    if (
        frequencyHz < 10000000
    ) {

        return "LSB";

    }

    return "USB";

}

function setupSpotSorting() {

    if (
        window.liveSpotSortingInitialized
    ) {
        return;
    }

    window.liveSpotSortingInitialized = true;


    document.addEventListener(
        "click",
        event => {

            const th =
                event.target.closest(
                    "th[data-sort]"
                );


            if (!th) {
                return;
            }


            const field =
                th.dataset.sort;


            if (!field) {
                return;
            }


            if (
                sortField === field
            ) {

                sortDirection =
                    sortDirection === "asc"
                        ? "desc"
                        : "asc";

            }
            else {

                sortField =
                    field;

                sortDirection =
                    "asc";

            }


          



            renderLiveSpots();

        }
    );

}


function updateLiveSpotOrder(spots) {

    const currentKeys =
        new Set(
            spots.map(
                spot =>
                    `${spot.call}|${spot.frequency}|${spot.mode}`
            )
        );


    // Drop removed spots from the history

    liveSpotOrder =
        liveSpotOrder.filter(
            key =>
                currentKeys.has(key)
        );


    // Neue Spots feststellen

    const knownKeys =
        new Set(
            liveSpotOrder
        );


    const newKeys =
        spots
            .map(
                spot =>
                    `${spot.call}|${spot.frequency}|${spot.mode}`
            )
            .filter(
                key =>
                    !knownKeys.has(key)
            );


    // Neue Spots ganz nach vorne

    liveSpotOrder =
        [
            ...newKeys,
            ...liveSpotOrder
        ];

}


function escapeHtml(value) {

    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

}


/* DXpedition list arrived: show the DXP icons */
window.addEventListener("dxpeditionsLoaded", () => {
    try { renderLiveSpots(); } catch (error) { console.error(error); }
});


/*
    Mouse wheel over the live spots table or the slider moves the
    slider (one wheel notch = 3 spots). The page only scrolls when
    the list is at the top or bottom.
*/
let liveSpotWheelMax = 0;
let liveSpotWheelRest = 0;

function attachLiveSpotWheel(maxOffset) {

    liveSpotWheelMax = maxOffset;

    const area =
        document.querySelector(".live-spots-container");

    if (!area || area.dataset.wheel === "1") {
        return;
    }

    area.dataset.wheel = "1";

    area.addEventListener("wheel", event => {

        if (event.ctrlKey || liveSpotWheelMax <= 0) {
            return;
        }

        const pixels =
            event.deltaMode === 1 ? event.deltaY * 33 :
            event.deltaMode === 2 ? event.deltaY * 600 :
            event.deltaY;

        const down = pixels > 0;

        // at the end of the list: let the page scroll
        if ((down && liveSpotOffset >= liveSpotWheelMax) || (!down && liveSpotOffset <= 0)) {
            liveSpotWheelRest = 0;
            return;
        }

        event.preventDefault();

        liveSpotWheelRest += pixels;

        const rows = Math.trunc(liveSpotWheelRest / 33);

        if (rows === 0) {
            return;
        }

        liveSpotWheelRest -= rows * 33;

        liveSpotOffset =
            Math.max(0, Math.min(liveSpotWheelMax, liveSpotOffset + rows));

        renderLiveSpots();

    }, { passive: false });

}


function renderLiveSpots() {


    const table =
        document.getElementById(
            'spotTableBody'
        );


    if (!table) {

        return;

    }



    table.innerHTML = "";



    const filtered =
    filterSpots(
        [...currentSpots]
    );


    const sorted =
        sortSpots(
            filtered
    );


    const maxOffset =
        Math.max(
            0,
            sorted.length -
            getLiveSpotPageSize()
        );


    attachLiveSpotWheel(maxOffset);


    liveSpotOffset =
        Math.min(
            liveSpotOffset,
            maxOffset
        );


    updateLiveScroll(sorted.length, maxOffset);

    /* rows taller / lower than assumed (badges, font): fit again once */
    requestAnimationFrame(() => {
        const rows = table.querySelectorAll("tr");
        if (rows.length < 3) return;
        const height = table.getBoundingClientRect().height / rows.length;
        if (height > 10 && height < 80 && Math.abs(height - liveSpotRowHeight) > 2) {
            liveSpotRowHeight = height;
            renderLiveSpots();
        }
    });


    sorted
        .slice(
            liveSpotOffset,
            liveSpotOffset +
            getLiveSpotPageSize()
        )
        .forEach(
            spot => {

	    const worked =
		getWorkedStatus(spot);

            const row =
                document.createElement(
                    'tr'
                );



      
               
            row.innerHTML = `




<td
    class="call-cell"
    title="${
        spot.countryCode
            ? spotRegionName(spot)
            : ""
    }"
>

    ${
        worked === "station-band"
            ? `<span class="worked-indicator worked-station-band" title="Station worked on this band">●</span>`
            : worked === "country-band"
                ? `<span class="worked-indicator worked-country-band" title="Country worked on this band">●</span>`
                : worked === "station"
                    ? `<span class="worked-indicator worked-station" title="Station already worked">●</span>`
                    : worked === "country"
                        ? `<span class="worked-indicator worked-country" title="Country already worked">●</span>`
                        : `<span class="worked-indicator worked-new" title="Not worked yet">●</span>`

      }

      ${
          spot.countryCode
              ?
              `<img
                  src="/assets/flags/${spot.countryCode}.svg"
                  class="flag"
                  title="${
                      spotRegionName(spot)
                  }"
                  alt=""
              >`
              :
              ""
      }

    <span>
        ${
            spot.activity === "POTA"
                ? `<span style="color:#00c853; font-size:12px; margin-right:5px;">▲</span>`
                : spot.activity === "SOTA"
                    ? `<span style="color:white; font-size:12px; margin-right:5px;">▲</span>`
                    : ""
        }
        <span class="spot-call-link" title="Click for details">${spot.call}</span>${dxpeditionBadge(spot.call)}${heardNearBadge(spot)}
    </span>

</td>



                <td class="frequency">
                    ${spot.frequency}${splitBadge(spot)}
                </td>



                <td>
    ${
        spot.mode === "UNKNOWN"
            ? "-"
            : spot.mode
    }
</td>



                <td class="comment-cell">
                    ${
                        Array.isArray(spot.comments)
                        && spot.comments.length
                            ? escapeHtml(spot.comments[0])
                            : "-"
                    }
                </td>



                <td>
                    ${
                        spot.distance !== undefined
                        ?
                        `${spot.distance} km`
                        :
                        "-"
                    }
                </td>



                <td class="azimuth-cell" data-azimuth="${spot.azimuth ?? ""}">
                    ${
                        spot.azimuth !== undefined
                        ?
                        `${spot.azimuth}°`
                        :
                        "-"
                    }
                </td>



                <td class="source">
                    ${renderSpotSources(spot)}
                </td>

  



       



                <td>
                    ${spot.age}
                </td>



                <td class="score" title="Berechneter DX-Score">
                    ${Math.round(calculateSpotScore(spot))}
                </td>



                <td class="spot-actions">

    <button
        class="spot-btn details-btn"
	data-action="details"
	data-call="${spot.call}"
	title="View details">
        VIEW
    </button>

    <button
    class="spot-btn tune-btn"
    data-frequency="${spot.frequency}"
    data-mode="${spot.mode}"
    data-call="${spot.call}"
    data-split-tx="${spot.split?.txKhz ?? ""}"
    title="${spot.split ? `Tune radio - split ${escapeDetailsText(spot.split.label)}: TX ${(spot.split.txKhz / 1000).toFixed(3)} MHz` : "Tune radio"}">
    TUNE
</button>

<button
    class="spot-btn qso-btn"
    title="Log QSO">
    LOG
</button>



</td>


            `;



            table.appendChild(
                row
            );

            /*
                CLICK ON THE CALLSIGN (text only) OPENS THE VIEW POPUP.
                Flag and worked dot keep their own tooltip, no click.
            */
            const callLink = row.querySelector(".spot-call-link");
            const viewButton = row.querySelector(".details-btn");

            if (callLink && viewButton) {

                callLink.style.cursor = "pointer";

                callLink.addEventListener("click", event => {
                    event.stopPropagation();
                    viewButton.click();
                });

            }

            /* CLICK CELLS TO TUNE RADIO */
            const tuneCellsButton =
                row.querySelector(".tune-btn");

            if (tuneCellsButton) {
                // Columns: CALL=0, FREQ=1 ... SCORE=8, ACTIONS=9.
                for (let i = 1; i <= 8; i++) {
                    const cell = row.cells[i];
                    if (!cell) continue;

                    cell.style.cursor = "pointer";
                    cell.title = "Click to tune radio";

                    cell.addEventListener("click", event => {
                        // Do not interfere with buttons or other controls.
                        if (event.target.closest("button, a, input, select")) {
                            return;
                        }

                        /* Azimuth: turn the antenna when a rotator is configured */
                        if (
                            cell.classList.contains("azimuth-cell") &&
                            cell.dataset.azimuth !== "" &&
                            window.shackRotator?.isEnabled()
                        ) {
                            window.shackRotator.turn(Number(cell.dataset.azimuth));
                            return;
                        }

                        tuneCellsButton.click();
                    });

                    if (cell.classList.contains("azimuth-cell")) {
                        cell.addEventListener("mouseenter", () => {
                            cell.title = window.shackRotator?.isEnabled() && cell.dataset.azimuth !== ""
                                ? `Click to turn the antenna to ${cell.dataset.azimuth}°`
                                : "Click to tune radio";
                        });
                    }
                }
            }



/*
    View details button
*/

const detailsButton =
    row.querySelector(
        ".details-btn"
    );

if (detailsButton) {

    detailsButton.addEventListener(
        "click",
        async () => {

            console.log(
                "VIEW DETAILS:",
                spot
            );

            let detailsSpot = {
                ...spot
            };

            try {

                const response =
                    await fetch(
                        `/api/qso/qrz/${encodeURIComponent(spot.call)}`
                    );

                if (response.ok) {

                    const data =
                        await response.json();

                    if (
                        data.success &&
                        data.qrz
                    ) {

                        detailsSpot.image =
                            data.qrz.image || "";

                        detailsSpot.qrzName =
                            data.qrz.name || "";

                    }

                }

            }
            catch (error) {

                console.error(
                    "QRZ image lookup failed:",
                    error
                );

            }

            showSpotDetails(
                detailsSpot
            );

        }
    );

}



            /*
                QSO button

                The complete live-spot object is frozen at the
                exact moment of the click. The UTC timestamp is
                generated here and therefore represents the
                actual moment the operator selected the spot.
            */

            const qsoButton =
                row.querySelector(
                    ".qso-btn"
                );


            if (qsoButton) {

                qsoButton.addEventListener(
                    "click",
                    async () => {

                        console.log(
                            "OPEN QSO:",
                            spot
                        );


                        const qsoSpot = {

                            ...spot,

                            qsoTimeUtc:
                                new Date().toISOString()

                        };


                        /*
                            Load the station data so the QSO
                            dialog receives the current station
                            callsign and locator (e.g. HB9xxxO / JN3xxx).
                        */

                        let station = null;


                        try {

                            const response =
                                await fetch(
                                    "/api/station"
                                );


                            if (!response.ok) {

                                throw new Error(
                                    `Station API failed: HTTP ${response.status}`
                                );

                            }


                            station =
                                await response.json();


                        }
                        catch (error) {

                            console.error(
                                "Station data loading failed:",
                                error
                            );

                            return;

                        }


                        if (
                            typeof openQsoDialog !==
                            "function"
                        ) {

                            console.error(
                                "openQsoDialog() is not available."
                            );

                            return;

                        }


                        openQsoDialog(
                            qsoSpot,
                            station
                        );

                    }
                );

            }


      	/*
    Tune button
*/

const tuneButton =
    row.querySelector(
        ".tune-btn"
    );


if (tuneButton) {

    tuneButton.addEventListener(
        "click",
        handleSpotTuneClick
    );

            }
        }
    );


    updateSortIcons();

}

        
               


function calculateSpotScore(spot) {

    let score = 0;
    const worked = getWorkedStatus(spot);

    if (worked === "new") {
        score += 100;
    } else if (worked === "country") {
        score += 0;
    } else if (worked === "station") {
        score -= 20;
    } else if (worked === "country-band") {
        score += 60;
    } else if (worked === "station-band") {
        score -= 80;
    }

    if (
        spotCountryKey(spot) &&
        workedStatus.countries.has(
            spotCountryKey(spot)
        ) &&
        !workedStatus.countriesOnBand.has(
            `${spotCountryKey(spot)}|${String(spot.band || "").toUpperCase()}`
        )
    ) {
        score += 60;
    }

    if (
        workedStatus.calls.has(
            String(spot.call).trim().toUpperCase()
        ) &&
        !workedStatus.callsOnBand.has(
            `${String(spot.call).trim().toUpperCase()}|${String(spot.band || "").toUpperCase()}`
        )
    ) {
        score += 30;
    }

    if (worked === "new") {
        score += 15;
    }

    if (
        Array.isArray(spot.sources) &&
        spot.sources.length >= 2
    ) {
        score += 20;
    }

    /* heard by a spotter near the own QTH */
    if (spot.heard?.nearby) {
        score += 15;
    }

    const confidence = Number(spot.confidence);

    if (Number.isFinite(confidence)) {
        score += Math.max(0, Math.min(100, confidence)) * 0.15;
    }

    const age = parseInt(
        String(spot.age || "").replace(/[^0-9]/g, ""),
        10
    );

    if (Number.isFinite(age)) {
        if (age < 60) {
            score += 15;
        } else if (age < 180) {
            score += 10;
        } else if (age < 300) {
            score += 5;
        }
    }

    const distance = Number(spot.distance);

    if (Number.isFinite(distance)) {
        if (distance > 8000) {
            score += 15;
        } else if (distance > 5000) {
            score += 11;
        } else if (distance > 2000) {
            score += 7;
        } else {
            score += 3;
        }
    }

    return score;
}

/*
 * BEST OPPORTUNITY: the best spot you can work right now
 *   - only bands of the active transceiver (when it knows them, QMX)
 *   - only your modes and fresh spots (Settings > Best Opportunity)
 *   - never a station already worked on that band
 * Shows why (NEW DXCC, new band, NEAR, sources, age); a click tunes
 * the transceiver like TUNE, the callsign opens the QSO window.
 */
const OPPORTUNITY_MODE_GROUPS = {
    CW: ["CW", "CW-R", "CW-L", "CW-U"],
    SSB: ["SSB", "USB", "LSB", "AM"],
    DIGITAL: ["FT8", "FT4", "RTTY", "PSK31", "PSK", "JT65", "JS8", "DIGITAL", "DATA", "MFSK", "OLIVIA"],
    FM: ["FM"]
};

let opportunitySettings = { modes: ["CW", "SSB", "DIGITAL", "FM"], maxAgeMinutes: 10 };
let opportunityBands = null;

async function refreshOpportunityContext() {
    try {
        const settings = await (await fetch("/api/settings", { cache: "no-store" })).json();
        if (settings?.opportunity) opportunitySettings = settings.opportunity;
    }
    catch { /* keep */ }
    try {
        const radio = await (await fetch("/api/radio", { cache: "no-store" })).json();
        opportunityBands = Array.isArray(radio?.bands) && radio.bands.length
            ? new Set(radio.bands.map(b => String(b).toLowerCase()))
            : null;
    }
    catch { /* keep */ }
}

refreshOpportunityContext();
setInterval(refreshOpportunityContext, 30000);

function spotAgeSeconds(spot) {
    const lastSeen = Number(spot.lastSeen);
    if (lastSeen > 0) return (Date.now() - lastSeen) / 1000;
    const text = String(spot.age || "").trim().toLowerCase();
    const value = parseFloat(text);
    if (!Number.isFinite(value)) return Infinity;
    if (text.endsWith("h")) return value * 3600;
    if (text.endsWith("m")) return value * 60;
    return value;
}

function opportunityModeOk(spot) {
    const mode = String(spot.mode || "").toUpperCase();
    if (!mode || mode === "UNKNOWN") return true;    // unknown: not excluded
    return (opportunitySettings.modes || []).some(group => (OPPORTUNITY_MODE_GROUPS[group] || []).includes(mode));
}

function opportunityReasons(spot) {
    const reasons = [];
    const worked = getWorkedStatus(spot);
    if (worked === "new") reasons.push("NEW DXCC");
    else if (worked === "country" || worked === "station") reasons.push(`NEW BAND ${String(spot.band || "").toUpperCase()}`);
    if (spot.heard?.nearby) reasons.push("NEAR");
    const sources = Array.isArray(spot.sources) ? spot.sources.length : 0;
    if (sources >= 2) reasons.push(`${sources} SOURCES`);
    const age = spotAgeSeconds(spot);
    if (Number.isFinite(age)) reasons.push(age < 60 ? `${Math.round(age)} S` : `${Math.round(age / 60)} MIN`);
    return reasons;
}

function updateDxOpportunity() {

    const element = document.getElementById("dx-opportunity-value");
    if (!element) return;

    const maxAge = (opportunitySettings.maxAgeMinutes || 10) * 60;

    const candidates = [...currentSpots]
        .filter(spot => spot.call && spot.frequency)
        .filter(spot => getWorkedStatus(spot) !== "station-band")
        .filter(spot => !opportunityBands || opportunityBands.has(String(spot.band || "").toLowerCase()))
        .filter(opportunityModeOk)
        .filter(spot => spotAgeSeconds(spot) <= maxAge)
        .map(spot => ({ spot, score: calculateSpotScore(spot) }))
        .sort((a, b) => b.score - a.score);

    const tile = element.closest(".command-item");
    const best = candidates[0];

    if (!best) {
        element.innerHTML = `<span class="dx-opportunity-none">Nothing new to work right now</span>`;
        if (tile) {
            tile.onclick = null;
            tile.style.cursor = "";
            tile.title = "";
        }
        return;
    }

    const dx = best.spot;
    const mhz = (Number(dx.frequency) / 1000).toFixed(3);
    const mode = dx.mode && dx.mode !== "UNKNOWN" ? ` ${dx.mode}` : "";
    const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

    element.innerHTML = `
        ${dx.countryCode ? `<img class="dx-flag" src="/assets/flags/${esc(dx.countryCode)}.svg" alt="" title="${esc(dx.country || "")}">` : ""}
        <span class="dx-opportunity-call" title="Open the QSO window">${esc(dx.call)}</span> ${mhz} MHz${esc(mode)}
        <span class="dx-opportunity-why">${opportunityReasons(dx).map(esc).join(" · ")}</span>`;

    element.querySelector(".dx-opportunity-call")?.addEventListener("click", event => {
        event.stopPropagation();
        if (typeof window.openQsoDialog === "function") window.openQsoDialog(dx, {});
    });

    if (tile) {
        tile.style.cursor = "pointer";
        tile.title = `Click to tune ${dx.call} on ${mhz} MHz`;
        tile.onclick = event => {
            if (event.target.closest(".dx-opportunity-call")) return;
            // same as the TUNE button of the spot
            const fake = document.createElement("button");
            fake.dataset.frequency = dx.frequency;
            fake.dataset.mode = dx.mode || "";
            fake.dataset.call = dx.call;
            fake.dataset.splitTx = dx.split?.txKhz ?? "";
            handleSpotTuneClick({ currentTarget: fake, target: fake, preventDefault() {}, stopPropagation() {} });
            tile.classList.add("tuned");
            setTimeout(() => tile.classList.remove("tuned"), 600);
        };
    }

}

function updateOpportunities() {

    const items = [];

    const newDxcc =
        currentSpots.some(
            spot =>
                spotCountryKey(spot) &&
                !workedStatus.countries.has(
                    spotCountryKey(spot)
                )
        );

    const newBand =
        currentSpots.some(
            spot =>
                spotCountryKey(spot) &&
                workedStatus.countries.has(
                    spotCountryKey(spot)
                ) &&
                !workedStatus.countriesOnBand.has(
                    `${spotCountryKey(spot)}|${String(spot.band || "").toUpperCase()}`
                )
        );

    const activity =
        currentSpots.some(
            spot =>
                spot.activity === "POTA" ||
                spot.activity === "SOTA"
        );

    const multiCluster =
        currentSpots.some(
            spot =>
                Array.isArray(spot.sources) &&
                spot.sources.length >= 2
        );

    if (newDxcc) {
        items.push("NEW DXCC");
    }

    if (newBand) {
        items.push("NEW BAND");
    }

    if (activity) {
        items.push("POTA/SOTA");
    }

    if (multiCluster) {
        items.push("MULTI-CLUSTER");
    }

    const element =
        document.getElementById(
            "opportunities-value"
        );

    const title =
        document.getElementById(
            "opportunities-title"
        );

    if (!element || !title) {
        return;
    }

    if (!items.length) {

        title.textContent =
            "NO OPPORTUNITIES";

        element.textContent =
            "Nothing requiring attention";

        return;
    }

    title.textContent =
        `${items.length} OPPORTUNIT${items.length === 1 ? "Y" : "IES"}`;

    element.textContent =
        items.join(" · ");
}


async function updateLiveSpots() {

    if (
        liveSpotsUpdating
    ) {

        return;

    }


    liveSpotsUpdating =
        true;


    try {

        await loadWorkedStatus();


        const response =
            await fetch(
                '/api/spots'
            );


        if (!response.ok) {

            throw new Error(
                `HTTP ${response.status}`
            );

        }


        currentSpots =
            await response.json();

if (
    typeof window.checkManualQsoWatch ===
    "function"
) {

    window.checkManualQsoWatch(
        currentSpots
    );

}

        /*
            Update filters
        */

        updateBandFilter(
            currentSpots
        );


        updateModeFilter(
            currentSpots
        );


        updateCountryFilter(
            currentSpots
        );


        updateSourceFilter(
            currentSpots
        );


        /*
            Update dashboard elements
        */

        updateDxOpportunity();


        updateOpportunities();


        updatePriorityDX();


                /*
            Render live spots table
        */

        renderLiveSpots();

    }
    catch (error) {

        console.error(
            "Live spots update failed:",
            error
        );

    }
    finally {

        liveSpotsUpdating =
            false;

    }

}

function setupSpotFilters() {


const resetView =
    document.getElementById(
        "resetView"
    );

if (resetView) {

    resetView.addEventListener(
        "click",
        () => {

            selectedModes = [];
            selectedBand = "ALL";
            selectedCountry = "ALL";
            selectedSource = "ALL";
            selectedConfidence = 0;

            spotSearchText = "";
            const search = document.getElementById("spotSearch");
            if (search) search.value = "";


            /*
             * Mode filter is a button + checkbox menu (not a select):
             * rebuild it right away so the label shows ALL MODES and
             * no checkbox stays ticked, and close the menu.
             */
            updateModeFilter(
                currentSpots
            );

            const modeMenu =
                document.getElementById(
                    "modeFilterMenu"
                );

            if (modeMenu) {
                modeMenu.hidden = true;
            }


            document.getElementById(
                "bandFilter"
            ).value = "";


            document.getElementById(
                "countryFilter"
            ).value = "";


            document.getElementById(
                "sourceFilter"
            ).value = "";


            document.getElementById(
                "confidenceFilter"
            ).value = "";


            // Show the unfiltered list immediately, then refresh.
            renderLiveSpots();

            updateLiveSpots();

        }
    );

}



const confidence =
    document.getElementById(
        "confidenceFilter"
    );


if (confidence) {

    confidence.addEventListener(
        "change",
        () => {

            selectedConfidence =
                Number(
                    confidence.value
                ) || 0;


            renderLiveSpots();

        }
    );

}


const source =
    document.getElementById(
        "sourceFilter"
    );


if (source) {

    source.addEventListener(
        "change",
        () => {

            selectedSource =
                source.value ||
                "ALL";

            renderLiveSpots();

        }
    );

}

const country =
    document.getElementById(
        "countryFilter"
    );


if (country) {

    country.addEventListener(
        "change",
        () => {

            selectedCountry =
                country.value ||
                "ALL";

            renderLiveSpots();

        }
    );

}

/*
 * Band filter (was missing: the dropdown changed, but selectedBand
 * always stayed "ALL").
 */
const band =
    document.getElementById(
        "bandFilter"
    );


if (band) {

    band.addEventListener(
        "change",
        () => {

            selectedBand =
                band.value ||
                "ALL";

            renderLiveSpots();

        }
    );

}


}
function setupWorkedHelp() {

    const button =
        document.getElementById(
            "worked-help-btn"
        );

    if (!button) {
        return;
    }

    if (button.dataset.helpReady === "1") {
        return;
    }

    button.dataset.helpReady = "1";

    button.addEventListener(
        "click",
        (event) => {

            event.stopPropagation();

            const existing =
                document.getElementById(
                    "worked-help-popup"
                );

            if (existing) {
                existing.remove();
                return;
            }

            const popup =
                document.createElement(
                    "div"
                );

            popup.id =
                "worked-help-popup";

            popup.innerHTML = `
                <div class="worked-help-row">
                    <span class="worked-help-dot worked-help-green">●</span>
                    <span>Station + Band</span>
                </div>

                <div class="worked-help-row">
                    <span class="worked-help-dot worked-help-yellow">●</span>
                    <span>Station already worked</span>
                </div>

                <div class="worked-help-row">
                    <span class="worked-help-dot worked-help-orange">●</span>
                    <span>Country + Band</span>
                </div>

                <div class="worked-help-row">
                    <span class="worked-help-dot worked-help-purple">●</span>
                    <span>Country already worked</span>
                </div>

                <div class="worked-help-row">
                    <span class="worked-help-dot worked-help-new">●</span>
                    <span>New</span>
                </div>
            `;

            document.body.appendChild(
                popup
            );

            const rect =
                button.getBoundingClientRect();

            popup.style.left =
                `${rect.left}px`;

            popup.style.top =
                `${rect.bottom + 6}px`;

        }
    );

    document.addEventListener(
        "click",
        (event) => {

            const popup =
                document.getElementById(
                    "worked-help-popup"
                );

            if (
                popup &&
                event.target !== button &&
                !popup.contains(event.target)
            ) {
                popup.remove();
            }

        }
    );
}

function startLiveSpotsUpdater() {


    setupSpotSorting();
  
    setupSpotFilters();

    setupWorkedHelp();


    updateLiveSpots();



    if (
        liveSpotsTimer !== null
    ) {


        clearInterval(
            liveSpotsTimer
        );


    }


/* actually  manual 
    liveSpotsTimer =
        setInterval(

            updateLiveSpots,

            15000

        );

*/
}





function setupGetNewSpots() {

    const getNewSpots =
        document.getElementById(
            "getNewSpots"
        );

    if (
        getNewSpots &&
        !getNewSpots.dataset.handlerAttached
    ) {

        getNewSpots.addEventListener(
            "click",
            () => {

                updateLiveSpots();

            }
        );

        getNewSpots.dataset.handlerAttached =
            "true";

    }

}


window.addEventListener(

    "componentsLoaded",

    setupGetNewSpots

);


setTimeout(

    setupGetNewSpots,

    500

);

window.addEventListener(

    "componentsLoaded",

    startLiveSpotsUpdater

);
// fallback:

// fallback
setTimeout(
    () => {
        startLiveSpotsUpdater();
    },
    500
);




/*
    DXpedition (NG3K ADXO, js/dxpeditions-data.js): small icon after
    the callsign when the station is an announced DXpedition QRV now.
*/
/*
    Split ("UP 2", "QSX 14025" in the spot comment, server: spot.split)
*/
function splitBadge(spot) {

    const split = spot?.split;

    if (!split) return "";

    const tx = (Number(split.txKhz) / 1000).toFixed(3);

    return `<span class="split-badge" title="Split: ${escapeDetailsText(split.label)} - TX ${tx} MHz (TUNE sets split)">${escapeDetailsText(split.label)}</span>`;

}


let autoSplitSetting = { value: true, loadedAt: 0 };

async function isAutoSplitEnabled() {

    if (Date.now() - autoSplitSetting.loadedAt < 60_000) return autoSplitSetting.value;

    try {
        const response = await fetch("/api/settings", { cache: "no-store" });
        if (response.ok) {
            const settings = await response.json();
            autoSplitSetting = { value: settings.autoSplit !== false, loadedAt: Date.now() };
        }
    }
    catch {
        // keep the last value
    }

    return autoSplitSetting.value;

}

window.addEventListener("settingsSaved", () => { autoSplitSetting.loadedAt = 0; });


function showSplitToast(text, kind) {

    let toast = document.getElementById("split-toast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "split-toast";
        document.body.appendChild(toast);
    }

    toast.className = `split-toast ${kind || ""}`;
    toast.textContent = text;
    toast.hidden = false;

    clearTimeout(showSplitToast.timer);
    showSplitToast.timer = setTimeout(() => { toast.hidden = true; }, 5000);

}


/*
    "Heard near you": a spotter / RBN skimmer near the own QTH reported
    the station on this band in the last 15 minutes (server: heard).
*/
function heardNearBadge(spot) {

    const heard = spot?.heard;

    if (!heard?.nearby) return "";

    const text =
        `Heard near you: ${heard.nearbyCount} spotter${heard.nearbyCount === 1 ? "" : "s"} ` +
        `within ${heard.radiusKm} km` +
        (heard.bestSnr !== null && heard.bestSnr !== undefined ? `, best SNR ${heard.bestSnr} dB` : "") +
        ` (${heard.spotterCount} spotter${heard.spotterCount === 1 ? "" : "s"} in total)`;

    return `<span class="heard-near-badge" title="${escapeDetailsText(text)}">NEAR</span>`;

}


function dxpeditionBadge(call) {

    const entry = window.shackDxpeditions?.match(call);

    if (!entry) return "";

    const text =
        `DXpedition: ${entry.entity} - ${entry.dates}` +
        (entry.qsl ? ` - QSL: ${entry.qsl}` : "");

    return `<a class="dxp-spot-badge" href="/dxpeditions" title="${escapeDetailsText(text)}">DXP</a>`;

}


function escapeDetailsText(value) {

    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

}


async function showSpotDetails(spot) {

    const activity =
        spot.activity === "POTA"
            ? `<span style="color:#00c853;">▲ POTA</span>`
            : spot.activity === "SOTA"
                ? `<span style="color:white;">▲ SOTA</span>`
                : "";

const flag =
    spot.countryCode
        ? `<img
                class="dx-flag"
                src="/assets/flags/${spot.countryCode}.svg"
		title="${spot.country || ""}"
alt="${spot.country || ""}"
                style="width:20px; height:14px; vertical-align:middle;"
           >`
        : "";
    const distance =
        spot.distance !== undefined
            ? `${spot.distance.toLocaleString("de-CH")} km`
            : "—";

    const azimuth =
        spot.azimuth !== undefined
            ? `${spot.azimuth}°`
            : "—";

    const frequency =
        Number(spot.frequency)
            .toLocaleString("de-CH");

    const overlay =
        document.createElement("div");

    overlay.id =
        "spot-details-overlay";

    overlay.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,0.65);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10000;
    `;

    overlay.innerHTML = `

        <div
            id="spot-details-dialog"
            style="
                position: relative;
                width: 90vw;
                max-width: 1100px;
                background: #0b151e;
                border-radius: 10px;
                padding: 18px;
                box-shadow: 0 10px 40px rgba(0,0,0,.6);
            "
        >

            <button
                id="spot-details-close"
                type="button"
                style="
                    position:absolute;
                    right:12px;
                    top:8px;
                    background:none;
                    border:none;
                    color:white;
                    font-size:20px;
                    cursor:pointer;
                "
            >✕</button>


            <div
                style="
                    display:flex;
                    align-items:center;
                    gap:22px;
                    padding-right:35px;
                    font-size:16px;
                    white-space:nowrap;
                "
            >

                <span>
                    ${flag}${spot.call}
                </span>

                ${
                    spot.qrzName
                        ? `<span class="spot-details-name" title="Name from QRZ.com" style="color:#9fb3c2; max-width:260px; overflow:hidden; text-overflow:ellipsis;">${escapeDetailsText(spot.qrzName)}</span>`
                        : ""
                }

                <span>
                    ${frequency} kHz
                </span>

                <span>
                    ${spot.mode}
                </span>

                <span>
                    ${distance}
                </span>

                <span>
                    ${azimuth}
                </span>

                ${
                    spot.split
                        ? `<span class="split-badge" style="font-size:12px;line-height:20px;padding:0 8px" title="TUNE sets split automatically (Settings)">SPLIT ${escapeDetailsText(spot.split.label)} · TX ${(Number(spot.split.txKhz) / 1000).toFixed(3)} MHz</span>`
                        : ""
                }

                ${
                    spot.azimuth !== undefined && window.shackRotator?.isEnabled()
                        ? `<span>
                               <button type="button" class="rot-popup-btn" data-rotator-az="${spot.azimuth}" title="Turn the antenna (short path)">TURN ${spot.azimuth}°</button>
                               <button type="button" class="rot-popup-btn" data-rotator-az="${(Number(spot.azimuth) + 180) % 360}" title="Turn the antenna (long path)">LP ${(Number(spot.azimuth) + 180) % 360}°</button>
                           </span>`
                        : ""
                }

                ${activity}

            </div>


            <div
                style="
                    display:flex;
                    gap:18px;
                    margin-top:18px;
                    align-items:stretch;
                "
            >

                <div
                    id="spot-details-map"
                    style="
                        flex:1;
                        min-width:0;
                        height:550px;
                        border-radius:6px;
                        overflow:hidden;
                    "
                ></div>

                ${
                    spot.image
                        ? `
                            <div
                                style="
                                    width:300px;
                                    height:550px;
                                    border-radius:6px;
                                    overflow:hidden;
                                    background:#111c25;
                                    display:flex;
                                    align-items:center;
                                    justify-content:center;
                                "
                            >
                                <img
                                    src="${spot.image}"
                                    alt="${spot.call || ""}"
                                    style="
                                        max-width:100%;
                                        max-height:100%;
                                        object-fit:contain;
                                    "
                                >
                            </div>
                        `
                        : ""
                }

            </div>

        </div>
    `;

    document.body.appendChild(
        overlay
    );


const mapElement =
    document.getElementById(
        "spot-details-map"
    );

if (!mapElement) {
    return;
}

const dxPosition =
    maidenheadToLatLon(
        spot.locator
    );

if (!dxPosition) {

    mapElement.innerHTML =
        "No valid DX locator";

    return;
}


const map =
    L.map(
        mapElement
    );


L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        maxZoom: 18,
        attribution:
            "&copy; OpenStreetMap contributors"
    }
).addTo(map);


const dxMarker =
    L.marker([
        dxPosition.lat,
        dxPosition.lon
    ])
    .addTo(map);

dxMarker.bindPopup(
    `<b>${spot.call}</b><br>${spot.locator}`
);


const points = [
    [
        dxPosition.lat,
        dxPosition.lon
    ]
];


try {

    const response =
        await fetch(
            "/api/station"
        );

    if (response.ok) {

        const station =
            await response.json();

        const qthPosition =
            maidenheadToLatLon(
                station.locator
            );

        if (qthPosition) {

            const qthMarker =
                L.marker([
                    qthPosition.lat,
                    qthPosition.lon
                ])
                .addTo(map);

            qthMarker.bindPopup(
                `<b>${station.callsign}</b><br>${station.locator}`
            );


            points.push([
                qthPosition.lat,
                qthPosition.lon
            ]);


            L.polyline(
                [
                    [
                        qthPosition.lat,
                        qthPosition.lon
                    ],
                    [
                        dxPosition.lat,
                        dxPosition.lon
                    ]
                ],
                {
                    weight: 2
                }
            ).addTo(map);

        }

    }

}
catch (error) {

    console.error(
        "Station data failed:",
        error
    );

}


map.fitBounds(
    points,
    {
        padding: [
            40,
            40
        ]
    }
);

    const closeButton =
        document.getElementById(
            "spot-details-close"
        );

    closeButton?.addEventListener(
        "click",
        () => overlay.remove()
    );


    overlay.addEventListener(
        "click",
        event => {

            if (
                event.target === overlay
            ) {
                overlay.remove();
            }

        }
    );

}
/* added 6.9. */
window.showSpotDetails =
    showSpotDetails;

window.maidenheadToLatLon =
    maidenheadToLatLon;

function maidenheadToLatLon(locator) {

    if (!locator || locator.length < 4) {
        return null;
    }

    locator =
        locator
            .trim()
            .toUpperCase();

    const lon =
        (locator.charCodeAt(0) - 65) * 20 - 180;

    const lat =
        (locator.charCodeAt(1) - 65) * 10 - 90;

    let longitude =
        lon +
        Number(locator[2]) * 2;

    let latitude =
        lat +
        Number(locator[3]) * 1;

    if (locator.length >= 6) {

        longitude +=
            (locator.charCodeAt(4) - 65) *
            (5 / 60);

        latitude +=
            (locator.charCodeAt(5) - 65) *
            (2.5 / 60);

    }

    return {
        lat: latitude,
        lon: longitude
    };
}


/* =========================================================
   FLAG COUNTRY TOOLTIP
   ========================================================= */

(() => {

    let tooltip = null;

    const countryNames =
        new Intl.DisplayNames(
            ["de-CH"],
            {
                type: "region"
            }
        );


    function getCountryCode(flag) {

        const match =
            flag?.src?.match(
                /\/flags\/([a-z]{2})\.svg/i
            );

        return match
            ? match[1].toUpperCase()
            : "";
    }


    function showTooltip(flag) {

        const code =
            getCountryCode(flag);

        if (!code) {
            return;
        }


        let country = "";
        try { country = countryNames.of(code); } catch { /* e.g. gb-sct */ }

        if (!country) {
            return;
        }


        if (!tooltip) {

            tooltip =
                document.createElement("div");

            tooltip.className =
                "flag-country-tooltip";

            document.body.appendChild(
                tooltip
            );
        }


        tooltip.textContent =
            country;

        tooltip.style.display =
            "block";


        const rect =
            flag.getBoundingClientRect();

        tooltip.style.left =
            `${rect.left + rect.width / 2}px`;

        tooltip.style.top =
            `${rect.top - 8}px`;

    }


    function hideTooltip() {

        if (tooltip) {

            tooltip.style.display =
                "none";

        }

    }


    document.addEventListener(
        "mouseover",
        event => {

            const flag =
                event.target.closest(
                    ".flag"
                );

            if (flag) {

                showTooltip(flag);

            }

        }
    );


    document.addEventListener(
        "mouseout",
        event => {

            if (
                event.target.closest(".flag")
            ) {

                hideTooltip();

            }

        }
    );

})();


/*
 * SOURCE column: one line - the first source (RBN / PSK Reporter
 * preferred, otherwise the cluster that reported the spot first) and
 * "+n" for the others. Mouse over (or tap) shows all sources.
 */
function spotSourceList(spot) {
    if (Array.isArray(spot.sources) && spot.sources.length) return spot.sources.map(String);
    return String(spot.source || "").split(",").map(s => s.trim()).filter(Boolean);
}

function renderSpotSources(spot) {

    const sources = spotSourceList(spot);
    if (!sources.length) return "";

    const preferred = sources.find(s => /^(RBN|PSK)/i.test(s)) ?? sources[0];
    const others = sources.length - 1;
    const esc = value => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

    return `<span class="spot-sources" data-sources="${esc(sources.join("\n"))}">` +
        `<span class="spot-source-first">${esc(preferred)}</span>` +
        (others > 0 ? `<span class="spot-source-more">+${others}</span>` : "") +
        `</span>`;

}

(() => {

    let tip = null;

    const hide = () => { if (tip) tip.hidden = true; };

    const show = target => {

        const list = (target.dataset.sources || "").split("\n").filter(Boolean);
        if (list.length < 2) return hide();

        if (!tip) {
            tip = document.createElement("div");
            tip.className = "spot-sources-tip";
            document.body.appendChild(tip);
        }

        tip.innerHTML = `<div class="spot-sources-tip-head">${list.length} sources</div>` +
            list.map((s, i) => `<div>${i === 0 ? "<b>1.</b> " : `${i + 1}. `}${s.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])}</div>`).join("");
        tip.hidden = false;

        const r = target.getBoundingClientRect();
        const w = tip.offsetWidth;
        const h = tip.offsetHeight;
        const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
        const top = r.bottom + 6 + h > window.innerHeight ? r.top - h - 6 : r.bottom + 6;
        tip.style.left = `${left}px`;
        tip.style.top = `${top}px`;

    };

    document.addEventListener("mouseover", event => {
        const target = event.target.closest?.(".spot-sources");
        if (target) show(target);
        else hide();
    });

    // touch: tap shows, the next tap elsewhere hides
    document.addEventListener("click", event => {
        const target = event.target.closest?.(".spot-sources");
        if (target) show(target);
        else hide();
    });

    window.addEventListener("scroll", hide, true);

})();


/*
 * TUNE of a spot (button in the row, cells of the row, Best Opportunity):
 * reads data-frequency / data-mode / data-call / data-split-tx of the
 * clicked element.
 */
async function handleSpotTuneClick(event) {

            const button =
                event.currentTarget;


            const spotFrequency =
                button.dataset.frequency;


            const spotMode =
                button.dataset.mode;


            const spotCall =
                button.dataset.call;

            /* "UP 2" / "QSX ..." in the spot: TX frequency (kHz) */
            const splitTxKHz =
                Number(button.dataset.splitTx) || null;


            console.log(
                "TUNE CLICK:",
                {
                    call:
                        spotCall,

                    frequency:
                        spotFrequency,

                    mode:
                        spotMode
                }
            );


            const frequencyKHz =
                Number(
                    spotFrequency
                );


            if (
                !Number.isFinite(
                    frequencyKHz
                )
            ) {

                console.error(
                    "Invalid spot frequency:",
                    spotFrequency
                );

                return;

            }


            const frequencyHz =
                Math.round(
                    frequencyKHz *
                    1000
                );


            const mode =
                mapSpotModeToRgo(
                    spotMode,
                    frequencyHz
                );


            if (!mode) {

                console.log(
                    "Radio tune skipped:",
                    spotMode
                );

                return;

            }


            console.log(
                "TUNING RADIO:",
                {
                    call:
                        spotCall,

                    frequencyKHz:
                        frequencyKHz,

                    frequencyHz:
                        frequencyHz,

                    mode:
                        mode
                }
            );


            // other dashboard parts (Manual QSO) follow the spot at once
            window.dispatchEvent(new CustomEvent("shack:spot-tuned", {
                detail: { call: spotCall, frequencyHz, mode }
            }));

            try {

                /*
                    Automatic split (Settings, default on): TX on VFO B
                    for "UP 2" / "QSX ...", otherwise split off.
                */
                const autoSplit =
                    await isAutoSplitEnabled();

                const response =
                    await fetch(
                        autoSplit
                            ? "/api/radio/tune-split"
                            : "/api/radio/tune",
                        {
                            method:
                                "POST",

                            headers: {
                                "Content-Type":
                                    "application/json"
                            },

                            body:
                                JSON.stringify(
                                    {
                                        frequency:
                                            frequencyHz,

                                        mode:
                                            mode,

                                        ...(autoSplit
                                            ? { txFrequency: splitTxKHz ? Math.round(splitTxKHz * 1000) : null }
                                            : {})
                                    }
                                )
                        }
                    );


                const result =
                    await response.json();

                if (response.ok && autoSplit) {

                    if (result.split) {
                        showSplitToast(`SPLIT ${spotCall}: RX ${(frequencyHz / 1e6).toFixed(3)} · TX ${(result.txFrequency / 1e6).toFixed(3)} MHz`, "on");
                    }
                    else if (result.note) {
                        showSplitToast(result.note, splitTxKHz ? "warn" : "off");
                    }

                }


                if (
                    !response.ok
                ) {

                    console.error(
                        "Radio tune failed:",
                        result
                    );

                    return;

                }


                console.log(
                    "Radio tuned:",
                    result
                );


                /*
                    Optional:
                    Station-Anzeige sofort
                    aktualisieren
                */

                if (
                    typeof updateStationInline ===
                    "function"
                ) {

                    updateStationInline();

                }

            }
            catch (error) {

                console.error(
                    "Radio tune request failed:",
                    error
                );

            }

        }


/*
 * Scroll bar next to the live spots (instead of a range slider): the
 * handle is as long as the visible part of the list - long with 25
 * spots, short with 300. Drag the handle, click the track to jump,
 * the mouse wheel works as before (attachLiveSpotWheel).
 */
/* the bar is as tall as one page of rows (measured row height) */
let liveRowHeight = 32;

function liveScrollHeight() {
    const row = document.querySelector(".live-table tbody tr");
    const h = row ? row.getBoundingClientRect().height : 0;
    if (h > 10 && h < 80) liveRowHeight = h;
    return Math.round(getLiveSpotPageSize() * liveRowHeight);
}

function updateLiveScroll(total, maxOffset) {

    const track = document.getElementById("liveSpotsScroll");
    if (!track) return;

    setupLiveScroll(track);

    const height = liveScrollHeight();
    track.style.height = `${height}px`;
    track.dataset.total = String(total);
    track.dataset.max = String(maxOffset);

    const thumb = track.querySelector(".live-scroll-thumb");
    const page = getLiveSpotPageSize();
    const thumbHeight = maxOffset > 0 ? Math.max(28, Math.round(height * page / Math.max(total, 1))) : height;
    const top = maxOffset > 0 ? Math.round((height - thumbHeight) * liveSpotOffset / maxOffset) : 0;

    thumb.style.height = `${thumbHeight}px`;
    thumb.style.transform = `translateY(${top}px)`;
    track.classList.toggle("disabled", maxOffset === 0);

    const first = total ? liveSpotOffset + 1 : 0;
    const last = Math.min(total, liveSpotOffset + page);
    track.title = total ? `Spots ${first}–${last} of ${total}` : "No spots";

}

function setupLiveScroll(track) {

    if (track.dataset.ready === "1") return;
    track.dataset.ready = "1";

    const thumb = track.querySelector(".live-scroll-thumb");

    const offsetAt = clientY => {
        const rect = track.getBoundingClientRect();
        const thumbHeight = thumb.getBoundingClientRect().height;
        const max = Number(track.dataset.max) || 0;
        const free = rect.height - thumbHeight;
        if (max <= 0 || free <= 0) return 0;
        const position = (clientY - rect.top - thumbHeight / 2) / free;
        return Math.round(Math.max(0, Math.min(1, position)) * max);
    };

    const go = offset => {
        if (offset === liveSpotOffset) return;
        liveSpotOffset = offset;
        renderLiveSpots();
    };

    let dragging = false;
    let grab = 0;

    thumb.addEventListener("pointerdown", event => {
        event.preventDefault();
        dragging = true;
        grab = event.clientY - thumb.getBoundingClientRect().top - thumb.getBoundingClientRect().height / 2;
        thumb.setPointerCapture(event.pointerId);
        track.classList.add("dragging");
    });

    thumb.addEventListener("pointermove", event => {
        if (dragging) go(offsetAt(event.clientY - grab));
    });

    const stop = () => {
        dragging = false;
        track.classList.remove("dragging");
    };
    thumb.addEventListener("pointerup", stop);
    thumb.addEventListener("pointercancel", stop);

    // click on the track: the handle jumps there
    track.addEventListener("pointerdown", event => {
        if (event.target === thumb) return;
        go(offsetAt(event.clientY));
    });

}
