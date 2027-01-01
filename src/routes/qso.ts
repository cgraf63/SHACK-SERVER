import { yearReview } from "../services/qso/year-review.service.js";
import { Router } from "express";
import { getWorkedIndex } from "../services/needed/worked-index.js";
import { qsoService } from "../services/qso/qso-instance.js";
import { uploadQueue } from "../services/upload/upload-queue.service.js";
import { QRZService } from "../services/geo/qrz.service.js";
import { CallsignResolverService } from "../services/geo/callsign-resolver.service.js";

const router = Router();

const qrzService =
    new QRZService();

const callsignResolverService =
    new CallsignResolverService();


/*
    Fill in missing country codes (flags) of existing QSOs once at
    startup, e.g. special calls like TC0ATA that the prefix table
    did not know.
*/
try {

    let filled = 0;

    for (const qso of qsoService.getQsosWithoutCountryCode()) {

        const code =
            callsignResolverService.resolve(qso.call)?.countryCode;

        if (code) {
            qsoService.setCountryCode(qso.id, code);
            filled++;
        }

    }

    if (filled) {
        console.log(`QSO: country code added to ${filled} QSO(s)`);
    }

}
catch (error) {

    console.error("QSO country code backfill failed:", error);

}
/*
    Create QSO
*/

router.post(
    "/",
    async (req, res) => {

        try {

            const {
                qso_date,
                time_on_utc,
                time_off_utc,

                call,

                frequency,
                band,
                mode,

                rst_sent,
                rst_rcvd,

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

                my_sig,
                my_sig_info,
                sig,
                sig_info

            } = req.body;


            if (
                typeof qso_date !== "string" ||
                !qso_date
            ) {

                return res.status(400).json({
                    error: "Invalid QSO date"
                });

            }


            if (
                typeof time_on_utc !== "string" ||
                !time_on_utc
            ) {

                return res.status(400).json({
                    error: "Invalid start time"
                });

            }


            if (
                typeof call !== "string" ||
                !call.trim()
            ) {

                return res.status(400).json({
                    error: "Invalid callsign"
                });

            }


            if (
                typeof frequency !== "number" ||
                !Number.isFinite(frequency)
            ) {

                return res.status(400).json({
                    error: "Invalid frequency"
                });

            }


            if (
                typeof band !== "string" ||
                !band
            ) {

                return res.status(400).json({
                    error: "Invalid band"
                });

            }


            if (
                typeof mode !== "string" ||
                !mode
            ) {

                return res.status(400).json({
                    error: "Invalid mode"
                });

            }


            if (
                typeof my_callsign !== "string" ||
                !my_callsign
            ) {

                return res.status(400).json({
                    error: "Invalid station callsign"
                });

            }


            if (
                typeof my_grid !== "string" ||
                !my_grid
            ) {

                return res.status(400).json({
                    error: "Invalid station grid"
                });

            }


            if (
                typeof operator_name !== "string" ||
                !operator_name
            ) {

                return res.status(400).json({
                    error: "Invalid operator name"
                });

            }


            const qso =
                qsoService.createQso({

                    qso_date,

                    time_on_utc,

                    time_off_utc:
                        typeof time_off_utc === "string"
                            ? time_off_utc
                            : null,


                    call:
                        call
                            .trim()
                            .toUpperCase(),


                    frequency,


                    band:
                        band
                            .trim(),


                    mode:
                        mode
                            .trim()
                            .toUpperCase(),


                    rst_sent:
                        typeof rst_sent === "string"
                            ? rst_sent.trim()
                            : "59",


                    rst_rcvd:
                        typeof rst_rcvd === "string"
                            ? rst_rcvd.trim()
                            : "59",


                    my_callsign:
                        my_callsign
                            .trim()
                            .toUpperCase(),


                    my_grid:
                        my_grid
                            .trim()
                            .toUpperCase(),


                    operator_name:
                        operator_name
                            .trim(),


                    name:
                        typeof name === "string"
                            ? name.trim()
                            : null,


                    country:
                        typeof country === "string"
                            ? country.trim()
                            : null,


/* Flag code from the browser, else from the callsign (prefix / cty.dat) */
country_code:
    (typeof country_code === "string" && country_code.trim()
        ? country_code.trim().toLowerCase()
        : callsignResolverService.resolve(String(call || ""))?.countryCode) ||
    null,


                    dx_grid:
                        typeof dx_grid === "string"
                            ? dx_grid
                                .trim()
                                .toUpperCase()
                            : null,


                    itu_zone:
                        Number.isInteger(itu_zone)
                            ? itu_zone
                            : null,


                    cq_zone:
                        Number.isInteger(cq_zone)
                            ? cq_zone
                            : null,

			contest_id:
    			typeof contest_id === "string" && contest_id.trim()
        			? contest_id.trim()
        			: null,


                    notes:
                        typeof notes === "string"
                            ? notes.trim()
                            : null,


                    spot_source:
                        typeof spot_source === "string"
                            ? spot_source
                            : null,


                    spot_id:
                        typeof spot_id === "string"
                            ? spot_id
                            : null

                });


              /* activity references (POTA / SOTA / WWFF ...) */
              const str = (value: unknown): string | null =>
                  typeof value === "string" && value.trim() ? value : null;

              if (qso.id && (str(my_sig) || str(my_sig_info) || str(sig) || str(sig_info))) {
                  qsoService.setReferences(Number(qso.id), {
                      my_sig: str(my_sig),
                      my_sig_info: str(my_sig_info),
                      sig: str(sig),
                      sig_info: str(sig_info)
                  });
                  Object.assign(qso, { my_sig: str(my_sig), my_sig_info: str(my_sig_info), sig: str(sig), sig_info: str(sig_info) });
              }

              /*
                  Online logbooks (QRZ.com, ...): queued, uploaded
                  in the background with retry.
              */
              if (!qso.contest_id && qso.id) {

                  uploadQueue.enqueue(
                      "qso",
                      Number(qso.id)
                  );

              }

            return res.status(201).json({
                success: true,
                qso
            });

        }

        catch (error) {

            console.error(
                "QSO create failed:",
                error
            );

            return res.status(500).json({
                error: "Failed to create QSO"
            });

        }

    }
);


/*
    Get all QSOs
*/

/*
 * Year in review: GET /api/qso/review?year=2026 (no year = latest year with QSOs)
 */
router.get("/review", (req, res) => {
    try {
        res.json(yearReview(Number(req.query.year) || 0));
    }
    catch (error) {
        res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
});


router.get(
    "/",
    (req, res) => {

        try {

            const qsos =
                qsoService.getAllQso();

            /* ?limit=N: only the newest N (phone, mobile data) */
            const limit =
                Number(req.query.limit);


            return res.json({

                success: true,

                count:
                    qsos.length,

                qsos:
                    Number.isInteger(limit) && limit > 0
                        ? qsos.slice(0, limit)
                        : qsos

            });

        }

        catch (error) {

            console.error(
                "QSO list failed:",
                error
            );

            return res.status(500).json({
                error: "Failed to load QSOs"
            });

        }

    }
);

/*
    QRZ lookup for QSO dialog
*/

router.get(
    "/qrz/:call",
    async (req, res) => {

        const call =
            String(
                req.params.call || ""
            )
            .trim()
            .toUpperCase();


        if (!call) {

            return res.status(400).json({
                error:
                    "Invalid callsign"
            });

        }


        try {

            const result =
                await qrzService.lookup(
                    call
                );


            if (!result) {

                return res.status(404).json({
                    error:
                        "QRZ callsign not found"
                });

            }


            return res.json({
                success: true,
                qrz: result
            });


        }
        catch (error) {

            console.error(
                "QRZ lookup route failed:",
                error
            );


            return res.status(500).json({
                error:
                    "QRZ lookup failed"
            });
        }
    }
);



/*
    Convert ADIF date/time values
    to the internal QSO format.
*/
function normalizeAdifDate(value: string): string {
    const v = value.trim();

    if (/^\d{8}$/.test(v)) {
        return `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
    }

    return v;
}

function normalizeAdifTime(value: string): string {
    const v = value.trim();

    if (/^\d{6}$/.test(v)) {
        return `${v.slice(0, 2)}:${v.slice(2, 4)}:${v.slice(4, 6)}`;
    }

    if (/^\d{4}$/.test(v)) {
        return `${v.slice(0, 2)}:${v.slice(2, 4)}:00`;
    }

    return v;
}

/*
    ADIF Import
*/

/*
    ADIF Import
*/

router.post(
    "/import-adif",
    (req, res) => {

        try {

            const adif =
                req.body?.adif;

            if (
                typeof adif !== "string" ||
                !adif.trim()
            ) {
                return res.status(400).json({
                    error: "Invalid ADIF data"
                });
            }

            const records:
                Record<string, string>[] = [];

            const recordMatches =
                adif.split(
                    /<EOR\s*>/i
                );

            for (const rawRecord of recordMatches) {

                const record =
                    rawRecord.trim();

                if (!record) {
                    continue;
                }

                const fields:
                    Record<string, string> = {};

                const regex =
                    /<([^:>]+):(\d+)(?::[^>]*)?>/gi;

                let match:
                    RegExpExecArray | null;

                while (
                    (match = regex.exec(record)) !== null
                ) {

                    const field =
                        match[1]
                            ?.trim()
                            .toUpperCase() || "";

                    const length =
                        Number(match[2] || 0);

                    const valueStart =
                        regex.lastIndex;

                    const value =
                        record.substring(
                            valueStart,
                            valueStart + length
                        ).trim();

                    fields[field] =
                        value;

                    regex.lastIndex =
                        valueStart + length;
                }

                if (
                    Object.keys(fields).length
                ) {
                    records.push(fields);
                }
            }

            let imported = 0;
            let duplicates = 0;
            let skipped = 0;

            const existing =
                qsoService.getAllQso();

            const existingKeys =
                new Set(
                    existing.map(
                        qso =>
                            [
                                qso.qso_date,
                                qso.time_on_utc,
                                qso.call
                                    .trim()
                                    .toUpperCase()
                            ].join("|")
                    )
                );

            for (const fields of records) {

                const qsoDate =
                    fields["QSO_DATE"];

                const timeOn =
                    fields["TIME_ON"] ||
                    fields["TIME_ON_UTC"];

                const call =
                    fields["CALL"];

                const frequency =
                    Number(
                        fields["FREQ"] || ""
                    );

                const band =
                    fields["BAND"];

                const mode =
                    fields["MODE"];



console.log("ADIF DEBUG:", {
    qsoDate,
    timeOn,
    call,
    frequency,
    band,
    mode,
    fields
});
                if (
                    !qsoDate ||
                    !timeOn ||
                    !call ||
                    !Number.isFinite(frequency) ||
                    !band ||
                    !mode
                ) {
                    skipped++;
                    continue;
                }

                const key =
                    [
                        qsoDate,
                        timeOn,
                        call
                            .trim()
                            .toUpperCase()
                    ].join("|");

                if (
                    existingKeys.has(key)
                ) {
                    duplicates++;
                    continue;
                }

                const callInfo =
                    callsignResolverService.resolve(
                        call.trim().toUpperCase()
                    );

                const qso =
                    qsoService.createQso({

                        qso_date:
                            normalizeAdifDate(qsoDate),

                        time_on_utc:
                            normalizeAdifTime(timeOn),

                        time_off_utc:
                            fields["TIME_OFF"]
                                ? normalizeAdifTime(
                                    fields["TIME_OFF"]
                                )
                                : null,

                        call:
                            call
                                .trim()
                                .toUpperCase(),

                        frequency,

                        band:
                            band.trim(),

                        mode:
                            mode
                                .trim()
                                .toUpperCase(),

                        rst_sent:
                            fields["RST_SENT"] ||
                            "59",

                        rst_rcvd:
                            fields["RST_RCVD"] ||
                            "59",

                        my_callsign:
                            fields["STATION_CALLSIGN"] ||
                            fields["MY_CALLSIGN"] ||
                            "",

                        my_grid:
                            fields["MY_GRIDSQUARE"] ||
                            fields["MY_GRID"] ||
                            "",

                        operator_name:
                            fields["OPERATOR"] ||
                            fields["STATION_OPERATOR"] ||
                            "",

                        name:
                            fields["NAME"] ||
                            null,

                        country:
                            fields["COUNTRY"] ||
                            null,

                        country_code:
                            callInfo?.countryCode ||
                            null,

                        dx_grid:
                            fields["GRIDSQUARE"] ||
                            null,

                        itu_zone:
                            fields["ITUZ"] ?
                                Number(
                                    fields["ITUZ"]
                                ) :
                                null,

                        cq_zone:
                            fields["CQZ"] ?
                                Number(
                                    fields["CQZ"]
                                ) :
                                null,

                        notes:
                            fields["COMMENT"] ||
                            fields["NOTES"] ||
                            null,

                        spot_source:
                            "ADIF",

                        spot_id:
                            null

                    });

                /* activity references: dedicated fields first, then MY_SIG / SIG */
                const ref = (prefix: "MY_" | ""): { program: string | null; info: string | null } => {
                    for (const program of ["SOTA", "POTA", "WWFF"]) {
                        const value = fields[`${prefix}${program}_REF`];
                        if (value) return { program, info: value };
                    }
                    return { program: fields[`${prefix}SIG`] || null, info: fields[`${prefix}SIG_INFO`] || null };
                };

                const mine = ref("MY_");
                const theirs = ref("");

                if (qso.id && (mine.info || theirs.info)) {
                    qsoService.setReferences(Number(qso.id), {
                        my_sig: mine.program,
                        my_sig_info: mine.info,
                        sig: theirs.program,
                        sig_info: theirs.info
                    });
                }

                existingKeys.add(key);

                imported++;
            }

            return res.json({

                success: true,

                read:
                    records.length,

                imported,

                duplicates,

                skipped

            });

        }
        catch (error) {

            console.error(
                "ADIF import failed:",
                error
            );

            return res.status(500).json({
                error: "Failed to import ADIF"
            });

        }

    }
);
/*
    Get worked status
*/

router.get(
    "/worked",
    (_req, res) => {

        try {

            const worked =
                qsoService.getWorkedStatus();

            /* DXCC entities (cty.dat main prefix) - spots carry dxccKey */
            const index =
                getWorkedIndex();

            return res.json({
                ...worked,
                dxcc: [...index.entities],
                dxccOnBand: [...index.entityBands]
            });

        }
        catch (error) {

            console.error(
                "Worked status failed:",
                error
            );

            return res.status(500).json({
                error: "Failed to get worked status"
            });

        }

    }
);
/*
    Worked before? QSOs with one callsign per band (manual QSO field)
*/
router.get(
    "/worked/:call",
    (req, res) => {
        const call = String(req.params.call || "").trim().toUpperCase();
        if (!/^[A-Z0-9/]{3,20}$/.test(call)) return res.status(400).json({ error: "Invalid callsign" });
        try {
            return res.json({ call, ...qsoService.getWorkedCall(call) });
        }
        catch (error) {
            console.error("Worked call failed:", error);
            return res.status(500).json({ error: "Failed" });
        }
    }
);

/*
    Get QSO by ID
*/

router.get(
    "/:id",
    (req, res) => {

        const id =
            Number(
                req.params.id
            );


        if (
            !Number.isInteger(id) ||
            id <= 0
        ) {

            return res.status(400).json({
                error: "Invalid QSO ID"
            });

        }


        try {

            const qso =
                qsoService.getQso(id);


            if (!qso) {

                return res.status(404).json({
                    error: "QSO not found"
                });

            }


            return res.json({

                success: true,

                qso

            });

        }

        catch (error) {

            console.error(
                "QSO load failed:",
                error
            );

            return res.status(500).json({
                error: "Failed to load QSO"
            });

        }

    }
);


/*
    Update QSO
*/

router.put(
    "/:id",
    (req, res) => {

        const id =
            Number(
                req.params.id
            );

        if (
            !Number.isInteger(id) ||
            id <= 0
        ) {

            return res.status(400).json({
                error: "Invalid QSO ID"
            });

        }

        try {

            const existing =
                qsoService.getQso(id);

            if (!existing) {

                return res.status(404).json({
                    error: "QSO not found"
                });

            }

            const {
                qso_date,
                time_on_utc,
                time_off_utc,
                call,
                frequency,
                band,
                mode,
                rst_sent,
                rst_rcvd,
                my_callsign,
                my_grid,
                operator_name,
                name,
                country,
                country_code,
                dx_grid,
                itu_zone,
                cq_zone,
                notes,
                spot_source,
                spot_id
            } = req.body;

            const updated =
                qsoService.updateQso(
                    id,
                    {
                        qso_date,
                        time_on_utc,
                        time_off_utc:
                            typeof time_off_utc === "string"
                                ? time_off_utc
                                : null,

                        call:
                            String(call || "")
                                .trim()
                                .toUpperCase(),

                        frequency,

                        band:
                            String(band || "")
                                .trim(),

                        mode:
                            String(mode || "")
                                .trim()
                                .toUpperCase(),

                        rst_sent:
                            typeof rst_sent === "string"
                                ? rst_sent.trim()
                                : "59",

                        rst_rcvd:
                            typeof rst_rcvd === "string"
                                ? rst_rcvd.trim()
                                : "59",

                        my_callsign:
                            String(my_callsign || "")
                                .trim()
                                .toUpperCase(),

                        my_grid:
                            String(my_grid || "")
                                .trim()
                                .toUpperCase(),

                        operator_name:
                            String(operator_name || "")
                                .trim(),

                        name:
                            typeof name === "string"
                                ? name.trim()
                                : null,

                        country:
                            typeof country === "string"
                                ? country.trim()
                                : null,

country_code:
    typeof country_code === "string"
        ? country_code.trim().toLowerCase()
        : null,



                        dx_grid:
                            typeof dx_grid === "string"
                                ? dx_grid.trim().toUpperCase()
                                : null,

                        itu_zone:
                            Number.isInteger(itu_zone)
                                ? itu_zone
                                : null,

                        cq_zone:
                            Number.isInteger(cq_zone)
                                ? cq_zone
                                : null,

                        notes:
                            typeof notes === "string"
                                ? notes.trim()
                                : null,

                        spot_source:
                            typeof spot_source === "string"
                                ? spot_source
                                : null,

                        spot_id:
                            typeof spot_id === "string"
                                ? spot_id
                                : null
                    }
                );

            if (!updated) {

                return res.status(404).json({
                    error: "QSO not found"
                });

            }

            /* Edited QSO: upload again (online logbooks). */
            uploadQueue.requeueAfterEdit("qso", id);

            return res.json({
                success: true,
                qso:
                    qsoService.getQso(id)
            });

        }
        catch (error) {

            console.error(
                "QSO update failed:",
                error
            );

            return res.status(500).json({
                error: "Failed to update QSO"
            });

        }

    }
);

/*
    Delete QSO
*/

router.delete(
    "/:id",
    (req, res) => {

        const id =
            Number(
                req.params.id
            );


        if (
            !Number.isInteger(id) ||
            id <= 0
        ) {

            return res.status(400).json({
                error: "Invalid QSO ID"
            });

        }


        try {

            const deleted =
                qsoService.deleteQso(id);


            if (deleted) {
                uploadQueue.remove("qso", id);
            }


            if (!deleted) {

                return res.status(404).json({
                    error: "QSO not found"
                });

            }


            return res.json({
                success: true
            });

        }

        catch (error) {

            console.error(
                "QSO delete failed:",
                error
            );

            return res.status(500).json({
                error: "Failed to delete QSO"
            });

        }

    }
);


export default router;
