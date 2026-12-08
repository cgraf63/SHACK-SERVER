---
title: VOICE PROC
subtitle: Short manual
tagline: Microphone speech processor for SSB
author: Christoph Graf, HB9ISO
lang: en
version: "0.1"
---

# About this short manual {.unnumbered}

**VOICE PROC** is a speech processor for the SSB microphone: noise gate, equalizer, compressor, de-esser and limiter, with spectrum and level meters in the browser. It runs **standalone** on a Raspberry Pi Zero 2 W (or Pi 3/4/5) and needs neither a PC nor SHACK-SERVER.

Software and technical details: <https://github.com/cgraf63/MIC-VOICE-PROCESSOR>. The latest version of this short manual: <https://github.com/cgraf63/SHACK-SERVER/releases/tag/manual>.

![The interface: spectrum with EQ curve, levels and compressor gain reduction, module cards, chain at the bottom](images/voiceproc-ui.jpg)

# Setup

## Signal path

```
Microphone ──XLR──> USB interface, mic in (e.g. Scarlett Solo)
           ──USB──> Pi Zero 2 W (gate, EQ, compressor, de-esser, limiter)
           ──USB──> USB interface, line out
           ───────> attenuator ≈ −34 dB ──> transceiver MIC jack
```

- The microphone plugs into the **USB interface**, e.g. a Focusrite Scarlett Solo. The Pi runs the chain and plays the result through the line output of the same interface.
- An **attenuator** brings the line level down to microphone level: 4.7 kΩ in series, 100 Ω to ground (≈ −34 dB). From there through your existing adapter into the **transceiver's MIC jack**.
- **PTT** stays as it is (foot switch or button directly on the transceiver). The Pi has no connection to the transceiver; the transceiver's USB port stays free for the PC.
- **Emergency bypass**: plug the microphone straight into the adapter. In the interface, **BYPASS** switches off all processing (same latency, no click).

## Hardware

- **Raspberry Pi Zero 2 W** (no screen, operated by browser). Pi 3/4/5 work too.
- **Focusrite Scarlett Solo** or another USB interface with a microphone input and a line output. On the Scarlett: **Direct Monitor OFF, 48V OFF, Air OFF** (48V only for condenser microphones).
- Attenuator as above; optionally a 1:1 isolation transformer against hum, ferrites on all cables.

On the **Scarlett Solo 4th gen** the XLR input is channel 2 (default), on the 3rd gen channel 1 (setting in `/etc/default/voiceproc`).

## First start

1. Write the image `voiceproc-<version>-arm64.img.xz` (GitHub releases) to an SD card with the **Raspberry Pi Imager** (*Use custom*, no customisation needed).
2. Insert the card, connect the interface by USB, power up the Pi. The first start takes 1–2 minutes.
3. After about 1.5 minutes the Wi-Fi network **VOICEPROC-Setup** appears: connect with your phone, pick your own Wi-Fi on the setup page (otherwise `http://10.42.0.1`) and enter the password. The Zero 2 W supports **2.4 GHz only**.
4. Open **http://voiceproc.local:8080/** in the browser.

Without a reachable Wi-Fi (portable, field day) the hotspot stays open and processing still runs; the interface is then at `http://10.42.0.1:8080/`. For troubleshooting without a screen, the Wi-Fi setup writes `voiceproc-log.txt` to the boot partition.

# The chain

The **CHAIN** row at the bottom shows the order: **MIC → GATE → EQ → COMP → DE-ESS → LIMIT → transceiver**. Each module can be switched off on its own with **ACTIVE / OFF** in its card.

## Noise gate

Closes in speech pauses so fan and room noise is not pulled up by the compressor.

| Control | Start | Meaning |
|---|---|---|
| THRESHOLD | −45 dB | below this the gate closes |
| RANGE | 25 dB | how much it attenuates (not fully shut – sounds more natural) |
| ATTACK | 1 ms | opening |
| HOLD | 150 ms | stays open this long after the last word |
| RELEASE | 200 ms | closing |

Set THRESHOLD so the **GATE** readout shows **OPEN** while you speak and **CLOSED** in pauses. If word endings are cut off: lower THRESHOLD or lengthen HOLD.

## Equalizer

Five points: **HPF** (high-pass), **LOW**, **MID**, **PRES** (presence) and **LPF** (low-pass).

- **Drag** the points in the **SPECTRUM** with the mouse: left/right = frequency, up/down = boost or cut (for LOW, MID, PRES).
- The **mouse wheel** over a point changes its Q (width).
- In the **EQUALIZER** card, fine-tune the selected point with sliders.
- The range outside 300–2700 Hz is shaded: the SSB transmitter does not pass it anyway.

Starting values: HPF 120 Hz · LOW 250 Hz −4 dB · MID 1 kHz 0 dB · PRES 2 kHz +3.5 dB · LPF 2.9 kHz. Less bass puts more power into intelligibility; presence around 2 kHz makes the voice cut through.

**PRE / POST / BOTH** selects whether the spectrum shows the signal before or after processing (or both).

## Compressor

Lifts quiet syllables and keeps the volume even – more average power at the same peak power.

| Control | Start | Meaning |
|---|---|---|
| THRESHOLD | −26 dB | compression starts here |
| RATIO | 4:1 | how strongly |
| ATTACK | 5 ms | reaction to syllable onsets |
| RELEASE | 100 ms | recovery |
| MAKEUP | +8 dB | makes up for the reduction |

Aim: the **dB COMP GR** ring in **PROCESSING** shows **6–10 dB** during normal speech. More sounds squashed and pulls up background noise; above 12 dB the ring turns yellow.

## De-esser

Reduces sharp S and hissing sounds that otherwise stick out after EQ and compressor. **FREQUENCY** (start 3 kHz, marked **DS** in the spectrum), **THRESHOLD** (−32 dB), **MAX REDUCTION** (4 dB). Readout **DE-ESS**: **IDLE** or the current reduction.

## Limiter

The last stage keeps the output safely below **−1 dBFS** so the interface never clips. The **LIMITER** readout shows **OK** or **LIMITING**. Constant LIMITING means: turn down the compressor's MAKEUP.

# Presets

The presets **DX**, **RAGCHEW** and **CONTEST** are at the top right. A click loads a preset; **SAVE** stores the current settings in the selected preset (on the Pi, kept across restarts).

| Preset | Compressor | EQ | Sound |
|---|---|---|---|
| **DX** | −30 dB · 6:1 · 3/80 ms · +11 dB | HPF 150 · LOW 300 Hz −5 · PRES 2.2 kHz +5 · LPF 2.7 kHz | dense and punchy for weak signals and pile-ups |
| **RAGCHEW** | −22 dB · 3:1 · 8/140 ms · +6 dB | HPF 100 · LOW 250 Hz −2 · PRES 2 kHz +2 · LPF 2.9 kHz | natural and pleasant for long QSOs |
| **CONTEST** | −34 dB · 8:1 · 2/60 ms · +14 dB | HPF 200 · LOW 350 Hz −6 · MID 1.2 kHz +1 · PRES 2.3 kHz +6 · LPF 2.6 kHz | maximum density, for short overs only |

The presets are starting points: adapt them to your voice and microphone and store them with **SAVE**.

# Setting the levels

The order matters – from front to back:

1. **On the transceiver**, **switch off** the internal speech processor and the microphone EQ. Otherwise you compress twice.
2. **Gain on the Scarlett**: speak normally into the microphone and set the gain knob so its ring stays green and only flashes yellow on loud syllables. In the interface, **INPUT** then shows about −20 to −10 dBFS; red (above −3 dBFS) is too much.
3. **Gate**: set THRESHOLD so it closes in pauses (see above).
4. **Compressor**: set THRESHOLD so **dB COMP GR** shows 6–10 dB while speaking. Set MAKEUP so **OUTPUT** sits at −6 to −3 dBFS and the **LIMITER** only rarely shows LIMITING.
5. **Scarlett output**: set the **OUTPUT** knob on the Scarlett once (about the middle) and leave it.
6. **Microphone gain on the transceiver** (*MIC GAIN* on the FTDX10): in SSB, meter on **ALC**, speak into a dummy load or on a free frequency. Set MIC GAIN so the **ALC moves only slightly** – roughly within the lower third of the ALC range. Full ALC means overdrive and splatter, even if the power meter looks good.
7. Cross-check: a report from a nearby station or a WebSDR; compare BYPASS on and off.

Changing settings on the Pi (e.g. another preset) hardly changes the output level, because MAKEUP and limiter hold it. Still, glance at the ALC after switching presets.

# Troubleshooting

| Symptom | Cause / remedy |
|---|---|
| **KEIN AUDIO** shown (no audio) | interface not connected or wrong input channel (Scarlett 4th gen: channel 2) |
| You hear yourself twice / with an echo in the headphones | switch off **Direct Monitor** on the Scarlett |
| Hum | ground loop: isolation transformer in the output, ferrites, Pi and transceiver on the same power strip |
| RF in the audio (hum only on transmit) | ferrites on microphone, USB and output cables; build the attenuator shielded |
| Sounds squashed, background noise loud | compressor too strong: raise THRESHOLD or lower RATIO (aim 6–10 dB GR) |
| Word endings cut off | gate: lower THRESHOLD, longer HOLD |
| ALC goes to full scale | turn down MIC GAIN on the transceiver, do not change the Pi's output |
| `voiceproc.local` does not work | look up the IP address in the router; the Zero 2 W needs a 2.4 GHz Wi-Fi |
| Clicks / dropouts (xruns) | increase the block size in `/etc/default/voiceproc` |

**Service access (SSH)**: SSH is off. Put a text file `voiceproc-access.txt` containing `user=admin` and `password=…` on the boot partition; at the next start the Pi creates the user and enables SSH (`ssh admin@voiceproc.local`).
