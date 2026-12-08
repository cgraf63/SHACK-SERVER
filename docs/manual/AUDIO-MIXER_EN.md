---
title: SHACK AUDIO MIXER
subtitle: Short manual
tagline: Four receivers – one pair of headphones
author: Christoph Graf, HB9ISO
lang: en
version: "0.1"
---

# About this short manual {.unnumbered}

The **SHACK AUDIO MIXER** mixes the receive audio of up to four radios onto speakers and headphones. It runs on its own Raspberry Pi with a Behringer UMC404HD and is part of the SHACK-SERVER family. You operate it in the browser. The interface is labelled in German; this manual gives the original labels with their English meaning.

This short manual covers setup, wiring and operation. Software and technical details: <https://github.com/cgraf63/4Channel-SDR-Audiomixer>. The latest version of this short manual: <https://github.com/cgraf63/SHACK-SERVER/releases/tag/manual>.

![The interface: four channel strips and master, spectrum, inputs, bandpass / notch / AGC of the selected channel](images/audiomix-ui.jpg)

# Setup

## Hardware

- **Raspberry Pi 4** (a Pi 5 works too; a Zero 2 W runs with a larger block size)
- **Behringer UMC404HD**: 4 line inputs, 4 outputs, 48 kHz, connected to the Pi by USB
- one **1:1 audio transformer** (600 Ω : 600 Ω) per analog input, as isolation against ground loops
- ferrites on all cables

Settings on the UMC404HD:

- Turn the **MIX** knob fully to **PLAYBACK**. Otherwise you also hear the inputs directly and unfiltered.
- Inputs 1 and 2: set the **LINE/INST** switch to **LINE**.
- Set the input gain knobs so the peaks in the interface (**EINGÄNGE** panel = inputs) sit around −18 dBFS and never turn red.
- Speakers on outputs **1/2**, headphones on **3/4**. Check which outputs the UMC404HD's headphone jack plays; if it plays 1/2, connect a separate headphone amplifier to 3/4.

## Up to four channels

Each of the four channels gets its audio in one of two ways:

**Analog through an isolation transformer** on an input of the UMC404HD. Tap an output with a fixed level (DATA OUT, ACC) or the headphone or speaker output. The transformer's secondary goes balanced to tip/ring of the 6.3 mm jack. With headphone or speaker outputs, set the radio's volume control once and leave it; the mixer's AGC evens out smaller differences.

| Channel | Example | Tap |
|---|---|---|
| 1 | FTDX10 | DATA OUT, pin 5 of the RTTY/DATA jack (fixed level) |
| 2 | RGO ONE | ACC1 or external speaker output |
| 3 | FTX-1 | fixed-level jack, otherwise headphones |
| 4 | QMX+ | headphones |

**Through the radio's USB sound card**, plugged directly into the Pi. This saves the transformer. The mixer compensates for the radio's own clock (speed ±0.5 %, inaudible); the device must support 48 kHz, which is usual for radios.

> **Important:** a USB audio device can only be used by *one* computer at a time. When the radio's USB sound card is plugged into the mixer's Pi, it is **no longer available to WSJT-X on the PC**. For radios you use on the PC for FT8 and the like, choose the analog path.

The mixer only listens: it has no connection to PTT or CAT. The microphone stays separate on purpose (see the **VOICE PROC** short manual).

## First start

1. Write the image `audiomix-<version>-arm64.img.xz` (GitHub releases) to an SD card with the **Raspberry Pi Imager** (*Use custom*, no customisation needed).
2. Insert the card, connect the UMC404HD by USB, power up the Pi. The first start takes 1–2 minutes.
3. **With a network cable**, continue with step 4. **Without a cable**, the Wi-Fi network **AUDIOMIX-Setup** appears after about 1.5 minutes: connect with your phone, pick your own Wi-Fi on the setup page (otherwise `http://10.42.0.1`) and enter the password.
4. Open **http://audiomix.local:8080/** in the browser.

Without a reachable Wi-Fi (field day) the hotspot stays open and the mixer still runs; the interface is then at `http://10.42.0.1:8080/`. For troubleshooting without a screen, the Wi-Fi setup writes `audiomix-log.txt` to the SD card's boot partition.

# Channel setup

**SETUP** at the top right, or a double-click on a channel name, opens the setup. Per channel:

- **NAME** (up to 12 characters) – shown everywhere in the interface
- **FARBE** (colour) – Lime, Petrol, Orange or Pink; channel strip, input row and spectrum use this colour
- **QUELLE** (source) – an input of the UMC404HD or a USB audio device with channel selection. The status shows whether the source is running. **GERÄTE NEU SUCHEN** (rescan devices) after plugging in a device.

USB devices are stored by name; the assignment survives a restart or re-plugging. If a USB device is unplugged, only its channel goes quiet.

# Operation

## Channel strips

The four channel strips are at the top. Clicking a strip selects it for the large spectrum and the detail cards below.

| Element | Function |
|---|---|
| **SSB / CW / DIGI** | preset for bandpass and AGC timing: SSB 250–2800 Hz, CW 450–950 Hz, DIGI 100–3200 Hz |
| **VOL** (fader) | volume −∞ to +10 dB. Double-click = 0 dB, mouse wheel = 0.5 dB steps. Next to it: level, AGC gain and input level |
| **PAN** | position in the stereo image. Starting values L60 · L20 · R20 · R60, so the radios separate spatially in the headphones |
| **MUTE** | channel muted |
| **SOLO** | as soon as one channel is on SOLO, you only hear the solo channels |
| **AGC** | automatic level control on/off (settings in the AGC card below) |
| **TX** | lights up while this channel's radio transmits (reported by SHACK-SERVER) |

Fader, mute and pan are faded smoothly per audio block – nothing clicks. The Pi stores all settings 3 seconds after the last change.

## Spectrum with bandpass and notch

The large **SPECTRUM** shows the selected channel from 0 to 4 kHz: **IN** before the filter, **FILTER** after it, **BOTH** both, plus the filter curve.

- **Bandpass**: drag the **LO** and **HI** edges; dragging the middle shifts the passband; the mouse wheel changes the width. High-pass and low-pass are steep (48 dB/octave).
- **Notch**: **double-click on a whistle** to place the notch. In the **NOTCH** card, fine-tune **FREQUENZ** (frequency, 100–3900 Hz) and **GÜTE Q** (1–40; high Q = narrow notch).

The cards below show **BANDPASS** (VOREINSTELLUNG = preset, UNTERE / OBERE GRENZE = lower / upper edge), **NOTCH** and **AGC** for the selected channel:

- **ZIELPEGEL** (target level) – the level the AGC aims for
- **MAX. VERSTÄRKUNG** (max. gain) – it does not boost more than this
- **SCHWELLE** (threshold) – below this the gain holds, so noise is not pulled up in transmission pauses
- **REGELZEIT** (timing) – **FAST** (150 ms, for CW/DIGI) or **SLOW** (800 ms, for SSB)

## Master

In the **MASTER** panel at the top right:

- separate faders for **SPEAKER** (outputs 1/2) and **PHONES** (3/4)
- **SPK** and **PHONES** switch the respective output on and off
- **MONO** mixes both sides together (e.g. for a single speaker)
- **LIMIT** lights up when the limiter acts: it keeps the outputs below −1 dBFS and protects ears and speakers

**MUTE ALL** at the top right mutes everything.

## Inputs: trim and TX-MUTE

The **EINGÄNGE** panel (inputs) shows the input level per channel.

- **TRIM** (±20 dB) balances the inputs against each other – once the UMC404HD's gain knobs are roughly right (peaks around −18 dBFS).
- **TX-MUTE** sets when the channel goes quiet during transmit:

| TX-MUTE | The channel goes quiet … |
|---|---|
| **AUS** (off) | never |
| **EIGEN** (own) | when this channel's radio transmits |
| **ALLE** (all, default) | as soon as any radio transmits |

**ALLE** is usually right: the transmitting radio usually mutes its own receiver, but the other receivers in the shack hear your own strong signal loudly.

# Muting on transmit with SHACK-SERVER

The transmit state comes from **SHACK-SERVER**. It follows by CAT which of the configured radios is transmitting. Set it up in SHACK-SERVER under **Settings → Station → Audio mixer**:

1. Tick **Report the transmit state to the audio mixer**.
2. **Mixer address** `audiomix.local` (or the mixer's IP address), **Port** 8080, **Test**.
3. Choose the mixer channel for each transceiver, **Save Settings**.

Only SHACK-SERVER needs to know the mixer; the mixer just waits for messages. The first 0.2–0.4 s of a transmission may still be audible. If messages stop for 10 seconds (SHACK-SERVER off, network down), the mixer lifts the mute by itself – a receiver never stays stuck muted.

To test without a radio: click **TX** on a channel strip or open `http://audiomix.local:8080/api/tx?ch=1&on=1` in the browser.

# Troubleshooting

| Symptom | Cause / remedy |
|---|---|
| **KEIN AUDIO** shown (no audio) | UMC404HD not connected or without power. The Pi rescans every 5 seconds. |
| You hear the inputs twice, unfiltered | **MIX** knob on the UMC404HD not fully on PLAYBACK |
| Hum | transformer missing or bypassed, ground loop via USB/power supply; add ferrites |
| Input red / distorted | turn down the UMC404HD's gain knob (peaks ≈ −18 dBFS), then TRIM |
| Channel with a USB source silent | device unplugged or not detected: **SETUP → GERÄTE NEU SUCHEN** |
| WSJT-X does not find the radio's sound card | it is plugged into the mixer's Pi – use the analog path for this radio |
| `audiomix.local` does not work | look up the mixer's IP address in the router and give it a fixed address |
| No muting on transmit | in SHACK-SERVER, check status and channel mapping under **Settings → Audio mixer**; the channel's TX-MUTE must not be AUS |

**Service access (SSH)**: SSH is off. Put a text file `audiomix-access.txt` containing `user=admin` and `password=…` on the boot partition; at the next start the Pi creates the user and enables SSH (`ssh admin@audiomix.local`).

