/*
 * Repeater list for the SDR page (FM, 2 m / 70 cm and anything else the
 * RSP1B receives): the user's own list in data/repeaters.json - saved
 * from the page (frequency + received subtone) or imported from a CSV
 * (CHIRP export or a table with frequency / offset / tone columns).
 * No repeater data is shipped with SHACK-SERVER.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export interface Repeater {
    id: string;
    name: string;
    out: number;                // output frequency, Hz (what the SDR hears)
    shift: number;              // input = out + shift, Hz (0 = simplex)
    tone: number | null;        // CTCSS of the output, Hz
    note: string;
}

const FILE = path.resolve(process.cwd(), "data", "repeaters.json");
const MAX = 2000;

let cache: Repeater[] | null = null;

export function listRepeaters(): Repeater[] {
    if (!cache) {
        try {
            const data = JSON.parse(fs.readFileSync(FILE, "utf8")) as unknown;
            cache = Array.isArray(data) ? data.map(clean).filter((r): r is Repeater => r !== null) : [];
        }
        catch {
            cache = [];
        }
    }
    return [...cache].sort((a, b) => a.out - b.out);
}

function persist(list: Repeater[]): void {
    cache = list.slice(0, MAX);
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const tmp = FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(cache, null, 1));
    fs.renameSync(tmp, FILE);
}

/* default repeater shift in IARU region 1 */
export function defaultShift(hz: number): number {
    if (hz >= 144e6 && hz <= 146e6) return -600000;
    if (hz >= 430e6 && hz <= 440e6) return -7600000;
    if (hz >= 28e6 && hz <= 29.7e6) return -100000;
    if (hz >= 50e6 && hz <= 52e6) return -600000;
    if (hz >= 1240e6 && hz <= 1300e6) return -28000000;
    return 0;
}

function clean(raw: unknown): Repeater | null {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    const out = Math.round(Number(r.out));
    if (!Number.isFinite(out) || out < 1e6 || out > 2e9) return null;
    const shift = Math.round(Number(r.shift ?? 0));
    const tone = Number(r.tone);
    return {
        id: typeof r.id === "string" && r.id ? r.id.slice(0, 40) : crypto.randomUUID(),
        name: String(r.name ?? "").trim().slice(0, 40) || (out / 1e6).toFixed(4),
        out,
        shift: Number.isFinite(shift) && Math.abs(shift) < 100e6 ? shift : 0,
        tone: Number.isFinite(tone) && tone >= 60 && tone <= 260 ? Math.round(tone * 10) / 10 : null,
        note: String(r.note ?? "").trim().slice(0, 80)
    };
}

export function saveRepeater(raw: unknown): Repeater | null {
    const repeater = clean(raw);
    if (!repeater) return null;
    const list = listRepeaters().filter(r => r.id !== repeater.id);
    list.push(repeater);
    persist(list);
    return repeater;
}

export function deleteRepeater(id: string): boolean {
    const list = listRepeaters();
    const left = list.filter(r => r.id !== id);
    if (left.length === list.length) return false;
    persist(left);
    return true;
}

/* ---------------------------------------------------------------- CSV */

function splitCsvLine(line: string, sep: string): string[] {
    const cells: string[] = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (quoted) {
            if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
            else if (c === '"') quoted = false;
            else cell += c;
        }
        else if (c === '"') quoted = true;
        else if (c === sep) { cells.push(cell); cell = ""; }
        else cell += c;
    }
    cells.push(cell);
    return cells.map(v => v.trim());
}

/* "145.600" (MHz) / "145600" (kHz) / "145600000" (Hz), comma as decimal mark */
function toHz(text: string | undefined): number {
    const value = Number(String(text ?? "").replace(",", ".").replace(/[^\d.+-]/g, ""));
    if (!Number.isFinite(value) || value === 0) return NaN;
    const abs = Math.abs(value);
    if (abs < 3000) return value * 1e6;
    if (abs < 3e6) return value * 1e3;
    return value;
}

function offsetHz(text: string | undefined): number {
    const value = Number(String(text ?? "").replace(",", ".").replace(/[^\d.+-]/g, ""));
    if (!Number.isFinite(value) || value === 0) return 0;
    const abs = Math.abs(value);
    /* 0.6 / 7.6 MHz, 600 / 7600 kHz, or Hz */
    return abs < 100 ? value * 1e6 : abs < 100000 ? value * 1e3 : value;
}

export interface ImportResult {
    added: number;
    updated: number;
    skipped: number;
    format: string;
}

/*
 * CHIRP: Location,Name,Frequency,Duplex,Offset,Tone,rToneFreq,cToneFreq,...,Mode
 * other tables: a header with output/frequency, (input | offset/shift),
 * ctcss/tone, call/name columns (comma or semicolon separated)
 */
export function importRepeatersCsv(text: string): ImportResult {
    const lines = String(text ?? "").replace(/^﻿/, "").split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return { added: 0, updated: 0, skipped: 0, format: "empty" };
    const sep = (lines[0]!.match(/;/g)?.length ?? 0) > (lines[0]!.match(/,/g)?.length ?? 0) ? ";" : ",";
    const header = splitCsvLine(lines[0]!, sep).map(h => h.toLowerCase());
    const col = (...names: string[]) => header.findIndex(h => names.some(n => h === n || h.includes(n)));

    const chirp = header.includes("duplex") && header.includes("rtonefreq");
    const iName = chirp ? header.indexOf("name") : col("call", "name", "rufzeichen", "label");
    const iFreq = chirp ? header.indexOf("frequency") : col("output", "ausgabe", "tx freq", "frequency tx", "frequency", "qrg", "freq");
    const iInput = chirp ? -1 : col("input", "eingabe", "rx freq", "frequency rx");
    const iOffset = chirp ? header.indexOf("offset") : col("offset", "shift", "ablage");
    const iTone = chirp ? -1 : col("ctcss", "tone", "subton", "pl");
    const iNote = chirp ? header.indexOf("comment") : col("city", "location", "qth", "ort", "standort", "site", "comment");
    const iMode = header.indexOf("mode");
    if (iFreq < 0) return { added: 0, updated: 0, skipped: lines.length - 1, format: "unknown (no frequency column)" };

    const list = listRepeaters();
    let added = 0;
    let updated = 0;
    let skipped = 0;

    for (const line of lines.slice(1)) {
        const cells = splitCsvLine(line, sep);
        const out = toHz(cells[iFreq]);
        const mode = iMode >= 0 ? (cells[iMode] ?? "").toUpperCase() : "";
        /* the SDR page only demodulates analog FM */
        if (!Number.isFinite(out) || out < 1e6 || out > 2e9 || (mode && !/^(N?FM|FM)$/.test(mode))) {
            skipped++;
            continue;
        }

        let shift = 0;
        let tone: number | null = null;
        if (chirp) {
            const duplex = (cells[header.indexOf("duplex")] ?? "").trim();
            const off = offsetHz(cells[iOffset]);
            shift = duplex === "-" ? -Math.abs(off) : duplex === "+" ? Math.abs(off) : duplex === "split" ? off - out : 0;
            const kind = (cells[header.indexOf("tone")] ?? "").toUpperCase();
            const value = Number(kind === "TSQL" ? cells[header.indexOf("ctonefreq")] : kind === "TONE" ? cells[header.indexOf("rtonefreq")] : NaN);
            tone = Number.isFinite(value) ? value : null;
        }
        else {
            const input = iInput >= 0 ? toHz(cells[iInput]) : NaN;
            if (Number.isFinite(input) && input !== out) shift = input - out;
            else if (iOffset >= 0) {
                const raw = cells[iOffset] ?? "";
                const off = offsetHz(raw);
                shift = /^\s*\+/.test(raw) ? Math.abs(off) : off ? -Math.abs(off) : 0;
            }
            else shift = defaultShift(out);
            const value = Number(String(cells[iTone] ?? "").replace(",", ".").replace(/[^\d.]/g, ""));
            tone = iTone >= 0 && Number.isFinite(value) && value > 0 ? value : null;
        }

        const repeater = clean({
            name: iName >= 0 ? cells[iName] : "",
            out,
            shift,
            tone,
            note: iNote >= 0 ? cells[iNote] : ""
        });
        if (!repeater) {
            skipped++;
            continue;
        }
        /* same output frequency and name: update instead of a double entry */
        const same = list.findIndex(r => Math.abs(r.out - repeater.out) < 500 && r.name.toUpperCase() === repeater.name.toUpperCase());
        if (same >= 0) {
            list[same] = { ...repeater, id: list[same]!.id };
            updated++;
        }
        else {
            list.push(repeater);
            added++;
        }
    }
    persist(list);
    return { added, updated, skipped, format: chirp ? "CHIRP" : "table" };
}
