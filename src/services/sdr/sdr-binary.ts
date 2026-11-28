import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";


/*
 * Location of the native SDR program (shack-sdr).
 *
 * data/bin/shack-sdr (built on the Pi by the installer / Software update
 * from shack-sdr.c, with the audio demodulator) comes first.
 *
 * Resolved relative to this module, so it works for any user and
 * installation directory:
 *   dist/services/sdr/ -> <project>/src/services/sdr/native/shack-sdr
 *   src/services/sdr/  -> <project>/src/services/sdr/native/shack-sdr
 *
 * Can be overridden with SHACK_SDR_BINARY in .env.
 */
const projectRoot =
    path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        "..",
        "..",
        ".."
    );

/* built on this Pi by the installer / Software update (with audio) */
const LOCAL_BUILD = path.join(projectRoot, "data", "bin", "shack-sdr");

export const SDR_BINARY =
    process.env.SHACK_SDR_BINARY ||
    (fs.existsSync(LOCAL_BUILD) ? LOCAL_BUILD : "") ||
    path.join(
        projectRoot,
        "src",
        "services",
        "sdr",
        "native",
        "shack-sdr"
    );


/*
 * The SDRplay API library the native program needs.
 */
const SDRPLAY_LIB_DIRS = [
    "/usr/local/lib",
    "/usr/lib",
    "/usr/lib/aarch64-linux-gnu"
];

function sdrplayApiInstalled(): boolean {

    for (const dir of SDRPLAY_LIB_DIRS) {

        try {

            if (
                fs.readdirSync(dir)
                    .some(file => file.startsWith("libsdrplay_api.so"))
            ) {
                return true;
            }

        }
        catch {
            // directory missing - try the next one
        }

    }

    return false;

}


/*
 * True when SDR can work on this machine: native program present
 * and SDRplay API installed. Used as default for the SDR module.
 */
export function sdrBinaryExists(): boolean {

    try {

        return (
            fs.existsSync(SDR_BINARY) &&
            sdrplayApiInstalled()
        );

    }
    catch {
        return false;
    }

}


/*
 * Why the SDR program with audio is (not) there - for the DX Hunter.
 */
export function sdrBuildInfo(): { usesLocalBuild: boolean; localBuild: boolean; header: boolean; gcc: boolean } {

    let gcc = false;
    try {
        execFileSync("gcc", ["--version"], { stdio: "ignore", timeout: 3000 });
        gcc = true;
    }
    catch {
        // not installed
    }

    return {
        usesLocalBuild: SDR_BINARY === LOCAL_BUILD,
        localBuild: fs.existsSync(LOCAL_BUILD),
        header: fs.existsSync("/usr/local/include/sdrplay_api.h"),
        gcc
    };

}
