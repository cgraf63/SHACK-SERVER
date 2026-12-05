import type { Server } from "node:http";

import { WebSocket, WebSocketServer } from "ws";

import { radioManager } from "./radio-manager.js";
import { Ic7300Service, type ScopeLine } from "./ic7300.service.js";
import { sdrBrowserViewers, sdrCenter, sdrCommand, sdrForScope, subscribeSdrSpectrum } from "../sdr/sdr-ws.service.js";
import { sdrBinaryExists } from "../sdr/sdr-binary.js";
import { sdrAvailable } from "../system/capabilities.js";


/*
 * WebSocket /ic7300-scope - spectrum scope of the active IC-7300.
 *
 * Binary message per sweep (little endian):
 *   0  float64  low edge Hz
 *   8  float64  high edge Hz
 *   16 uint8    out of range (1)
 *   17 uint8    mode (0 center, 1 fixed, 2 scroll-c, 3 scroll-f)
 *   18 ...      475 points, level 0-160
 *
 * The radio sends scope data only while at least one page is
 * connected (it fills most of the CI-V bandwidth).
 *
 * IC-7600 (no scope over CI-V): with an SDR the lines are made from the
 * SDR spectrum around the operating frequency (same format). The SDR is
 * kept running while the page is open and follows the transceiver,
 * unless the SDR page itself shows the waterfall (then it stays where
 * that page put it, and the scope says "out of range" outside).
 */

const MODES = ["center", "fixed", "scroll-c", "scroll-f"];

export function startIc7300ScopeWebSocket(server: Server): void {

    const wss = new WebSocketServer({ noServer: true });
    const clients = new Set<WebSocket>();

    let bound: Ic7300Service | null = null;
    let sdrFeed: (() => void) | null = null;
    const onLine = (line: ScopeLine) => {

        if (!clients.size) return;

        const message = Buffer.alloc(18 + line.data.length);
        message.writeDoubleLE(line.lowHz, 0);
        message.writeDoubleLE(line.highHz, 8);
        message.writeUInt8(line.outOfRange ? 1 : 0, 16);
        message.writeUInt8(Math.max(0, MODES.indexOf(line.mode)), 17);
        Buffer.from(line.data).copy(message, 18);

        for (const client of clients) {
            // slow client: skip this sweep instead of queueing
            if (client.readyState === WebSocket.OPEN && client.bufferedAmount < 64_000) {
                client.send(message);
            }
        }

    };

    /* SDR spectrum -> scope line (radios without CI-V scope) */
    const stopSdrFeed = () => {
        sdrFeed?.();
        sdrFeed = null;
        sdrForScope(false);
        bound?.setSdrScope(false);
    };

    const followRadio = (radio: Ic7300Service) => {
        // the SDR page moves the SDR itself
        if (sdrBrowserViewers() > 0) return;
        const hz = radio.getFrequency();
        if (!hz) return;
        const { centerHz, fsHz } = sdrCenter();
        const span = radio.getState().scope.spanHz;
        const usable = fsHz * 0.45;
        const tooClose = Math.abs(hz - centerHz) < 30_000;     // DC spike of the SDR
        const outside = hz - span / 2 < centerHz - usable || hz + span / 2 > centerHz + usable;
        if (tooClose || outside) sdrCommand(`freq ${Math.round((hz + 150_000) / 1000) * 1000}`);
    };

    /* follow the active transceiver (it can change in the dashboard) */
    const bind = () => {

        const radio = radioManager.getActiveRadio();
        const ic7300 = radio instanceof Ic7300Service ? radio : null;

        if (ic7300 !== bound) {
            stopSdrFeed();
            bound?.events.off("scope", onLine);
            bound?.setScopeListeners(0);
            bound = ic7300;
            bound?.events.on("scope", onLine);
        }

        bound?.setScopeListeners(clients.size);

        // IC-7600: scope from the SDR while somebody watches
        const useSdr = Boolean(bound && !bound.profile.scope && clients.size > 0 && sdrAvailable() && sdrBinaryExists());
        if (useSdr && !sdrFeed && bound) {
            const radioRef = bound;
            sdrForScope(true);
            radioRef.setSdrScope(true);
            sdrFeed = subscribeSdrSpectrum((db, centerHz, fsHz) => {
                followRadio(radioRef);
                const line = radioRef.sdrScopeLine(db, centerHz, fsHz);
                if (line) onLine(line);
            });
        }
        else if (!useSdr && sdrFeed) {
            stopSdrFeed();
        }

    };

    setInterval(bind, 2000).unref();
    // the scope follows the transceiver also while the SDR spectrum pauses
    setInterval(() => { if (sdrFeed && bound) followRadio(bound); }, 1000).unref();

    server.on("upgrade", (request, socket, head) => {

        const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

        if (pathname !== "/ic7300-scope") return;

        wss.handleUpgrade(request, socket, head, ws => {

            clients.add(ws);
            bind();

            ws.on("close", () => {
                clients.delete(ws);
                bind();
            });

            ws.on("error", () => {
                clients.delete(ws);
                bind();
            });

        });

    });

    console.log("Icom scope WS: listening on /ic7300-scope (IC-7300 / IC-7610 radio scope, IC-7600 from the SDR)");

}
