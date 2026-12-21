/*
 * SHACK-SERVER - dashboard on the iPad / tablet: tabs like the mobile app
 *
 * The desktop dashboard shows everything at once; on a tablet it is
 * split into tabs at the bottom - SPOTS · NEEDED · LOG · BANDS ·
 * STATION · MENU. Every tab shows existing dashboard parts (same
 * components, same functions), only one group at a time and full width.
 *
 * On: touch device up to 1400 px wide, unless "PC VIEW" was chosen
 * (remembered). ?layout=tablet / ?layout=desktop forces it.
 */
(() => {

    const LAYOUT_KEY = "shack-dash-layout";
    const TAB_KEY = "shack-dash-tab";
    const TABS = [
        ["spots", "📡", "SPOTS"],
        ["needed", "⭐", "NEEDED"],
        ["log", "✍️", "LOG"],
        ["bands", "☀️", "BANDS"],
        ["station", "📻", "STATION"],
        ["menu", "☰", "MENU"]
    ];

    const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
    const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* ignore */ } };

    const isTablet = () => window.matchMedia?.("(pointer: coarse) and (max-width: 1400px)").matches;

    function wanted() {
        const forced = new URLSearchParams(location.search).get("layout");
        if (forced === "tablet" || forced === "desktop") return forced === "tablet";
        const stored = read(LAYOUT_KEY);
        if (stored === "desktop") return false;
        if (stored === "tablet") return true;
        return isTablet();
    }

    let bar = null;
    let switcher = null;

    function refreshSpots() {
        /* the spot list fits its rows to the height - again after a switch */
        setTimeout(() => {
            try { if (typeof renderLiveSpots === "function") renderLiveSpots(); } catch { /* ignore */ }
            window.dispatchEvent(new Event("resize"));
        }, 50);
    }

    function show(tab) {
        if (tab === "menu") {
            document.body.classList.toggle("tablet-menu-open");
            return;
        }
        document.body.classList.remove("tablet-menu-open");
        document.body.dataset.ttab = tab;
        write(TAB_KEY, tab);
        bar?.querySelectorAll("button[data-tab]").forEach(button =>
            button.classList.toggle("active", button.dataset.tab === tab));
        window.scrollTo(0, 0);
        refreshSpots();
    }

    function buildBar() {
        bar = document.createElement("nav");
        bar.className = "tablet-tabbar";
        bar.innerHTML = TABS.map(([id, icon, label]) =>
            `<button type="button" data-tab="${id}"><span>${icon}</span>${label}</button>`).join("");
        bar.addEventListener("click", event => {
            const button = event.target.closest("button[data-tab]");
            if (button) show(button.dataset.tab);
        });
        document.body.appendChild(bar);
    }

    /* PC VIEW / TABLET VIEW - in the header, only on touch tablets */
    function buildSwitcher() {
        const header = document.querySelector("main .header");
        if (!header || switcher) return;
        switcher = document.createElement("button");
        switcher.type = "button";
        switcher.className = "tablet-switch";
        switcher.addEventListener("click", () => {
            const on = document.body.classList.contains("tablet-tabs");
            write(LAYOUT_KEY, on ? "desktop" : "tablet");
            apply(!on);
        });
        header.appendChild(switcher);
    }

    function apply(on) {
        document.body.classList.toggle("tablet-tabs", on);
        document.body.classList.remove("tablet-menu-open");
        if (on) {
            if (!bar) buildBar();
            bar.hidden = false;
            const tab = read(TAB_KEY);
            show(TABS.some(([id]) => id === tab && id !== "menu") ? tab : "spots");
        }
        else if (bar) {
            bar.hidden = true;
            delete document.body.dataset.ttab;
            refreshSpots();
        }
        if (switcher) {
            switcher.textContent = on ? "PC VIEW" : "TABLET VIEW";
            switcher.hidden = !on && !isTablet() && read(LAYOUT_KEY) !== "desktop";
        }
    }

    function start() {
        buildSwitcher();
        apply(wanted());
        /* a link in the opened menu: close the menu */
        document.addEventListener("click", event => {
            if (document.body.classList.contains("tablet-menu-open") &&
                event.target.closest(".sidebar nav a")) {
                document.body.classList.remove("tablet-menu-open");
            }
        });
    }

    /* the header comes from a component: wait until it is there */
    const wait = () => {
        if (document.querySelector("main .header")) start();
        else setTimeout(wait, 150);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wait);
    else wait();

    window.shackTabletTabs = { show, apply };
})();
