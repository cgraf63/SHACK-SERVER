---
title: SHACK-SERVER
subtitle: User Manual
tagline: Collect – Fuse – Prioritize – Control
author: Christoph Graf, HB9ISO
lang: en
version: "2.0"
---

# About this manual {.unnumbered}

This manual explains how to use SHACK-SERVER from a radio amateur's point of view. Technical details are only given where they matter for operating or troubleshooting.

Installing SHACK-SERVER on your own Raspberry Pi is described in the **installation guide** (`docs/INSTALLATION_EN.md` in the repository). If you have the ready-made image or a ready-made SD card, start with the chapter [Getting started](#getting-started).

The manual is kept on GitHub together with the program and is updated with every new feature. The current version as PDF:
<https://github.com/cgraf63/SHACK-SERVER/releases/tag/manual>

# Basics and overview

## What SHACK-SERVER does

Radio amateurs today get information from many independent sources: DX clusters, DX Summit, HolyCluster, SOTA, POTA, the Reverse Beacon Network, the CAT interface of the transceiver, an SDR, plus logging and contest programs. Each source only shows part of the picture.

SHACK-SERVER collects this data, fuses it, rates it and shows it on one dashboard – in the browser, on any device.

- **DX spots from several sources** (DXSpider clusters, DX Summit, HolyCluster, RBN, SOTA, POTA), fused in a fusion engine: the same spot from several sources counts once and gets more weight.
- **DX score**: the stations you still need are at the top.
- **One click tunes the transceiver** (CAT), with automatic **split** for "UP 2" or "QSX".
- **New – "needed" callsigns**: an alert when a new country or a new band country is spotted – without entering callsigns, also as a push notification on your phone.
- **Logbook** with ADIF import and export, automatic upload to **QRZ.com**, **Club Log** and **LoTW**, and QSOs taken over from **WSJT-X**.
- **DXCC table** and **current DXpeditions**, compared with your own log.
- **Contest console** for several operators with its own contest log and Cabrillo export.
- **Remote control** of the transceiver over the internet, with audio and microphone, for the Yaesu FTDX10, Yaesu FTX-1, Icom IC-7300 / IC-7600 / IC-7610 and RGO ONE; support for the CTR2-MIDI controller.
- **Built-in SDR** (SDRplay RSP1B) with spectrum and waterfall.
- **Antenna rotator** via Hamlib.
- **Audio mixer**: mutes the receivers of the SHACK AUDIO MIXER while a transceiver transmits.
- **Phone app** with a portable log for POTA, SOTA and WWFF.
- **Own DX cluster** (Telnet, port 8000) for other logging programs.
- **Backup** to Dropbox and/or a NAS.

## Hardware and integration concept

SHACK-SERVER was developed for the Raspberry Pi. The goal was a lean, fast system with a professional graphical interface that does not depend on a desktop PC or notebook.

The prototype runs on a Raspberry Pi 4 with 1 GB RAM and a 32 GB SD card; this is the minimum. A Raspberry Pi 4 or 5 with 2 GB RAM or more is recommended, if possible with a small SSD. SHACK-SERVER also runs on a **Raspberry Pi Zero 2 W** (512 MB, Wi-Fi only, one micro-USB port): everything except the SDR, which is hidden there automatically (not enough CPU and USB bandwidth). The image creates a 1 GB swap file at boot there, so that software updates go through.

The idea: the Raspberry Pi sits in the shack and the transceivers are connected to the Pi by USB – not to the PC or notebook. Linux has very stable USB support. The SDRplay RSP1B is connected by USB as well. Nothing has to be installed on the devices you use to operate SHACK-SERVER.

SHACK-SERVER is operated in the browser only: on a PC, notebook, tablet or phone. In the home network `http://` is enough; microphone audio and access from outside need `https://` (see [Access from outside](#access-from-outside)). Several operators can work at the same time, for example in a contest.

The layout is optimized for screens of 1920 × 1080 pixels and more. The phone has its own interface (see [Phone app and portable log](#phone-app-and-portable-log)).

## Software architecture

The server is written in **TypeScript** and runs on **Node.js**. The browser interface consists of HTML, CSS and JavaScript. A small helper program in C connects the SDRplay SDR.

The data is kept in an **SQLite** database. It can be backed up while SHACK-SERVER is running; the built-in backup copies it daily to Dropbox, Google Drive, OneDrive or a NAS (see [Backup](#backup)).

The transceivers are controlled by SHACK-SERVER's own drivers (Yaesu FTDX10, Yaesu FTX-1, RGO ONE, Icom IC-7300 / IC-7600 / IC-7610, Icom CI-V, QRP Labs QMX) and by the **Hamlib** library for about 400 more models.

External services such as QRZ.com, Club Log, LoTW, SOTA, POTA, NOAA and SIDC are integrated so that everything comes together on one dashboard.

The code was developed with the help of ChatGPT and Claude. Technical details of the architecture are in the repository on GitHub.

# Getting started

## With the ready-made image or SD card

1. **Write the image to the SD card** (download only): in the **Raspberry Pi Imager**, choose *Use custom* and select the file `shack-server-…-arm64.img.xz`. In the Imager's settings you can preset Wi-Fi, user and SSH – this is optional. With a ready-made card, skip this step.
2. **Insert the card**, connect the transceiver by USB, switch on. The first start takes 1–2 minutes.
3. **Network:**
   - With a **network cable** or a Wi-Fi entered in the Imager, continue with step 4.
   - Otherwise, after about 1.5 minutes SHACK-SERVER opens the Wi-Fi **SHACK-SERVER-Setup**. Join it with your phone; the setup page opens by itself (otherwise open `http://10.42.0.1`). Choose your home Wi-Fi, enter the password, **Connect**. Then connect the phone to your home Wi-Fi again.
4. In the browser, open **http://shack-server.local:3000**. The [setup assistant](#setup-assistant) appears.

If `shack-server.local` does not open (some Android devices): look up the IP address of the device "shack-server" in your router and open `http://<IP address>:3000`.

About the Wi-Fi later on: the setup Wi-Fi only appears when SHACK-SERVER has no network at all. If a Wi-Fi is already saved, it first waits 10 minutes – after a power cut the router often takes longer to start than the Pi.

## With your own installation

Installing on your own Raspberry Pi (Raspberry Pi OS Lite, 64-bit) is described in the installation guide. The installation script sets everything up and shows the address of the setup assistant at the end.

## Setup assistant

On the first visit, the setup assistant guides you through the basic settings in four steps:

1. **Station** – callsign, name, locator. Country, CQ and ITU zone are derived from the callsign.
2. **Transceiver** – choose the model and the USB port, **Test connection**. If it works, the assistant shows the current frequency.
3. **QRZ.com** – user name and password for callsign lookups (name, locator, picture of the other station). Full data needs a QRZ.com XML subscription.
4. **Done** – with links to the optional features: log uploads, LoTW, backup, notifications and more.

Every step can be skipped. You can open the assistant again at any time with the *setup assistant* link in *Settings → Station* or at `/setup` – for example to change the QRZ.com login.

## Updates

**Settings → Software update** shows whether a new version is available and installs it with one click. Afterwards reload the page in the browser with **Ctrl+F5**. Versions are numbered, e.g. **v1.0.3**: the first two parts are set by a release (v1.0.0, v1.1.0 …), the last one counts every change after it.

# Dashboard

The dashboard is SHACK-SERVER's main page. Station data, propagation, DX and live spots and the active transceiver come together here. The sidebar on the left can be collapsed and expanded with the small arrow.

![Dashboard](../images/screenshots/01-dashboard.jpg)

## Propagation Overview

The propagation display shows the current propagation conditions. The source is NOAA (National Oceanic and Atmospheric Administration, USA).

## SIDC Forecast

Unlike the current NOAA values, the SIDC forecast predicts propagation for the next hours. The source is the Solar Influences Data Analysis Center in Brussels.

## Best Opportunity

Best Opportunity suggests the spot you can work **now** that is most worth it (highest [DX score](#the-dx-score)). Only bands of the active transceiver (for the QMX its band version), your modes and fresh spots count; stations already in the log on that band never. Below it the reason, e.g. *NEW DXCC · NEAR · 3 SOURCES · 2 MIN*. **A click on the tile tunes the transceiver** (like TUNE), a click on the callsign opens the QSO window. Modes and the maximum spot age: *Settings › Best Opportunity*.

## Actual Propagation

Actual Propagation compares the model (NOAA/SIDC) with reality (the number of current DX spots per band):

| Display | Meaning |
|---|---|
| **OPENING** | Model and spots agree: the band is open. |
| **ACTIVE** | Many spots although the model only expects average conditions. |
| **POSSIBLE** | The model looks good, but there is hardly any activity right now. |

## Station and active transceiver

The **Station** area shows the active transceiver with name, CAT status, frequency, mode and power. To the left you choose the active transceiver from the ones set up; only one is active at a time.

If a transceiver with its own remote page is active (FTDX10, FTX-1, IC-7300, IC-7600, IC-7610, RGO ONE), the button with its name opens that page (see [Remote control](#remote-control)).

## Rotator control

![Rotator](images/rotator.jpg){width=25%}

If an antenna rotator is set up, the Station area shows a compass with the current heading and a **STOP** button. A click on the **AZ** value of a spot turns the antenna in that direction. Setting it up is described in the chapter [Antenna rotator](#antenna-rotator).

## Manual QSO / Watch

Manual QSO is for quickly looking up a callsign that does not appear in the live spots – and for logging the QSO right away if you like.

![Manual QSO](images/manual-qso.jpg){width=32%} ![After the QRZ lookup](images/manual-qso-qrz.jpg){width=36%}

When a transceiver is connected via CAT, **band, mode and frequency** follow its values (green **kHz · CAT**). Every change on the transceiver (VFO knob, click on a spot) fills in the values again – also after an own entry. A value typed by hand therefore stays only until the transceiver moves. A click on a spot fills the fields at once, also without CAT.

- **Enter** or **VIEW** looks the call up on QRZ.com: name, country, zones, locator.
- **VIEW** (the "eyes") also opens a window with a map and the QRZ picture.
- **→ QSO** opens the QSO window with this data.

### Call check while typing

A list opens below the field while you type:

- at once the **country** of the prefix with CQ and ITU zone – "SQ2" gives Poland. Country and zones go straight into the form.
- **suggestions**, most likely first:
  - stations **spotted on the air** right now, above all the ones near the transceiver frequency (green **◉ HERE** badge). If you heard "SQ2…" on 14.025 MHz, the station spotted there is at the top.
  - callsigns from your **own log** (`LOG 3×`) and the **watch list**.
  - the **SCP database** (Super Check Partial) with about 180,000 active callsigns from Club Log, updated weekly.
- The typed part may be anywhere in the callsign: "Q2A" finds SQ2ABC. A `?` stands for a character you did not copy: "SQ2?BC".
- **Misheard?** Callsigns with exactly one character different, extra or missing are shown with `≈`. Characters that sound alike in CW or SSB (S/H/5, B/D/6, M/N, P/T …) come first.
- Clicking into the **empty field** shows who is spotted on your frequency right now. **Esc** clears the field and shows this list again; a second Esc closes it.

Arrow keys and **Enter** or a click take a suggestion: callsign, band, mode and frequency are filled in and the QRZ lookup runs.

### Watch list

![Watch alert](images/manual-qso-watch.jpg){width=32%}

**WATCH** or **ADD TO WATCH** puts a callsign on the watch list; there is no limit. As soon as the station is spotted, the dashboard shows an alert, for example "K1ABC DETECTED! 14.030 MHz CW". Optionally a push notification goes to your phone as well (see [Notifications](#notifications)).

## CW decoder and CW encoder

![CW lines at the bottom of the dashboard](images/cw-line.jpg)

The lowest two lines of the dashboard can be used for CW (the live spots show fewer rows instead). They are switched on and off under *Settings › Split & CW › CW line on the dashboard*:

- **CW RX – decoder:** decodes the RX audio of the transceiver (its USB sound card, the same as for the remote audio) on the Raspberry Pi. The algorithm is the one of the T-Embed CW key: Goertzel tone detection with automatic pitch, a tracked noise floor, the dot length follows the speed; for receiver noise also a narrower filter (16 ms), the noise floor from the spectrum and a block against single E and T out of the noise. Pitch and speed are shown; a click on a callsign in the text puts it into Manual QSO. The pitch can also be set fixed (the CW pitch of the transceiver). **STOP / START** at the right of the line stops the decoder (e.g. while working SSB) and starts it again; this applies to the dashboard and the contest console together. After a start of SHACK-SERVER the decoder is on STOP; **START** switches it on.
- **CW TX – encoder:** type the text, **Enter** sends it through the active transceiver, **Esc** / STOP stops. Macros CQ, MY, 5NN, TU; `{CALL}` stands for your own callsign. The speed (WPM) comes from the settings and is set on the transceiver before sending.

| Transceiver | Sending CW text |
|---|---|
| IC-7300, QMX / QMX+ | directly via CAT |
| RGO ONE | directly via CAT (KY, firmware 1.11 or newer) |
| FTDX10, FTX-1 | through keyer memory 5 (written, played and restored afterwards) |
| Hamlib | `send_morse`, if the model supports it |

FTDX10: before CW memories and CW text the internal tuner is checked and started if needed. With an **external tuner**, switch off „Use the internal antenna tuner …“ under *Settings › Split & CW* – then nothing is tuned or checked.

The same two lines are available at the bottom of the **contest console**, switched on separately (*Show the CW decoder / encoder in the contest console*). A click on a callsign in the decoded text puts it into the callsign field there (with call check and dupe display).

## Voice keyer (SSB)

![Voice keyer: eight messages](images/voice-keyer.jpg)

The voice keyer plays recorded messages (CQ, report, TU, your callsign …) into the **USB sound card** of the transceiver, the same path as the remote microphone, and keys the transceiver by CAT (PTT). It works with the FTDX10, FTX-1, IC-7300, IC-7600, IC-7610, RGO ONE and Hamlib, in SSB, AM and FM; it does not transmit in CW.

**Recording** on the page *Voice keyer* (button ✎ at the right of the line, or the link in the settings): each of the 8 messages has a name for its button and these buttons:

- **● REC / ■ STOP**: record with the PC microphone. The browser allows the microphone only on an **HTTPS page** (`https://<Pi>`, see the chapter Network). 30 seconds at most.
- **FILE**: loads an audio file (WAV, MP3, M4A …) recorded elsewhere. This also works without HTTPS.
- **▶ LISTEN**: listen in the browser. **TX** transmits the message as a test. **✕** deletes it.

Silence at the start and end is cut off, and all messages are brought to the same level. Set the TX level once on the transceiver (USB modulation level) so the ALC barely moves. In SSB the transceiver must take its audio from USB, as for the remote microphone.

![Voice keyer line on the dashboard](images/voice-line.jpg)

**Transmitting**: in *Settings › Split & CW* switch on the **VOICE** line on the dashboard and, separately, in the contest console. A click on a message transmits it; a second click or **STOP** stops it. **ONCE / ↻ n s** repeats the message after n seconds of listening (CQ loop), until STOP, another message or 30 minutes. In the contest console **F1–F8** transmit the messages. Safety: PTT is always released at the end of the message, at the latest 3 seconds after its length. While the remote microphone transmits, the voice keyer is locked.

## New – "needed" callsigns

![New – "needed" callsigns](../images/screenshots/needed-alerts.jpg)

Below the watch list are the most recently spotted stations you still need – compared with your own log by DXCC entity: **NEW COUNTRY**, **NEW BAND COUNTRY** and optionally a new band or mode for a station already worked. **NEAR** means a spotter close to your QTH heard the station. A click tunes the transceiver; with the mouse over an entry **VIEW** (details, QRZ) and **LOG** (QSO window) appear. Setting it up: see [Notifications](#notifications).

## DX and live spots

The live spots show the stations currently reported, with frequency, mode, country, distance, bearing, source and score.

![Live spots](images/live-spots.jpg)

- Every column can be **sorted** up and down, the important fields have **filters**: band, mode (multiple choice), country, source.
- **Reset filters** clears all filters, **Get new spots** fetches new spots and keeps the filters.
- **Search** filters while typing: callsign, country, comment, mode, band, frequency or source. Several words must all match, e.g. "ft8 japan" or "3x 40m". **Esc** clears the field.
- Hovering over the flag shows the country.
- **Eyes** (VIEW): a window with a world map, distance and bearing between your QTH and the DX station.
- **Target** (TUNE): sets frequency and mode on the transceiver.
- **Notepad**: opens the QSO window; frequency and mode, plus name and locator from QRZ.com, are filled in.
- **AZ**: turns the rotator towards the station.

![Spot on the map](images/spot-map.jpg)

### Spot information

The coloured dots left of the flag show whether the station, country and band have been worked already. A click on **?** shows the legend.

The **Source** column shows the first source of the spot (RBN or PSK Reporter preferred, otherwise the cluster that reported it first) followed by **+n** for the other sources. Moving the mouse over it – tapping on a phone – shows all sources. The row stays on one line even with many clusters.

![Legend](images/worked-legend.jpg){width=25%}

**POTA** stations are marked with a green triangle, **SOTA** stations with a white one. You can see at once whether it is a park or a summit activation.

![POTA and SOTA markers](images/sota-pota-marker.jpg)

If the spot says "UP 2", "UP 1-3", "DOWN 1", "QSX 14025" or "LSN 14.205", the list shows the **split** as an orange badge next to the frequency (see [Split](#split)). A green **NEAR** means heard close to your QTH.

What makes SHACK-SERVER special: besides the DX clusters it also reads **HolyCluster** and **DX Summit**. The data is fused and enriched in the fusion engine – with country, distance, bearing, zones and SOTA / POTA information, among others.

### The DX score

The score is made of several independent parts:

| Criterion | Condition | Points |
|---|---|---:|
| Worked status: new | station, country and band new | +100 |
| Worked status: country | country known, station/band apparently new | 0 |
| Worked status: station | station worked before | −20 |
| Worked status: country-band | country worked, but new on this band | +60 |
| Worked status: station-band | station worked on this band before | −80 |
| New band for country | country known, but not yet on this band | +60 |
| New station on band | callsign known, but not yet on this band | +30 |
| New station | worked status "new" | +15 |
| Multi-cluster | spot from 2 or more sources | +20 |
| Heard near you | spotter close to your QTH (NEAR) | +15 |
| Confidence | 0–100 % | 0 to +15 |
| Spot age under 60 s | very fresh | +15 |
| Spot age 60–179 s | | +10 |
| Spot age 180–299 s | | +5 |
| Spot age 300 s or more | | 0 |
| Distance over 8000 km | | +15 |
| Distance 5000–8000 km | | +11 |
| Distance 2000–5000 km | | +7 |
| Distance up to 2000 km | | +3 |

# Logging a QSO

A click on the notepad of a spot (or **→ QSO** in Manual QSO) opens the QSO window. Frequency and mode are filled in, QRZ.com supplies name and locator.

![QSO window](images/qso-popup.jpg){width=50%}

Saved QSOs go into the [QSO log](#qso-log) and – if set up – are uploaded to QRZ.com, Club Log and LoTW automatically.

# QSO log

![QSO log](images/qso-log.jpg)

The QSO log holds all QSOs. The table can be sorted by date, time, callsign, name, band, mode, source, frequency, country and more. **Edit** and **Delete** change or remove a QSO.

- **Source** shows where a QSO came from: **Spot** (from the live spots), **Manual** (entered by hand), **ADIF** (imported) or, for example, WSJT-X. The **All sources** selector shows a single source only.
- **QS** / **QR**: QSL card sent / received.

The **Upload** column shows the state of every QSO at QRZ.com (Q), Club Log (C) and LoTW (L): ✓ uploaded, … waiting, ✖ error. Hovering over the mark shows the time or the error message. LoTW confirmations are shown and count in the [DXCC table](#dxcc-table).

## Search

The search field finds QSOs by callsign or country.

## ADIF import and export

**IMPORT ADIF** reads existing log data, for example from a previous logging program. **EXPORT ADIF** creates an ADIF file for other logging programs. POTA, SOTA and WWFF references are included. It exports what the list shows: when the log holds several own callsigns (e.g. HB9ISO and a guest call such as A45/HB9ISO), the **My calls** selection picks one – e.g. the file with the guest QSOs for the club. Source and search filter the export too; the button then shows the count.

## Online logbooks

SHACK-SERVER uploads new QSOs automatically in the background. This is set up under **Settings → Log Uploads**, with one account per own callsign. Portable callsigns (/P, /M, /QRP …) are matched to the account automatically, other forms (for example A61/HB9BC) via aliases.

| Service | What you need |
|---|---|
| **QRZ.com** | API key of the QRZ logbook (QRZ.com → Logbook → Settings) |
| **Club Log** | e-mail and app password of Club Log; the Club Log API key is entered once per installation |
| **LoTW** | callsign certificate (.p12) from TQSL; for confirmations also the LoTW website login |

**Test** checks the credentials. **Upload existing QSOs** queues the existing log as well.

### LoTW (Logbook of the World)

SHACK-SERVER signs the QSOs itself – TQSL is not needed on the Pi.

1. In TQSL on the PC: *Callsign Certificates* → right-click the callsign → *Save the Callsign Certificate File*. This gives a `.p12` file (password optional).
2. *Settings → Log Uploads*: save the logbook account, then **Add certificate (.p12)**. If the file has a password, enter it before choosing the file.
3. Tick **LoTW** and save. New QSOs are uploaded in the background; **Upload existing QSOs** queues the existing log (only QSOs within the certificate's date range).
4. For confirmations, enter the **LoTW website login**. Confirmations are fetched every 6 hours (or with **Fetch confirmations**) and count as confirmed in the DXCC table.

The station location uses the locator from *Settings → Station*, the DXCC number from the certificate and the zones of the country. If a country has several zones, they can be set per account. Not supported yet: US states, counties, Canadian provinces and other subdivisions.

# DXCC table

![DXCC table](../images/screenshots/04-dxcc.jpg)

The DXCC table shows all 340 DXCC entities across the bands 160 m to 6 m: worked or confirmed (QSL or LoTW), for all modes, CW, phone or digital. Filters show, for example, only the missing entities (*Needed*), the ones worked but not yet confirmed, or a single continent.

# Year in review

![Year in review](images/year-review.jpg)

**Year in Review** in the sidebar sums up one year of your log. Pick the year at the top; without a choice the latest year with QSOs is shown.

- **Tiles**: QSOs, different stations, DXCC entities and continents, **new DXCC** (entities you worked for the very first time in that year), active days, confirmation rate and the sum of all distances ("× around the earth").
- **Map**: every station as a dot with a great-circle line from your QTH, coloured by band; the band buttons show one band only. A click on a dot shows callsign, country, band, mode, distance and date. The position comes from the QSO locator, otherwise from the DXCC entity.
- **Charts**: QSOs per month and per hour (UTC, the busiest value in yellow), bands and modes.
- **Lists**: the ten most worked countries, all new DXCC, the farthest QSO and the busiest day.

# When can I work it?

![When to Work](images/when-to-work.jpg)

**When to Work** in the sidebar (or ⏱ in the "needed" list) shows for one country on which band and at which hour (UTC) the path to your QTH is open. Search by callsign, prefix or country name.

- **HEARD NEAR YOU**: SHACK-SERVER learns from every report it sees (DX cluster, RBN skimmers, PSK Reporter). When a spotter within 1500 km hears a station of the country on a band, the path was open in that hour. The colour shows on how many of the last up to 28 days that happened. Learning starts with the update; after a few days the picture becomes meaningful.
- **SUN MODEL**: a rule of thumb from the sun along the path – high bands need daylight in the middle of the path, low bands darkness at both ends, greyline helps. Shown while too few days are collected; below it you see what was really heard so far (**HEARD NEAR YOU SO FAR**). Only hours in which SHACK-SERVER was running count – during the first week as "2 of 3 days" instead of a percentage.
- Above, two strips with day, greyline and night here and there, plus sunrise and sunset. The summary names "Open now", the next window and the best windows. A ✓ at a band means: country already in the log on that band.
- **NEEDED · NEXT 3 HOURS** on the right: countries not in the log yet that were often heard near you at this time of day. A click shows the details.

# DXpeditions

![DXpeditions](../images/screenshots/05-dxpeditions.jpg)

The **DXpeditions** page shows announced DX operations (source: NG3K ADXO), is updated automatically and compared with your log. **QRV NOW** are the running ones, **UPCOMING** the ones to come. If a DXpedition is being spotted right now, one click tunes the transceiver.

# Contest

The contest console is for fast operating during a contest. It contains contest selection, contest session, band statistics, QSO entry and a live band display.

![Contest console](images/contest-console.jpg)

## Contest session

After choosing a contest you create a session, start, pause and end it. The contests themselves are entered in the [Contest Manager](#contest-manager). Several operators can work at the same time at different stations – all via the same address. Sessions and contest QSOs are available in the menu at the top left. Contest QSOs are stored separately from the normal logbook.

## QSO entry

QSO entry contains callsign, name, locator, RST sent and received and the exchange fields. Which exchange fields are needed is set in the contest configuration. If the sent exchange is set to **Serial Number**, SHACK-SERVER fills in the next number itself: the highest number sent in the session plus 1 – across all operators. With **CQ Zone**, **ITU Zone** or **Locator** the value comes from the station (club) callsign and the grid of the contest in the Contest Manager. A click on a spot in the live band display fills in callsign, mode and frequency.

While you type the callsign, the **call check** appears just like on the dashboard: country and zones from the prefix, suggestions from spots, your own log and the SCP database. In addition each suggestion shows the contest status of the session: **DUPE** (red) when the callsign is already logged on the selected band, and in yellow the bands it was already worked on. Take a suggestion with ↑/↓ and Enter or with a click – for a spot also band, mode and frequency, and with CAT the transceiver is tuned to the spot. Enter logs the QSO only when no suggestion is highlighted. The first Esc closes the list, the second clears the entry.

## Live band

The live band display shows the spot activity on the selected band. The labels are spread over several lanes so they do not overlap.

## QSO history and Cabrillo

![Contest QSO history](../images/screenshots/07-contest.jpg)

The QSO history shows all contest QSOs with operator and station. The **Cabrillo export** creates the file to submit to the contest organizer; it only contains the selected contest group.

# Contest Manager

![Contest Manager](images/contest-manager.jpg)

The Contest Manager manages the contests: they are entered here and then selected and started in the contest console. The callsigns taking part in contests are entered here as well.

**Upcoming Contests** (top of the Contest Manager): the contests of the next 60 days – CQ WW, WPX, ARRL DX, IARU HF, WAE, Helvetia, the IARU R1 VHF/UHF contests, DARC contests and more. SHACK-SERVER computes the dates itself from the contest rules (e.g. "CQ WW SSB = last full weekend of October, 00:00 UTC, 48 h") – for every year, without an outside data source. Shown in your local time with UTC start, duration and countdown; a running contest is marked red (**ON AIR**). Filters: **CH**, **EU**, **WORLD**, **VHF**, **NA**. **RULES** opens the announcement, **USE** creates a new contest definition with name, bands, modes and exchange. "check rules" means: date from the usual rule – check the current announcement before the contest.

# Station and transceivers

SHACK-SERVER controls all transceivers through one common interface. That is why the dashboard, the spots and the log work the same with every supported radio.

## Supported radios

| Transceiver | Connection | Status |
|---|---|---|
| Yaesu FTDX10 | USB / CAT, own driver | integrated, with remote page |
| Yaesu FTX-1 | USB / CAT, own driver | integrated, with remote page |
| RGO ONE | USB / CAT, own driver | integrated, with remote page |
| Icom IC-7300, IC-7300MK2 | USB / CI-V, own driver | integrated, with remote page and scope; test on the radio pending |
| Icom IC-7610 | USB / CI-V, own driver | integrated, with remote page and scope (main receiver); test on the radio pending |
| Icom IC-7600 | USB / CI-V, own driver | integrated, with remote page; scope and waterfall from the SDR (RSP1B); test on the radio pending |
| Icom IC-705 and other Icom | USB / CI-V, own driver | prepared, hardware test pending |
| QRP Labs QMX / QMX+ | USB / CAT, own driver | integrated, with remote page; test on the radio pending |
| about 400 more models | Hamlib | integrated |

## Setting up a transceiver

**Settings → Transceivers → + Add Transceiver**:

1. Choose the **transceiver / driver** – an own driver or **Hamlib - other transceivers** with manufacturer and model.
2. Choose the **serial port**. Detected ports are shown with a readable name; on Yaesu radios with two ports the CAT port is marked.
3. **Baud rate** – must match the CAT setting in the transceiver's menu. With Hamlib usually *Model default*.
4. For Icom also the **CI-V address**.
5. **Test connection** – shows the current frequency if it works, otherwise the reason in plain words (radio off, wrong baud rate, port busy …).
6. **Save transceiver** – takes effect at once, no restart needed.

The transceiver reconnects automatically when it is switched on or the USB cable is plugged in again.

## Choosing the active transceiver

The dashboard only shows the active transceiver. It is chosen with the selector to the left of the station card.

## CAT status

The station card shows whether there is a CAT connection. Without a connection, frequency and mode are missing or shown as unknown. First aid: is the transceiver switched on? Is the baud rate right? Is the USB cable plugged in? The [Diagnostics](#diagnostics) page shows details.

## Sharing the transceiver with other programs

A serial port can only be opened by one program at a time. If WSJT-X or a logging program should also control the transceiver, start a shared `rigctld` and choose the connection **Existing rigctld** with the **Hamlib** driver in SHACK-SERVER.

## Split

If the spot says "UP 2", "UP 1-3", "DOWN 1", "QSX 14025", "QSX 025" or "LSN 14.205", **TUNE** sets the receive frequency on VFO A, the transmit frequency on VFO B and switches split on. Tuning a spot without split switches split off again. FT8 and FT4 spots are tuned without split (DXpedition mode in WSJT-X).

Supported: Yaesu FTDX10, Yaesu FTX-1, RGO ONE and all transceivers via Hamlib with split control. Switch it off under *Settings → Split & CW*. *Settings → Split & CW* also sets the **CW sideband**: CW-U or CW-L (Icom: CW or CW-R). It is used for every CW spot and every click on "CW", on all bands.

# Remote control

The remote pages operate the transceiver in the browser – in the shack or over the internet, with receive audio and microphone. Microphone audio only works over `https://` (a browser rule).

## Yaesu FTDX10

![FTDX10, classic view](images/remote-ftdx10.jpg)

The FTDX10 interface is modelled on the radio: VFO A and B, all modes, filters (width, shift), notch, contour, DNR, NB, RF and AF gain, PTT, spectrum and waterfall from the SDR. The CTR2-MIDI controller is supported. You can switch between the classic Yaesu view and a monochrome view.

![FTDX10, monochrome view](images/remote-ftdx10-mono.jpg)

## Yaesu FTX-1

![FTX-1 page](images/remote-ftx1.jpg)

If the FTX-1 is the active transceiver, the **FTX-1** button on the dashboard opens its own page, designed after the radio's display:

- **MAIN** and **SUB** as on the radio; the transmitting side is marked **TRX** in red, the other one **RX** in green.
- S meter, PO, SWR, ALC.
- Tuning knob (drag, mouse wheel or arrow keys; steps from 10 Hz to 25 kHz), PTT (hold the button or the space bar), tuner, split.
- All bands including **2 m, 70 cm** and airband, all modes including C4FM.
- Filters, DSP (DNR, NB, DNF, notch, contour, APF), AF, RF, squelch, ATT, preamp, AGC.
- FM repeater shift, CTCSS and DCS.
- Power (field head 0.5–10 W, with SPA-1 / Optima 5–100 W), mic gain, processor.
- CW speed, break-in, CW memories 1–5, receive audio.

**MEM – memory channels:** **READ CHANNELS** reads channels 1–99 with name, frequency, mode, shift and tone (about 10 seconds). A channel can be recalled on MAIN or SUB; CH ▲/▼ steps through them, QMB stores and recalls. The current setting of MAIN or SUB can be stored in a channel with a name (with a question before overwriting), and channels can be renamed.

The page fits a 1920 × 1080 screen without scrolling.

## Icom IC-7300

![IC-7300 page](images/remote-ic7300.jpg)

If the IC-7300 (or IC-7300MK2) is the active transceiver, the **IC-7300** button on the dashboard opens its own page in the style of the IC-7300 touchscreen:

- **Spectrum and waterfall straight from the IC-7300** over USB – no SDR needed. A click into the spectrum tunes there, the mouse wheel tunes in the set step. CENT/FIX, span (±2.5 kHz to ±500 kHz), reference level and speed as on the radio. The radio only sends scope data while the page is open.
- **Frequency:** the mouse wheel over a digit tunes exactly that digit; a click on the frequency opens the input. Tuning knob (drag or mouse wheel), steps 10 Hz to 10 kHz, arrow keys.
- **Status line** as at the top of the display: RX/TX, P.AMP, ATT, AGC, NB, NR, AN, MN, COMP, VOX, BK-IN, SPLIT, RIT, TUNER, band.
- **Meter:** S, PO, SWR, ALC – a click switches, AUTO shows PO while transmitting.
- **Soft keys** below: BAND, MODE (with DATA, FIL1–3, twin PBT), RX/DSP (P.AMP, ATT, AGC, NB, NR, AN, MN, RF gain, squelch), TX (power, mic gain, compressor, VOX, monitor, tuner), CW (speed, break-in, send text, macros F1–F5), VOICE (voice memories T1–T8), AUDIO.
- **PTT** (hold the button or the space bar), TUNE, SPLIT, A⇄B, A=B, RIT.

Settings on the IC-7300: *SET › Connectors › CI-V*: **CI-V USB Baud Rate** 115200, **CI-V Address** 94h (IC-7300MK2: B6h), **CI-V Transceive** ON, **CI-V USB Echo Back** OFF. In SHACK-SERVER choose the driver **Icom IC-7300 / IC-7300MK2**.

### IC-7610 and IC-7600

The same page exists for the **IC-7610** and the **IC-7600** (button **IC-7610** or **IC-7600** on the dashboard, driver **Icom IC-7610** or **Icom IC-7600**). The title shows the model, the attenuator switches in steps of 6 / 12 / 18 dB, 4 m is not there.

- **IC-7610:** spectrum and waterfall come from the radio (main receiver), as on the IC-7300. On the radio *SET › Connectors › CI-V*: **CI-V USB Port** "Unlink from [REMOTE]", **CI-V USB Baud Rate** 115200 (both needed for the scope data), **CI-V Address** 98h, **CI-V Transceive** ON. Of the two USB serial ports use the first one.
- **IC-7600:** it sends **no scope data over CI-V** (that came with the IC-7300 / IC-7610). With an **SDR (RSP1B)** at SHACK-SERVER the page makes spectrum and waterfall from the SDR: around the transceiver frequency, with span and REF as usual; the SDR follows the transceiver while the page is open (and the DX Hunter waits meanwhile). The SDR needs the antenna too, e.g. through a receive splitter or the transceiver's receive-antenna output, if it has one. Without an SDR the page shows a note, everything else works. On the radio *SET › Others*: **CI-V Baud Rate** 19200 (or Auto), **CI-V Address** 7Ah, **CI-V Transceive** ON.

## QRP Labs QMX / QMX+

![QMX page](images/remote-qmx.jpg)

If a QMX or QMX+ is the active transceiver, the **QMX** button on the dashboard opens its own page in the style of the QMX with the yellow dot-matrix LCD:

- **LCD:** shows the real 2 × 16 characters of the QMX (CAT command `LC`). Tapping left / right tunes one step, swiping or the mouse wheel tunes continuously. Older firmware without `LC`: the LCD is built from frequency, mode and VFO.
- **Meters** in LCD style: S-meter, while transmitting power and SWR.
- **Modes** on one line (LSB, USB, CW, CW-R, AM, FSK, FSK-R), **bands** 160–6 m with band ▲/▼ (band buttons go back to the last frequency on that band).
- **Band version:** only the bands of your radio appear – QMX 80/60/40/30/20 m, QMX 60/40/30/20/17/15 m, QMX 20/17/15/12/11/10 m or QMX+ 160–6 m. **Auto** detects the version from the radio (band number `BN` together with the current band); it can be set fixed right in the band row (or in the transceiver settings). Older firmware (e.g. 1_02) does not report the band number – then the selector lights up yellow and the version has to be chosen once. Commands a firmware does not know are found after connecting and no longer polled.
- **VFO knob** right of the LCD: turn it (drag) or use the mouse wheel. **Tuning** also with ◀ ▶, frequency input in kHz and arrow keys; the step (STEP − / +, 10 Hz – 10 kHz) applies to knob, LCD and arrows and is remembered in the browser.
- **VFO A / B, SPLIT, A=B, A↔B, RIT** with offset ±10 / ±50 Hz.
- **AF gain, RF gain, CW speed** as sliders.
- **CW:** send text (also macros CQ, own callsign, 5NN, TU 73), STOP; below it the line of the QMX **CW decoder**. Noise makes the QMX decoder write lots of single characters; the line therefore shows whole words only and leaves out noise words (single letters except K and R, two characters out of E/T/I/M/N/A, anything with "*").
- **CARRIER:** a carrier while the button is held, at most 15 seconds – for an antenna tuner or an SWR check.

Settings on the QMX: CAT over the virtual COM port (USB), in the system menu **KY compatibility off** (SHACK-SERVER sends CW text in the QMX format `KY text;`). In SHACK-SERVER choose the driver **QRP Labs QMX / QMX+**.

## RGO ONE and others

![RGO ONE](images/remote-rgo.jpg)

The RGO ONE has its own remote page with modes (including DIG), VFO A/B and split, a VFO knob with tuning steps (1 Hz to 1 kHz, mouse, mouse wheel, arrows or CTR2-MIDI), CW speed, break-in, power (0–50 W), bands, preamp, ATT, NB, AGC, tuner (internal ATU, menu 34), RF and mic gain, a meter for S/PWR/ALC/SWR/COMP and RX audio in the browser (AUDIO). RGO firmware 1.11 or newer is needed.

The **SDR** button in the waterfall selects the input of the SDRplay: **ANT** (on an antenna, the SDR follows the band), **IF 9 MHz** (on the IF output of the RGO, the SDR stays on 9 MHz and the picture is converted to the frequency of the RGO) or **IF INV** (the same, mirrored). If the signals are mirrored, choose the other IF setting.

As with Yaesu, the waterfall is not sent over USB; the SDRplay SDR is integrated for this (see [SDR](#sdr-sdrplay-rsp1b)). Other radios with CAT can be added with little effort; for remote operation with audio the radio only needs a USB sound card.

## CTR2-MIDI

The **CTR2-MIDI** controller by Lynovation has a comfortable VFO knob and six buttons. It is **not** connected to the Raspberry Pi but by USB to the computer or tablet that shows the remote page. The browser reads it via WebHID (Chrome or Edge, over `https://`). One step of the knob changes the frequency of the active VFO by 10 Hz.

# SDR (SDRplay RSP1B)

![SDR](images/sdr-rsp1b.jpg)

SHACK-SERVER has its own SDR page for the **SDRplay RSP1B**: spectrum and waterfall, demodulation, peak hold, band overview from 160 m to 70 cm and a scan over the whole range.

On the remote pages the RSP1B serves as a separate SDR for the transceiver's spectrum and waterfall. It is independent of the CAT connection; the transceiver frequency decides which part is shown.

**CONNECT / DISCONNECT:** the RSP1B only runs while it is needed – while running it takes a whole CPU core of the Raspberry Pi. **DISCONNECT** stops it on the server (status at the top right **STOPPED**), **CONNECT** starts it again (**CONNECTED**). It also stops by itself: 60 seconds after the last page was closed, and when the SDR page or a remote page has been in the background for 60 seconds. A running **FULL SCAN** is not interrupted. It starts again by itself the next time the page is opened.

**Listening (LISTEN):** the page plays the receive audio of the SDR in the browser – on the PC, tablet or phone, also over the internet.

| Button | Mode | Filter |
|---|---|---|
| **LSB / USB** | SSB | 1.8 / 2.4 / 2.8 kHz |
| **CW** | CW, 600 Hz tone; the signal is also read as **text** (with WPM) | 250 / 500 Hz / 1 kHz |
| **FM** | narrow FM for 2 m and 70 cm, with **squelch** ON/OFF | 12.5 / 25 kHz |
| **AM** | air band (118–137 MHz), broadcast; the volume follows the modulation, not the signal strength | 6 / 8 kHz |
| **OFF** | no audio | |

- While listening, a **click in the waterfall** picks the receive frequency; the SDR stays put. The yellow bar shows the pass band. In CW the click jumps to the strongest signal nearby.
- **Mouse wheel** or **← →** fine-tune (CW 10 Hz, SSB 50 Hz, FM 6.25 kHz; with Shift ×10). **Shift+click** moves the SDR.
- **Frequency entry** in the tuning bar: `14.025` or `438.65` (MHz), `145500` (kHz), also `7074k` / `438.65M`, then Enter or **GO**. While listening it is the receive frequency (the SDR follows when it lies outside), otherwise the SDR centre.
- The bar below the waterfall shows frequency, mode and, in CW, the decoded text.
- **Repeaters (FM)**: the subtone (CTCSS) is filtered out of the audio and detected. The RX bar shows e.g. "CTCSS 88.5 Hz"; dimmed means "last heard". **Tone squelch** opens the audio only with the chosen subtone.
- **REPEATER**: your own repeater list on the Pi (`data/repeaters.json`, also in the backup).
  - **IMPORT CSV**: a CHIRP export or a table with frequency, offset or input, and subtone. Digital repeaters (DMR, D-STAR …) are skipped.
  - **SAVE**: stores the frequency you listen to with the detected subtone. The offset is set by band (2 m −0.6 MHz, 70 cm −7.6 MHz).
  - **INPUT**: listens on the repeater input, i.e. the station directly; click again = back to the output.
  - **DELETE**: click twice.
  - SHACK-SERVER ships no repeater data.
- There is one receiver for all pages: when a second page listens elsewhere, both follow that frequency.
- While the SDR page listens, the DX Hunter waits.
- Audio needs the SDR program built on the Pi by *Software update* (SDRplay API installed). The page says when an older program is running; then run *Software update* once.

The SDR page is switched on under *Settings → Optional Modules*.

# RBN & Memory

The **Reverse Beacon Network (RBN)** is a worldwide network of receiving stations (skimmers) that listen to the amateur bands around the clock. They decode CW and digital modes, recognise the callsign, measure signal strength (SNR) and speed and report it at once.

![RBN & Memory](images/rbn-memory.jpg)

The **RBN & Memory** page combines both:

- **Transceiver Memory**: five buttons **CW 1–5** play the CW memory channels of the transceiver (Yaesu FTDX10 and FTX-1). Frequency and mode are on the right; the frequency can also be changed here.
- **RBN Spots**: as soon as skimmers report your own callsign, they appear here and on the map (**MAP**). You see at once how well and where your signal is getting out. Typical use: send CQ with a memory button and watch who hears you.

Five tiles at the top sum it up:

| Tile | Content |
|---|---|
| **Heard** | reported callsign, frequency (or bands) and mode |
| **Skimmers** | number of skimmers, below it the number of reports |
| **Best Signal** | best SNR and the skimmer that measured it |
| **Farthest** | farthest skimmer with its distance |
| **Last Report** | time of the last report (UTC) and how long ago it was |

Below them there is **one line per skimmer**: flag and callsign (several reports of the same skimmer as "×2", the best signal counts), **distance** from your QTH, **signal** as a bar with the dB value (green from +20 dB, yellow from +10 dB, otherwise red), **WPM** and **Last** (time of the last report). A click on **DISTANCE**, **SIGNAL** or **LAST** sorts by it; the browser remembers the choice. If you are heard on several bands, each band gets its own table. Hovering over a line shows the number of reports and the frequency of the best signal. Skimmers without a locator have no distance.

The page is switched on under *Settings → Optional Modules*. Independently of it, SHACK-SERVER uses the complete RBN feed for the live spots and for "heard near you".

# DX Hunter

![DX Hunter](images/dx-hunter.jpg)

A spot only tells you that *somebody somewhere* hears a station. The **DX Hunter** (sidebar) checks whether **your** station hears it: switched on, it goes through the spots of the stations you still need – new country, country on a new band, station on a new band (as in *Settings › "needed"*) – on all bands, and listens to each for a moment.

- **CW**: the CW decoder reads along (20 s by default). When the callsign appears, the station is **HEARD** – a proof. A clear tone without the callsign gives **SIGNAL**.
- **SSB**: S-meter and audio level (8 s). Speech clearly above the pauses gives **SIGNAL** – a hint, not a proof.
- FT8, FT4 and other digital modes are skipped (PSK Reporter covers them).

**Listen with TRX or SDR** (buttons at the top left):

- **TRX**: the active transceiver (CAT, USB audio, S-meter; FTDX10, FTX-1, IC-7300, IC-7600, IC-7610, RGO ONE …). It is busy while hunting. As soon as you turn the VFO or click a spot, the hunter pauses for a few minutes and leaves you the frequency. With nothing to check it returns to your frequency and mode. While the beacon monitor or the voice keyer runs, it waits.
- **SDR**: the RSP1B demodulates the spot frequency itself, the **transceiver stays free** for operating. While a page shows the SDR waterfall (SDR page, remote page), the hunter does not move the SDR and waits. DISCONNECT on the SDR page also stops the hunter for a few minutes. The SDR program with audio is built on the Pi by *Software update* (the SDRplay API must be installed).

**CW / SSB** and the band buttons narrow it down (no band selected = all bands), **HUNT / STOP** switches it on and off; the setting survives a restart.

The **radar** shows the needed stations by direction and distance, in the colours of the live spots: white = new country, violet = country on a new band, yellow = station on a new band. A station heard here **blinks green**, a signal without the callsign has a green ring, stations not heard turn pale, NEAR (a spotter near you hears it) is a dashed ring. **NOW HUNTING** shows the station, the time left, the signal trace and the decoded text, **HEARD HERE** the results (click = tune the transceiver). On the dashboard the needed list also shows **HEARD** (blinking) or **SIG**.

# Beacon monitor

The **Beacons** page (sidebar) listens with your own transceiver to the 18 beacons of the **NCDXF / IARU International Beacon Project** on 14.100, 18.110, 21.150, 24.930 and 28.200 MHz – a propagation display from your own reception, no SDR needed. Supported: **Yaesu FTDX10** and **FTX-1** (IC-7300 will follow).

Every beacon sends for 10 seconds: its callsign in CW, then four dashes at **100 W, 10 W, 1 W and 0.1 W**. After 3 minutes all 18 have sent. SHACK-SERVER knows the schedule (exact time of the Pi), so it always knows which beacon is on which band. It measures twice: through the **USB sound card** (tone, exact timing of the dashes) and through the **S-meter** (CAT, absolute strength). Without audio the dashes are counted from the S-meter.

![Beacon monitor](images/beacon-monitor.jpg)

| Control | |
|---|---|
| **ALL BANDS** | the next band every 10 seconds – after 15 minutes every beacon is measured on every band |
| **ONE BAND** | stay on one band – all 18 beacons every 3 minutes |
| **START / STOP** | the transceiver is set to CW and the beacon frequency; STOP restores frequency and mode |

- **Propagation Radar**: a map around your QTH (locator from Settings → Station), beacons by bearing and distance. The colour shows down to which dash a beacon was heard: red 100 W, orange 10 W, yellow 1 W, green 0.1 W. The pointer shows the direction of the beacon you hear right now. **BEST** shows the best band of the last 30 minutes, the band buttons a single band. Mouse-over shows all bands of a beacon.
- **Now Listening**: beacon, band, distance, S-meter, a countdown for the 10 seconds and the live signal trace; below it the result of the last beacon.
- **On the Air**: which beacon is sending on which band right now.
- **Beacons × Bands**: the last result of every beacon on every band (four bars = four dashes); older than 30 minutes = faded.
- **Band Openings**: per band, how many beacons were heard in the last 1–24 hours – you see when a band opens and closes. Measurements are kept for 24 hours; **CLEAR** deletes them.

While the monitor runs, the transceiver is busy. It never transmits, it only listens.

# SOTA and POTA

SOTA and POTA activations are recognised in the spots and marked in the live spots: POTA with a green, SOTA with a white triangle. SOTA spots come from the SOTA cluster, POTA spots from the POTA interface.

If these markers are missing, SHACK-SERVER itself still works; usually the external service is not reachable at the moment. The [Diagnostics](#diagnostics) page shows such problems.

If you activate yourself, use the portable log of the [phone app](#phone-app-and-portable-log).

# Phone app and portable log

On the phone, open the address of your SHACK-SERVER with `/m`, for example `https://shack.example.com/m`, and choose **Add to Home Screen** (iPhone: share menu, Android: browser menu or the *Install* button). Installing it as an app needs `https://`.

The app shows:

- new "needed" callsigns and watch list hits,
- live spots – tap to tune the transceiver, with split,
- the transceiver: band, mode, split off, rotator,
- a quick QSO log.

**Guest operation:** in the LOG tab, switch to **GUEST** – for operating someone else's or a club station without your own transceiver. Enter your callsign as licensed (e.g. `A45/HB9ISO`) or the club call, the station's locator, optionally the **operator** (your own call when operating under the club call) and the **station** name. The profile is stored separately from the portable profile. In guest mode the frequency line at the top and the RADIO tab are hidden (it is not your own radio); tapping a spot does not tune the radio at home but puts call, frequency, band and mode into the log. The QSOs get this call as station callsign (STATION_CALLSIGN) and the note "Guest operation at …". They are uploaded only if *Settings → Log Uploads* has an account for this callsign (LoTW: a separate certificate for the guest call).

**Portable log:** in the LOG tab, switch to **PORTABLE**. Own callsign with /P or /M, locator from the phone's GPS, POTA, SOTA or WWFF reference (and the other station's reference for park-to-park or summit-to-summit), band and mode with one tap, also 2 m and 70 cm.

Without network – on a summit, in a park – the QSOs stay on the phone and are sent automatically as soon as SHACK-SERVER can be reached again, every QSO only once. The references go into the ADIF upload. The counter shows the QSOs of the activation (POTA 10, SOTA 4, WWFF 44).

# Notifications

SHACK-SERVER checks every new spot – also when no browser is open – and sends a push notification to your phone when something matches. It uses the free app **ntfy**.

![Notifications](../images/screenshots/11-settings-notifications.jpg)

## Setting up

1. Install the **ntfy** app (Android or iOS).
2. **Settings → Watch list notifications**: tick *Push notifications*, create a hard-to-guess topic name with **Suggest**, **Save**.
3. In the ntfy app: *Subscribe to topic* with the same topic name (server ntfy.sh).
4. **Send test**.

The **lockout** (default 15 minutes) prevents repeated alerts for the same station, **quiet hours** suppress notifications at night. Under **Link** enter the address of your SHACK-SERVER; tapping the notification opens it.

## Watch list

The bell 🔔 next to each callsign of the watch list switches the push notification for that callsign on or off. Example: `FW3GT DETECTED – 14.001 MHz CW – Wallis & Futuna – via RBN`.

## New – "needed" callsigns

**Settings → New – "needed" callsigns** reports stations you still need – without entering callsigns. They are compared with your log by DXCC entity; the Canary Islands, Asiatic Russia and so on count separately.

- Levels: **NEW COUNTRY**, **NEW BAND COUNTRY**, optionally **NEW BAND** and **NEW MODE** for a station already worked.
- Filters: bands, modes, minimum score, *only when heard in my region*.
- Lockout per country and band: a pileup alerts only once.

## Heard near you

A station counts as **heard near you** (NEAR) when a spotter within the set radius of your QTH (default 1000 km) reported it on this band in the last 15 minutes. Sources are the complete RBN feed, the spotters of the DX clusters and optionally **PSK Reporter** for FT8, FT4 and other digital modes.

# WSJT-X

QSOs logged in **WSJT-X** or **JTDX** are taken into the log automatically and uploaded like all other QSOs.

1. **Settings → WSJT-X**: tick *Receive QSOs from WSJT-X / JTDX*, port (default 2237).
2. In WSJT-X: *Settings → Reporting → UDP Server* = IP address of SHACK-SERVER, port as above, tick *Accept UDP requests*.

If several programs (JTAlert, GridTracker) share the stream, enter the same multicast address in both places, for example 224.0.0.1.

# Antenna rotator

SHACK-SERVER turns the antenna via Hamlib. All controllers known to Hamlib are supported, for example Yaesu GS-232, SPID Rot2Prog, Hy-Gain DCU-1, ERC and K3NG.

1. **Settings → Rotator** → tick **Use a rotator**.
2. **Controller on a serial port**: choose manufacturer, model and port (baud rate usually *Model default*).
   Or **Existing rotctld**: host and port of a `rotctld` that is already running, for example shared with PSTRotator or N1MM.
3. **Test** shows the current antenna heading.
4. **Save**.

The compass then appears on the dashboard. A click on the **AZ** value of a spot turns the antenna; the spot details (VIEW) offer short path and long path.

# Remote audio: the right sound card

The receive audio of the transceiver (remote audio in the browser, CW decoder, beacons, DX Hunter via the TRX) comes from its USB sound card. All Yaesu radios report as "USB Audio CODEC": with two of them on the Pi (e.g. FTDX10 and FTX-1) they are called CODEC and CODEC_1 – and after a reboot the order can change. SHACK-SERVER then listens to the other radio's card and the remote audio stays silent (the remote page shows about "RX AUDIO · −69 dB" at the top).

**Settings → Station → Remote audio** lists every sound card with a capture input. **Test levels** records one second from each and shows the level – the transceiver's card shows a clear level (band noise is enough), the others stay around −70 dB or lower. Select the right card and **Use the selected card**: the card's USB port is stored, so the choice stays right after a reboot. The remote page shows "RX AUDIO · level" at the top.

# Audio mixer

The **SHACK AUDIO MIXER** is a Raspberry Pi of its own that mixes the receive audio of up to four transceivers to speakers and headphones. It has its own short manual (see below). SHACK-SERVER reads via CAT which transceiver is transmitting – for every configured transceiver, not only the active one – and reports it to the mixer. Meanwhile the mixer mutes its receivers, so you do not hear your own signal loudly through the other receivers in the shack (**TX mute**).

## Setting up

The setting is in **Settings → tab Station → Audio mixer**.

1. Tick **Report the transmit state to the audio mixer**.
2. **Mixer address**: `audiomix.local` (default) or the mixer's IP address, e.g. `192.168.1.60`. **Port**: 8080 (the mixer's default).
3. Press **Test**. If the mixer answers, *Connected – channels: …* appears with the channel names from the mixer.
4. Under **Transceiver → channel** choose for every transceiver the mixer channel its receive audio is connected to (1–4, or none). The list shows the names from the mixer. While a transceiver transmits, a red **TX** appears next to its name – that way you can check the assignment.
5. **Save Settings**.

If `audiomix.local` does not work (some routers or Windows PCs do not resolve `.local` names), enter the IP address and give the mixer a fixed address in the router.

The transmit state is reported by the FTDX10, FTX-1, RGO ONE, QMX / QMX+, IC-7300, IC-7600, IC-7610 and transceivers via Hamlib.

## Which channels go quiet

This is set **in the mixer**, per channel in the **EINGÄNGE** (inputs) box under **TX-MUTE**:

| TX-MUTE | The channel goes quiet … |
|---|---|
| **AUS** (off) | never |
| **EIGEN** (own) | when the transceiver of this channel transmits |
| **ALLE** (all, default) | as soon as any transceiver transmits |

**ALLE** is usually right: the transmitting radio mostly mutes its own receiver anyway, but the other receivers in the shack hear your strong signal loudly.

## Timing

- SHACK-SERVER looks at the transmit state ten times per second. How fast a transceiver delivers it depends on its driver; the first 0.2–0.4 s of a transmission may still be audible.
- Every change goes to the mixer at once, otherwise SHACK-SERVER repeats the state every 2 seconds.

## When the mixer cannot be reached

- **Settings → Audio mixer** shows the reason, e.g. *host name not found*, *connection refused (mixer not running?)* or *no answer (timeout)*. The server log reports it once as `AUDIO MIXER: …`.
- SHACK-SERVER carries on normally: CAT, spots and all other functions are not affected. It tries again every 5 seconds; when the mixer is back, the log says *AUDIO MIXER: connected*.
- **No receiver stays muted:** a reported transmission is valid in the mixer for 10 seconds only. Without a new report (SHACK-SERVER off, network down) the mixer releases the mute by itself.
- When you switch the function off or enter another mixer, SHACK-SERVER first tells the previous mixer "nobody transmits".

## Short manual SHACK AUDIO MIXER

Setup, connecting the radios and operating the mixer are described in its own short manual `AUDIO-MIXER_ShortManual_EN.pdf` at <https://github.com/cgraf63/SHACK-SERVER/releases/tag/manual>. The short manual `VOICE-PROC_ShortManual_EN.pdf` for the microphone voice processor is there as well.

# Telnet server / DX cluster on port 8000

On port **8000** SHACK-SERVER is a DX cluster itself and can be used in other logging programs – with all fused spots. Use the IP address or name of SHACK-SERVER, port 8000, and log in with your callsign. No password is needed.

# Network and system

![Network](images/network.jpg)

The **Network** page shows the network and the system state of the Raspberry Pi. For portable use there is a **Wi-Fi scan**: list the available networks and connect to one.

The system actions restart SHACK-SERVER, reboot the Raspberry Pi or shut it down.

## Access from outside

SHACK-SERVER has no login of its own. For access from the internet, therefore never simply forward a port in the router, but use a protected way, for example **Cloudflare Access**: only people you allow get through, after logging in. The installation guide describes the setup. The same applies to the phone app on the road and to microphone audio, which needs `https://`.

# Settings

Open the settings with **Settings** in the sidebar. On the left there are five **tabs** – Station, Spots & DX, Operating, Log, System –, on the right the sections of the chosen tab. **Save Settings** saves all tabs together; the next time the last used tab opens.

| Tab | Section | Content | Chapter |
|---|---|---|---|
| Station | Station | callsign, name, locator, club; link to the setup assistant (also for the QRZ.com login) | [Getting started](#getting-started) |
| Station | Transceivers | set up, test and activate transceivers | [Station and transceivers](#station-and-transceivers) |
| Station | Rotator | antenna rotator | [Antenna rotator](#antenna-rotator) |
| Station | Audio mixer | mute the receivers of the SHACK AUDIO MIXER while transmitting | [Audio mixer](#audio-mixer) |
| Spots & DX | DX Sources | switch DX clusters (DXSpider), DX Summit and HolyCluster on and off, add your own clusters | [DX and live spots](#dx-and-live-spots) |
| Spots & DX | Watch list notifications | push notifications, lockout, quiet hours | [Notifications](#notifications) |
| Spots & DX | New – "needed" callsigns | alerts for new countries and bands, heard near you | [Notifications](#notifications) |
| Spots & DX | Best Opportunity | modes and maximum spot age for the tile at the top of the dashboard | [Best Opportunity](#best-opportunity) |
| Operating | WSJT-X | take over QSOs from WSJT-X / JTDX | [WSJT-X](#wsjt-x) |
| Operating | Split & CW | automatic split, CW sideband (CW-U / CW-L), internal tuner, CW lines (decoder / encoder), CW speed | [Split](#split) |
| Log | Log Uploads | QRZ.com, Club Log, LoTW per callsign | [Online logbooks](#online-logbooks) |
| System | Backup | daily backup to Dropbox / NAS | [Backup](#backup) |
| System | Software update | install a new version | [Updates](#updates) |
| System | Optional Modules | RBN & Memory, SDR | [RBN & Memory](#rbn-memory), [SDR](#sdr-sdrplay-rsp1b) |

Credentials (passwords, API keys) stay on SHACK-SERVER and are never sent back to the browser. An empty password field means: the saved password is kept.

# Backup

**Settings → Backup** saves the QSO and contest log, the settings and the transceivers once a day at the set time. How many backups are kept can be set.

- **Dropbox, Google Drive, OneDrive …** via *rclone*. The target is set up once on the Pi (see the installation guide), then enter for example `dropbox:SHACK-SERVER` in the settings and press **Test**.
- **NAS (SMB)**: address, share, folder, user and password of the NAS. **Test** checks the access.

**Backup now** saves at once. The last three backups are also kept on the Pi. Restoring is described in the installation guide.

# Data import and export

**ADIF** is the main exchange format for log data. Import takes existing QSOs into SHACK-SERVER, export makes them available to other logging programs (see [QSO log](#qso-log)).

**Cabrillo** is used for contest logs and only contains the selected contest group (see [Contest](#contest)).

# Diagnostics

![Diagnostics](images/diagnostics.jpg)

The **Diagnostics** page shows the state of SHACK-SERVER: connections to the DX clusters, CAT, problems with external services (SOTA, POTA, QRZ.com, uploads) and callsigns that QRZ.com has no entry for. **Run System Check** starts a fresh check.

![System check](images/diagnostics-check.jpg)

# Band plan

**Bandplan** in the sidebar shows the band plans from 160 m to 70 cm.

![Band plan](images/bandplan.jpg)

# Appendix

## Terms

| Term | Meaning |
|---|---|
| ADIF | Amateur Data Interchange Format – exchange format for log data |
| Cabrillo | standard format for contest logs |
| CAT | Computer Aided Transceiver – control of a transceiver by software |
| CI-V | Icom's control protocol |
| Club Log | online logbook and DXCC analysis |
| DXCC | DX Century Club – list of the 340 DXCC entities |
| Hamlib | library to control transceivers and rotators |
| LoTW | ARRL Logbook of the World – electronic QSL confirmation |
| NOAA | National Oceanic and Atmospheric Administration, USA |
| ntfy | free service for push notifications to the phone |
| POTA | Parks on the Air |
| PSK Reporter | network of receiving stations for digital modes |
| QRZ.com | callsign database and online logbook |
| RBN | Reverse Beacon Network |
| SCP | Super Check Partial – list of active callsigns |
| SIDC | Solar Influences Data Analysis Center, Brussels |
| SOTA | Summits on the Air |
| WWFF | World Wide Flora and Fauna |

## Addresses and ports

| Address / port | Purpose |
|---|---|
| `http://shack-server.local:3000` | web interface in the home network (ready-made image) |
| `/setup` | setup assistant |
| `/m` | phone app |
| `/ftx1` | Yaesu FTX-1 remote page |
| Port 3000 | web interface (HTTP) |
| Port 443 | web interface via HTTPS (with Caddy, optional) |
| Port 8000 | own DX cluster (Telnet) |
| UDP 2237 | QSOs from WSJT-X / JTDX |
| `http://audiomix.local:8080` | SHACK AUDIO MIXER (own Pi), transmit state to `/api/tx` |
