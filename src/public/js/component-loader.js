async function loadComponent(id, file) {

    const element =
        document.getElementById(id);

    if (!element) return;


    const response =
        await fetch(`components/${file}`, { cache: "no-cache" });


    element.innerHTML =
        await response.text();

}



/*
    loadComponents() may be called several times (some pages call
    it again on DOMContentLoaded). Load everything only once,
    otherwise sidebar.js, settings-modal.js etc. run twice.
*/
let componentsLoadPromise = null;

function loadComponents() {

    if (!componentsLoadPromise) {
        componentsLoadPromise = loadComponentsOnce();
    }

    return componentsLoadPromise;

}

/* Highlight the menu entry of the page that is open */
function markActiveSidebarLink() {

    const current =
        location.pathname.replace(/\.html$/, "").replace(/\/+$/, "") || "/";

    const links =
        document.querySelectorAll("#sidebar nav a[href^='/']");

    let found = null;

    links.forEach(link => {

        const target =
            link.getAttribute("href").replace(/\.html$/, "").replace(/\/+$/, "") || "/";

        if (target === current || (target === "/" && current === "/index")) {
            found = link;
        }

    });

    if (found) {
        links.forEach(link => link.classList.toggle("active", link === found));
    }

}

function loadScriptOnce(src) {
    const name = src.split("?")[0].split("/").pop();
    const present = [...document.scripts].some(script => (script.getAttribute("src") || "").split("?")[0].endsWith("/" + name) || (script.getAttribute("src") || "").split("?")[0] === name);
    if (present) return Promise.resolve();
    return new Promise(resolve => {
        const script = document.createElement("script");
        script.src = src;
        script.onload = resolve;
        script.onerror = resolve;
        document.body.appendChild(script);
    });
}

async function ensureBandplan() {
    if (![...document.styleSheets].some(sheet => (sheet.href || "").includes("bandplan.css"))) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/css/bandplan.css";
        document.head.appendChild(link);
    }
    await loadScriptOnce("/js/bandplan-data.js");
    await loadScriptOnce("/js/bandplan.js");
}

async function loadComponentsOnce() {

    /*
        Sidebar
    */

    await loadComponent(
        "sidebar",
        "sidebar.html"
    );


    markActiveSidebarLink();


    /*
        Bandplan (menu entry in the sidebar): CSS + data + script, on
        every page with the sidebar, unless the page loads them itself.
    */

    if (document.getElementById("bandplan-btn")) {
        await ensureBandplan();
    }


    /*
        Settings modal content

        Must be loaded AFTER sidebar
        because #settings-content
        is inside sidebar.html.
    */

    await loadComponent(
        "settings-content",
        "settings-modal.html"
    );


    /*
        System status
    */

    await loadComponent(
        "system-status",
        "system-status.html"
    );

    /* sidebar windows to <body> (iPad Safari clips them in the sidebar) */
    if (typeof window.moveSidebarWindowsToBody === "function") window.moveSidebarWindowsToBody();


    /*
        Header
    */

    await loadComponent(
        "header",
        "header.html"
    );


    /*
        Command strip
    */

    await loadComponent(
        "command-strip",
        "command-strip.html"
    );


    /*
        Propagation
    */

    await loadComponent(
        "propagation",
        "propagation.html"
    );


    /*
        Cluster connections
    */

    await loadComponent(
        "cluster-connections",
        "cluster-connections.html"
    );


    /*
        Live spots
    */

    await loadComponent(
        "live-spots",
        "live-spots.html"
    );


    /*
        Station status
    */

    await loadComponent(
        "station-status",
        "station-status.html"
    );


    /*
        Priority DX
    */

    await loadComponent(
        "priority-dx",
        "priority-dx.html"
    );

    /*
        Manual QSO
    */

    await loadComponent(
        "manual-qso",
        "manual-qso.html"
    );

    /*
        Manual QSO functionality
    */

    const manualQsoScript =
        document.createElement(
            "script"
        );

    manualQsoScript.src =
        "js/manual-qso.js?v=10";

    document.body.appendChild(
        manualQsoScript
    );
    /*
        Recommendations
    */

    await loadComponent(
        "recommendations",
        "recommendations.html"
    );


    /*
        Initialize sidebar functionality
    */

const sidebarScript =
    document.createElement(
        "script"
    );

sidebarScript.src =
    "js/sidebar.js?v=4";

await new Promise(resolve => {

    sidebarScript.onload =
        resolve;

    document.body.appendChild(
        sidebarScript
    );

});

    /*
        Initialize settings modal
    */

    const settingsScript =
        document.createElement(
            "script"
        );

    settingsScript.src =
        "js/settings-modal.js?v=32";

    settingsScript.onload = () => window.moveSidebarWindowsToBody?.();

    document.body.appendChild(
        settingsScript
    );


    /*
        Transceiver settings (part of the settings modal)
    */

    const radioSettingsScript =
        document.createElement(
            "script"
        );

    radioSettingsScript.src =
        "js/radio-settings.js?v=6";

    document.body.appendChild(
        radioSettingsScript
    );

}



loadComponents().then(() => {

    window.dispatchEvent(
        new Event(
            "componentsLoaded"
        )
    );

});
