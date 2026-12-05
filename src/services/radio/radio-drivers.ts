import type { RadioConfig } from "../../config/radios.config.js";
import type { RadioService } from "./radio.interface.js";

import { Ftdx10Service } from "./ftdx10.service.js";
import { Ftx1Service } from "./ftx-1.service.js";
import { RgoOneService } from "./rgo-one.service.js";
import { IcomService } from "./icom.service.js";
import { Ic7300Service } from "./ic7300.service.js";
import { QmxService } from "./qmx.service.js";
import { HamlibService } from "./hamlib.service.js";
import { DemoRadioService } from "./demo-radio.service.js";

/*
 * Driver registry
 *
 * One entry per CAT protocol. Used by
 *   - the RadioManager to create the service for a configured transceiver
 *   - the transceiver settings page (driver list, default baud rate,
 *     hints which menu setting on the transceiver must match)
 *
 * Adding a driver = add one entry here. No switch statement elsewhere.
 */

export interface RadioDriverInfo {

    /* Value stored in RadioConfig.protocol */
    protocol: RadioConfig["protocol"];

    /* Shown in the driver dropdown */
    label: string;

    /* Transceivers this driver is meant for */
    models: string;

    defaultBaudRate: number;

    baudRates: number[];

    /* Short hint for the user: what must be set on the transceiver */
    hint: string;

    /* Driver needs a CI-V address (Icom) */
    needsCivAddress?: boolean;

    defaultCivAddress?: number;

    /* Driver asks for the band version (QRP Labs QMX) */
    needsQmxBands?: boolean;

    /* Driver needs a Hamlib model number */
    needsHamlibModel?: boolean;

    /* Driver can also connect to a network service (rigctld) */
    supportsNetwork?: boolean;

    defaultNetworkPort?: number;

}

interface RadioDriver extends RadioDriverInfo {
    create(config: RadioConfig): RadioService;
}



const YAESU_BAUD = [4800, 9600, 19200, 38400, 115200];

const DRIVERS: RadioDriver[] = [

    {
        protocol: "demo",
        label: "Demo transceiver (simulated)",
        models: "No hardware - for testing and the demo version",
        defaultBaudRate: 38400,
        baudRates: [38400],
        hint:
            "Simulated transceiver: follows frequency and mode changes, " +
            "nothing is sent to a real radio. No serial port needed.",
        create: () => new DemoRadioService(),
    },

    {
        protocol: "ftdx10",
        label: "Yaesu FTDX10",
        models: "FTDX10",
        defaultBaudRate: 38400,
        baudRates: YAESU_BAUD,
        hint:
            "The CAT RATE setting in the FTDX10 menu must match the baud rate " +
            "(default 38400). Use the CP2105 port ending in \"if00\" (Enhanced COM port).",
        create: c => new Ftdx10Service(c.device, c.baudRate),
    },

    {
        protocol: "ftx-1",
        label: "Yaesu FTX-1",
        models: "FTX-1 Field / Optima",
        defaultBaudRate: 38400,
        baudRates: YAESU_BAUD,
        hint:
            "FTX-1 menu CAT RATE must match the baud rate (default 38400). " +
            "Use the CP2105 port ending in \"if00\".",
        create: c => new Ftx1Service(c.device, c.baudRate),
    },

    {
        protocol: "rgo-one",
        label: "RGO-One",
        models: "RGO-One",
        defaultBaudRate: 9600,
        baudRates: [9600, 19200, 38400, 57600, 115200],
        hint: "USB connection to the RGO-One (STM32 Virtual ComPort).",
        create: c => new RgoOneService(c.device, c.baudRate),
    },

    {
        protocol: "ic7300",
        label: "Icom IC-7300 / IC-7300MK2",
        models: "IC-7300, IC-7300MK2",
        defaultBaudRate: 115200,
        baudRates: [9600, 19200, 38400, 57600, 115200],
        hint:
            "IC-7300 menu SET > Connectors > CI-V: CI-V USB Baud Rate 115200 (or Auto), " +
            "CI-V Address 94h (IC-7300MK2: B6h), CI-V Transceive ON. " +
            "With its own remote page and the spectrum scope of the radio.",
        needsCivAddress: true,
        defaultCivAddress: 0x94,
        create: c => new Ic7300Service(c.device, c.baudRate, c.civAddress ?? 0x94, "ic7300"),
    },
    {
        protocol: "ic7610",
        label: "Icom IC-7610",
        models: "IC-7610",
        defaultBaudRate: 115200,
        baudRates: [9600, 19200, 38400, 57600, 115200],
        hint:
            "IC-7610 menu SET > Connectors > CI-V: CI-V USB Port \"Unlink from [REMOTE]\", " +
            "CI-V USB Baud Rate 115200, CI-V Address 98h, CI-V Transceive ON (the scope data " +
            "need 115200 and \"Unlink\"). Use the first of the two USB serial ports. " +
            "With its own remote page and the spectrum scope of the radio (main receiver).",
        needsCivAddress: true,
        defaultCivAddress: 0x98,
        create: c => new Ic7300Service(c.device, c.baudRate, c.civAddress ?? 0x98, "ic7610"),
    },
    {
        protocol: "ic7600",
        label: "Icom IC-7600",
        models: "IC-7600",
        defaultBaudRate: 19200,
        baudRates: [4800, 9600, 19200],
        hint:
            "IC-7600 menu SET > Others: CI-V Baud Rate 19200 (or Auto), CI-V Address 7Ah, " +
            "CI-V Transceive ON, CI-V USB > REMOTE Transceive Address 00h. " +
            "With its own remote page. The IC-7600 sends no spectrum over CI-V: " +
            "with an SDR (RSP1B) at SHACK-SERVER the page shows its scope and waterfall.",
        needsCivAddress: true,
        defaultCivAddress: 0x7A,
        create: c => new Ic7300Service(c.device, c.baudRate, c.civAddress ?? 0x7A, "ic7600"),
    },
    {
        protocol: "icom",
        label: "Icom CI-V",
        models: "IC-705, IC-9700, IC-7100, …",
        defaultBaudRate: 115200,
        baudRates: [4800, 9600, 19200, 38400, 57600, 115200],
        hint:
            "Transceiver menu: CI-V USB baud rate and CI-V address must match " +
            "(IC-705 default A4, IC-7300 94, IC-7610 98, IC-9700 A2).",
        needsCivAddress: true,
        defaultCivAddress: 0xA4,
        create: c => new IcomService(
            c.device,
            c.baudRate,
            c.civAddress ?? 0xA4,
            c.connection ?? "serial",
            c.host ?? "",
            c.port ?? 50002
        ),
    },

    {
        protocol: "qmx",
        label: "QRP Labs QMX / QMX+",
        models: "QMX, QMX+",
        defaultBaudRate: 115200,
        baudRates: [9600, 19200, 38400, 57600, 115200],
        hint: "USB connection to the QMX (virtual COM port). Band version: Auto detects it from the radio.",
        needsQmxBands: true,
        create: c => new QmxService(c.device, c.baudRate, c.qmxBands ?? "auto"),
    },

    {
        protocol: "hamlib",
        label: "Hamlib - other transceivers",
        models: "Kenwood, Elecraft, Icom, Yaesu, Xiegu, FlexRadio, … (several hundred models)",
        defaultBaudRate: 0,
        baudRates: [0, 4800, 9600, 19200, 38400, 57600, 115200],
        hint:
            "Choose manufacturer and model from the Hamlib list. Leave the baud rate on " +
            "\"model default\" unless you changed the CAT rate on the transceiver. " +
            "To share the transceiver with WSJT-X or a logging program, run one rigctld " +
            "and choose \"Existing rigctld\" here.",
        needsHamlibModel: true,
        supportsNetwork: true,
        defaultNetworkPort: 4532,
        create: c => new HamlibService({
            name: `HAMLIB ${c.name}`,
            model: c.hamlibModel ?? 1,
            device: c.device,
            baudRate: c.baudRate,
            connection: c.connection ?? "serial",
            host: c.host ?? "127.0.0.1",
            port: c.port ?? 4532,
        }),
    },

];


export function getRadioDrivers(): RadioDriverInfo[] {

    return DRIVERS.map(driver => {
        const { create: _create, ...info } = driver;
        return info;
    });

}

export function isKnownProtocol(protocol: string): boolean {

    return DRIVERS.some(d => d.protocol === protocol);

}

export function getRadioDriver(protocol: string): RadioDriverInfo | undefined {

    return getRadioDrivers().find(d => d.protocol === protocol);

}

/* Create the CAT service for a configuration. Throws for unknown protocols. */
export function createRadioService(config: RadioConfig): RadioService {

    const driver = DRIVERS.find(d => d.protocol === config.protocol);

    if (!driver) {
        throw new Error(`Unknown radio protocol: ${config.protocol}`);
    }

    return driver.create(config);

}
