import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";

export interface QsoRecord {

    id?: number;

    qso_date: string;
    time_on_utc: string;
    time_off_utc?: string | null;

    call: string;

    frequency: number;
    band: string;
    mode: string;

    rst_sent: string;
    rst_rcvd: string;

    qsl_sent?: boolean;
    qsl_received?: boolean;

    my_callsign: string;
    my_grid: string;
    operator_name: string;

    name?: string | null;
    country?: string | null;
    country_code?: string | null;
    dx_grid?: string | null;

    itu_zone?: number | null;
    cq_zone?: number | null;
    contest_id?: string | null;
    notes?: string | null;

    spot_source?: string | null;
    spot_id?: string | null;

    /* Activity references (ADIF MY_SIG / SIG), e.g. POTA + HB-0123 */
    my_sig?: string | null;
    my_sig_info?: string | null;
    sig?: string | null;
    sig_info?: string | null;

    created_at?: string;

}


const dataDirectory =
    path.resolve(
        process.cwd(),
        "data"
    );


fs.mkdirSync(
    dataDirectory,
    {
        recursive: true
    }
);


const databasePath =
    path.join(
        dataDirectory,
        "shack-server.db"
    );


export class QsoService {

    private db: DatabaseSync;


    constructor() {

        this.db =
            new DatabaseSync(
                databasePath
            );

        this.initialize();

    }


    private initialize(): void {

        /*
            Create QSO table if it does not exist.
        */

        this.db.exec(`
            CREATE TABLE IF NOT EXISTS qso (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                qso_date TEXT NOT NULL,
                time_on_utc TEXT NOT NULL,
                time_off_utc TEXT,

                call TEXT NOT NULL,

                frequency REAL NOT NULL,
                band TEXT NOT NULL,
                mode TEXT NOT NULL,

                rst_sent TEXT NOT NULL DEFAULT '59',
                rst_rcvd TEXT NOT NULL DEFAULT '59',

                qsl_sent INTEGER NOT NULL DEFAULT 0,
                qsl_received INTEGER NOT NULL DEFAULT 0,

                my_callsign TEXT NOT NULL,
                my_grid TEXT NOT NULL,
                operator_name TEXT NOT NULL,

                name TEXT,
                qth TEXT,
                country TEXT,
                country_code TEXT,
                dx_grid TEXT,

                itu_zone INTEGER,
                cq_zone INTEGER,
                contest_id TEXT,
                notes TEXT,

                spot_source TEXT,
                spot_id TEXT,

                created_at TEXT NOT NULL
            );
        `);


        /*
            Database migration.

            Existing installations may already have
            the qso table without the newer fields.
        */

        const columns =
            this.db.prepare(`
                PRAGMA table_info(qso)
            `).all() as Array<{
                name: string
            }>;


        const columnNames =
            columns.map(
                column =>
                    column.name
            );


        if (
            !columnNames.includes(
                "country"
            )
        ) {

            this.db.exec(`
                ALTER TABLE qso
                ADD COLUMN country TEXT
            `);

        }


        if (
            !columnNames.includes(
                "country_code"
            )
        ) {

            this.db.exec(`
                ALTER TABLE qso
                ADD COLUMN country_code TEXT
            `);

        }


        if (
            !columnNames.includes(
                "itu_zone"
            )
        ) {

            this.db.exec(`
                ALTER TABLE qso
                ADD COLUMN itu_zone INTEGER
            `);

        }


        if (
            !columnNames.includes(
                "contest_id"
            )
        ) {

            this.db.exec(`
                ALTER TABLE qso
                ADD COLUMN contest_id TEXT
            `);

        }


        if (
            !columnNames.includes(
                "qsl_sent"
            )
        ) {

            this.db.exec(`
                ALTER TABLE qso
                ADD COLUMN qsl_sent INTEGER NOT NULL DEFAULT 0
            `);

        }


        if (
            !columnNames.includes(
                "qsl_received"
            )
        ) {

            this.db.exec(`
                ALTER TABLE qso
                ADD COLUMN qsl_received INTEGER NOT NULL DEFAULT 0
            `);

        }


        /* Activity references (POTA / SOTA / WWFF / ...) + LoTW confirmation */
        for (const column of ["my_sig", "my_sig_info", "sig", "sig_info", "lotw_qsl_rcvd", "lotw_qslrdate"]) {
            if (!columnNames.includes(column)) {
                this.db.exec(`ALTER TABLE qso ADD COLUMN ${column} TEXT`);
            }
        }


        /*
            Indexes
        */

                this.db.exec(`
            CREATE INDEX IF NOT EXISTS
            idx_qso_call
            ON qso(call);
        `);


        this.db.exec(`
            CREATE INDEX IF NOT EXISTS
            idx_qso_date
            ON qso(qso_date);
        `);


        this.db.exec(`
            CREATE UNIQUE INDEX IF NOT EXISTS
            idx_qso_source_id
            ON qso(
                spot_source,
                spot_id
            )
            WHERE
                spot_source IS NOT NULL
                AND spot_id IS NOT NULL;
        `);

    }


    createQso(
        qso: QsoRecord
    ): QsoRecord {

        /*
            Prevent duplicate imports.

            External sources such as TX5DR provide
            a stable source + record ID.
        */

        if (
            qso.spot_source &&
            qso.spot_id
        ) {

            const existing =
                this.db.prepare(`
                    SELECT *
                    FROM qso
                    WHERE
                        spot_source = ?
                        AND spot_id = ?
                    LIMIT 1
                `)
                .get(
                    qso.spot_source,
                    qso.spot_id
                ) as QsoRecord | undefined;


            if (
                existing
            ) {

                return existing;

            }

        }

     const createdAt =
            new Date().toISOString();

        const statement =
            this.db.prepare(`
                INSERT INTO qso (

                    qso_date,
                    time_on_utc,
                    time_off_utc,

                    call,

                    frequency,
                    band,
                    mode,

                    rst_sent,
                    rst_rcvd,

                    qsl_sent,
                    qsl_received,

                    my_callsign,
                    my_grid,
                    operator_name,

                    name,
                    country,
                    country_code,
                    dx_grid,

                    itu_zone,
                    cq_zone,
                    contest_id,
                    notes,

                    spot_source,
                    spot_id,

                    created_at

                )

                VALUES (
                    ?, ?, ?,
                    ?,
                    ?, ?, ?,
                    ?, ?,
                    ?, ?,
                    ?, ?, ?,
                    ?, ?, ?, ?,
                    ?, ?, ?, ?,
                    ?, ?,
                    ?
                )
            `);


        const result =
            statement.run(

                qso.qso_date,

                qso.time_on_utc,

                qso.time_off_utc ??
                    null,


                qso.call,


                qso.frequency,

                qso.band,

                qso.mode,


                qso.rst_sent ||
                    "59",

                qso.rst_rcvd ||
                    "59",


                qso.qsl_sent ?
                    1 :
                    0,

                qso.qsl_received ?
                    1 :
                    0,


                qso.my_callsign,

                qso.my_grid,

                qso.operator_name,


                qso.name ??
                    null,

                qso.country ??
                    null,

                qso.country_code ??
                    null,

                qso.dx_grid ??
                    null,


                qso.itu_zone ??
                    null,

                qso.cq_zone ??
                    null,


                qso.contest_id ??
                    null,


                qso.notes ??
                    null,


                qso.spot_source ??
                    null,

                qso.spot_id ??
                    null,


                createdAt

            );


        return {

            ...qso,

            id:
                Number(
                    result.lastInsertRowid
                ),

            created_at:
                createdAt

        };

    }

updateQso(
    id: number,
    qso: QsoRecord
): boolean {

    const statement =
        this.db.prepare(`
            UPDATE qso
            SET
                qso_date = ?,
                time_on_utc = ?,
                time_off_utc = ?,

                call = ?,

                frequency = ?,
                band = ?,
                mode = ?,

                rst_sent = ?,
                rst_rcvd = ?,

                qsl_sent = ?,
                qsl_received = ?,

                my_callsign = ?,
                my_grid = ?,
                operator_name = ?,

                name = ?,
                country = ?,
                country_code = ?,
                dx_grid = ?,

                itu_zone = ?,
                cq_zone = ?,
                contest_id = ?,

                notes = ?,

                spot_source = ?,
                spot_id = ?

            WHERE id = ?
        `);


    const result =
        statement.run(

            qso.qso_date,
            qso.time_on_utc,
            qso.time_off_utc ?? null,

            qso.call,

            qso.frequency,
            qso.band,
            qso.mode,

            qso.rst_sent || "59",
            qso.rst_rcvd || "59",

            qso.qsl_sent ? 1 : 0,
            qso.qsl_received ? 1 : 0,

            qso.my_callsign,
            qso.my_grid,
            qso.operator_name,

            qso.name ?? null,
            qso.country ?? null,
            qso.country_code ?? null,
            qso.dx_grid ?? null,

            qso.itu_zone ?? null,
            qso.cq_zone ?? null,
            qso.contest_id ?? null,

            qso.notes ?? null,

            qso.spot_source ?? null,
            qso.spot_id ?? null,

            id

        );


    return result.changes > 0;

}
    getQso(
        id: number
    ): QsoRecord | null {

        const statement =
            this.db.prepare(`
                SELECT *
                FROM qso
                WHERE id = ?
            `);


        const row =
            statement.get(id);


        if (!row) {

            return null;

        }


        return row as unknown as QsoRecord;

    }

/* QSOs with one callsign, per band (manual QSO: "worked before?") */
getWorkedCall(call: string): { total: number; bands: Array<{ band: string; count: number; modes: string[]; last: string }>; last: { date: string; band: string; mode: string } | null } {

    const rows = this.db.prepare(`
        SELECT band, mode, qso_date, time_on_utc
        FROM qso
        WHERE UPPER(TRIM(call)) = ?
        ORDER BY qso_date DESC, time_on_utc DESC
    `).all(call.trim().toUpperCase()) as unknown as Array<{ band: string | null; mode: string | null; qso_date: string | null; time_on_utc: string | null }>;

    const bands = new Map<string, { band: string; count: number; modes: Set<string>; last: string }>();
    for (const row of rows) {
        const band = String(row.band || "?").toLowerCase();
        const entry = bands.get(band) ?? { band, count: 0, modes: new Set<string>(), last: String(row.qso_date || "") };
        entry.count++;
        if (row.mode) entry.modes.add(String(row.mode).toUpperCase());
        bands.set(band, entry);
    }
    const first = rows[0];
    return {
        total: rows.length,
        bands: [...bands.values()].map(b => ({ band: b.band, count: b.count, modes: [...b.modes], last: b.last })),
        last: first ? { date: String(first.qso_date || ""), band: String(first.band || ""), mode: String(first.mode || "") } : null
    };

}

/* Light rows for the DXCC worked index (needed alerts) */
getWorkedRows(): Array<{ call: string; band: string; mode: string; qsl_received: number; country_code: string | null }> {

    /* confirmed = paper / eQSL "QSL received" or LoTW */
    return this.db.prepare(`
        SELECT call, band, mode,
               CASE WHEN qsl_received = 1 OR lotw_qsl_rcvd = 'Y' THEN 1 ELSE 0 END AS qsl_received,
               country_code
        FROM qso
    `).all() as unknown as Array<{ call: string; band: string; mode: string; qsl_received: number; country_code: string | null }>;

}

getWorkedStatus() {

    const statement =
        this.db.prepare(`
            SELECT
                call,
                band,
                country_code
            FROM qso
        `);

    const rows =
        statement.all() as unknown as QsoRecord[];


    const calls =
        new Set<string>();

    const callsOnBand =
        new Set<string>();

    const countries =
        new Set<string>();

    const countriesOnBand =
        new Set<string>();


    for (const qso of rows) {

        const call =
            String(qso.call || "")
                .trim()
                .toUpperCase();

        const band =
            String(qso.band || "")
                .trim()
                .toUpperCase();

        const country =
            String(qso.country_code || "")
                .trim()
                .toLowerCase();


        if (call) {

            calls.add(call);

        }


        if (call && band) {

            callsOnBand.add(
                `${call}|${band}`
            );

        }


        if (country) {

            countries.add(country);

        }


        if (country && band) {

            countriesOnBand.add(
                `${country}|${band}`
            );

        }

    }


    return {

        calls:
            [...calls],

        callsOnBand:
            [...callsOnBand],

        countries:
            [...countries],

        countriesOnBand:
            [...countriesOnBand]

    };

}
    getAllQso(): QsoRecord[] {

        const statement =
            this.db.prepare(`
                SELECT *
                FROM qso

                ORDER BY
                    qso_date DESC,
                    time_on_utc DESC
            `);

const rows =
        statement.all();

            return rows as unknown as QsoRecord[];


   }


    /* QSOs without flag code (backfill at startup). */
    getQsosWithoutCountryCode(): Array<{ id: number; call: string }> {

        return this.db.prepare(`
            SELECT id, call
            FROM qso
            WHERE country_code IS NULL OR TRIM(country_code) = ''
        `).all() as unknown as Array<{ id: number; call: string }>;

    }

    /* Activity references - set after createQso (portable / POTA / SOTA) */
    setReferences(
        id: number,
        refs: { my_sig?: string | null; my_sig_info?: string | null; sig?: string | null; sig_info?: string | null }
    ): void {

        const clean = (value: string | null | undefined): string | null => {
            const text = String(value ?? "").trim().toUpperCase();
            return text ? text.slice(0, 40) : null;
        };

        this.db.prepare(`
            UPDATE qso SET my_sig = ?, my_sig_info = ?, sig = ?, sig_info = ? WHERE id = ?
        `).run(clean(refs.my_sig), clean(refs.my_sig_info), clean(refs.sig), clean(refs.sig_info), id);

    }

    /* call check: every worked callsign with QSO count and last date */
    getCallSummary(): Array<{ call: string; n: number; last: string }> {

        return this.db.prepare(`
            SELECT UPPER(call) AS call, COUNT(*) AS n, MAX(qso_date) AS last
            FROM qso
            GROUP BY UPPER(call)
        `).all() as unknown as Array<{ call: string; n: number; last: string }>;

    }

    /* LoTW: QSOs of one callsign (for matching confirmations) */
    findByCall(call: string): Array<{ id: number; call: string; band: string; mode: string; qso_date: string; time_on_utc: string; lotw_qsl_rcvd: string | null }> {

        return this.db.prepare(`
            SELECT id, call, band, mode, qso_date, time_on_utc, lotw_qsl_rcvd
            FROM qso
            WHERE UPPER(call) = UPPER(?)
        `).all(call) as unknown as Array<{ id: number; call: string; band: string; mode: string; qso_date: string; time_on_utc: string; lotw_qsl_rcvd: string | null }>;

    }

    setLotwConfirmed(id: number, qslDate: string): void {

        this.db.prepare(`
            UPDATE qso SET lotw_qsl_rcvd = 'Y', lotw_qslrdate = ? WHERE id = ?
        `).run(qslDate || null, id);

    }

    countLotwConfirmed(): number {

        const row = this.db.prepare(`SELECT COUNT(*) AS n FROM qso WHERE lotw_qsl_rcvd = 'Y'`).get() as { n: number };

        return Number(row?.n) || 0;

    }

    setCountryCode(id: number, countryCode: string): void {

        this.db.prepare(`
            UPDATE qso SET country_code = ? WHERE id = ?
        `).run(countryCode.toLowerCase(), id);

    }


        deleteQso(
        id: number
    ): boolean {

        const statement =
            this.db.prepare(`
                DELETE FROM qso
                WHERE id = ?
            `);


        const result =
            statement.run(id);


        return result.changes > 0;

    }

}
