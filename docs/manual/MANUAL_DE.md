---
title: SHACK-SERVER
subtitle: Benutzerhandbuch
tagline: Collect – Fuse – Prioritize – Control
author: Christoph Graf, HB9ISO
lang: de
version: "2.0"
---

# Über dieses Handbuch {.unnumbered}

Dieses Handbuch erklärt die Bedienung des SHACK-SERVER aus Sicht eines Funkamateurs. Technische Details stehen nur dort, wo sie für die Nutzung oder die Fehlersuche wichtig sind.

Die Installation auf einem eigenen Raspberry Pi beschreibt die **Installationsanleitung** (`docs/INSTALLATION_DE.md` im Repository). Wer das fertige Image oder eine fertige SD-Karte hat, beginnt mit dem Kapitel [Erste Schritte](#erste-schritte).

Das Handbuch liegt zusammen mit dem Programm auf GitHub und wird mit jeder neuen Funktion nachgeführt. Die aktuelle Fassung als PDF:
<https://github.com/cgraf63/SHACK-SERVER/releases/tag/manual>

# Grundlagen und Übersicht

## Was SHACK-SERVER macht

Moderne Funkamateure bekommen Informationen aus vielen unabhängigen Quellen: DX-Cluster, DX Summit, HolyCluster, SOTA, POTA, Reverse Beacon Network, CAT-Schnittstelle des Transceivers, SDR, dazu Logbuch- und Contest-Programme. Jede Quelle liefert nur einen Ausschnitt.

SHACK-SERVER sammelt diese Daten, führt sie zusammen, bewertet sie und zeigt sie auf einem Dashboard – im Browser, von jedem Gerät aus.

- **DX-Spots aus mehreren Quellen** (DXSpider-Cluster, DX Summit, HolyCluster, RBN, SOTA, POTA), zusammengeführt in einer Fusion Engine: Derselbe Spot aus mehreren Quellen zählt einmal und bekommt mehr Gewicht.
- **DX-Score**: Die Stationen, die man noch braucht, stehen oben.
- **Ein Klick stimmt den Transceiver ab** (CAT), mit automatischem **Split** bei „UP 2“ oder „QSX“.
- **New – "needed" Callsigns**: Meldung, wenn ein neues Land oder ein neues Band-Land gespottet wird – ohne Rufzeichen einzutragen, auch als Push-Nachricht aufs Handy.
- **Logbuch** mit ADIF-Import und -Export, automatischem Upload zu **QRZ.com**, **Club Log** und **LoTW** sowie Übernahme der QSOs aus **WSJT-X**.
- **DXCC-Tabelle** und **aktuelle DXpeditionen**, verglichen mit dem eigenen Log.
- **Contest-Konsole** für mehrere Operatoren mit eigenem Contest-Log und Cabrillo-Export.
- **Fernsteuerung** des Transceivers über das Internet, mit Audio und Mikrofon, für Yaesu FTDX10, Yaesu FTX-1, Icom IC-7300 / IC-7600 / IC-7610 und RGO ONE; Unterstützung des CTR2-MIDI-Bedienteils.
- **Eingebautes SDR** (SDRplay RSP1B) mit Spektrum und Wasserfall.
- **Antennenrotor** über Hamlib.
- **Audio-Mixer**: schaltet die Empfänger des SHACK AUDIO MIXER stumm, solange ein Transceiver sendet.
- **Handy-App** mit Portabel-Log für POTA, SOTA und WWFF.
- **Eigener DX-Cluster** (Telnet, Port 8000) für andere Logprogramme.
- **Backup** nach Dropbox und/oder auf ein NAS.

## Hardware und Integrationskonzept

SHACK-SERVER wurde für den Raspberry Pi entwickelt. Ziel war ein schlankes, schnelles System mit einer professionellen grafischen Oberfläche, unabhängig von Desktop-PC und Notebook.

Der Prototyp läuft auf einem Raspberry Pi 4 mit 1 GB RAM und einer 32-GB-SD-Karte; das ist die Minimalkonfiguration. Empfohlen wird ein Raspberry Pi 4 oder 5 mit 2 GB RAM oder mehr und, wenn möglich, eine kleine SSD. SHACK-SERVER läuft auch auf einem **Raspberry Pi Zero 2 W** (512 MB, nur WLAN, ein Micro-USB-Anschluss): alles ausser dem SDR, das dort automatisch ausgeblendet wird (zu wenig Rechenleistung und USB-Bandbreite). Das Image legt dort beim Start eine Auslagerungsdatei von 1 GB an, damit Software-Updates durchlaufen.

Die Idee: Der Raspberry Pi steht im Shack, die Funkgeräte hängen per USB am Pi – nicht am PC oder Notebook. Linux hat eine sehr stabile USB-Unterstützung. Ebenfalls per USB wird der SDRplay RSP1B angeschlossen. Auf den Geräten, mit denen man SHACK-SERVER bedient, muss nichts installiert werden.

Bedient wird SHACK-SERVER ausschliesslich im Browser: am PC, Notebook, Tablet oder Handy. Im Heimnetz genügt `http://`, für Mikrofon-Audio und den Zugriff von unterwegs braucht es `https://` (siehe [Zugriff von unterwegs](#zugriff-von-unterwegs)). Mehrere Operatoren können gleichzeitig arbeiten, zum Beispiel in einem Contest.

Die Darstellung ist für Bildschirme ab 1920 × 1080 Punkten optimiert. Für das Handy gibt es eine eigene Oberfläche (siehe [Handy-App und Portabel-Log](#handy-app-und-portabel-log)).

## Softwarearchitektur

Der Server ist in **TypeScript** geschrieben und läuft mit **Node.js**. Die Oberfläche im Browser besteht aus HTML, CSS und JavaScript. Für das SDRplay-SDR gibt es ein kleines Hilfsprogramm in C.

Die Daten liegen in einer **SQLite**-Datenbank. Sie lässt sich auch im laufenden Betrieb sichern; das eingebaute Backup kopiert sie täglich nach Dropbox, Google Drive, OneDrive oder auf ein NAS (siehe [Backup](#backup)).

Für die Transceiver gibt es eigene Treiber (Yaesu FTDX10, Yaesu FTX-1, RGO ONE, Icom IC-7300 / IC-7600 / IC-7610, Icom CI-V, QRP Labs QMX) und zusätzlich die Bibliothek **Hamlib** für rund 400 weitere Modelle.

Externe Dienste wie QRZ.com, Club Log, LoTW, SOTA, POTA, NOAA und SIDC sind eingebunden, damit alles auf einem Dashboard zusammenkommt.

Der Code wurde mit Unterstützung von ChatGPT und Claude entwickelt. Technische Details zur Architektur stehen im Repository auf GitHub.

# Erste Schritte

## Mit dem fertigen Image oder der fertigen SD-Karte

1. **Image auf die SD-Karte schreiben** (nur beim Download): im **Raspberry Pi Imager** unter *Use custom* die Datei `shack-server-…-arm64.img.xz` wählen. In den Einstellungen des Imagers lassen sich WLAN, Benutzer und SSH vorgeben – das ist optional. Bei einer fertigen Karte entfällt dieser Schritt.
2. **Karte einstecken**, Transceiver per USB anschliessen, Strom einschalten. Der erste Start dauert 1–2 Minuten.
3. **Netzwerk:**
   - Mit **Netzwerkkabel** oder einem im Imager eingetragenen WLAN geht es direkt weiter mit Schritt 4.
   - Sonst öffnet SHACK-SERVER nach etwa 1,5 Minuten das WLAN **SHACK-SERVER-Setup**. Mit dem Handy verbinden; die Einrichtungsseite öffnet sich von selbst (sonst `http://10.42.0.1` aufrufen). Heim-WLAN wählen, Passwort eingeben, **Connect**. Danach das Handy wieder mit dem Heim-WLAN verbinden.
4. Im Browser **http://shack-server.local:3000** öffnen. Es erscheint der [Setup-Assistent](#setup-assistent).

Falls `shack-server.local` nicht aufgeht (manche Android-Geräte): Im Router die IP-Adresse des Geräts „shack-server“ nachsehen und `http://<IP-Adresse>:3000` öffnen.

Zum WLAN später: Das Setup-WLAN erscheint nur, wenn SHACK-SERVER gar kein Netz hat. Ist schon ein WLAN gespeichert, wartet er zuerst 10 Minuten – nach einem Stromausfall braucht der Router oft etwas länger als der Pi.

## Mit eigener Installation

Die Installation auf einem eigenen Raspberry Pi (Raspberry Pi OS Lite, 64 Bit) beschreibt die Installationsanleitung. Das Installationsskript richtet alles ein und zeigt am Schluss die Adresse des Setup-Assistenten.

## Setup-Assistent

Beim ersten Aufruf führt der Setup-Assistent in vier Schritten durch die Grundeinstellungen:

1. **Station** – Rufzeichen, Name, Locator. Land, CQ- und ITU-Zone werden aus dem Rufzeichen ermittelt.
2. **Transceiver** – Modell wählen, USB-Schnittstelle wählen, **Test connection**. Bei Erfolg zeigt der Assistent die aktuelle Frequenz.
3. **QRZ.com** – Benutzername und Passwort für die Rufzeichen-Abfrage (Name, Locator, Bild der Gegenstation). Ein XML-Abonnement bei QRZ.com ist für die vollständigen Daten nötig.
4. **Fertig** – mit Links zu den optionalen Funktionen: Log-Uploads, LoTW, Backup, Benachrichtigungen und weitere.

Jeder Schritt kann übersprungen werden. Den Assistenten erreicht man später jederzeit über den Link *setup assistant* in *Settings → Station* oder über `/setup` – zum Beispiel, um das QRZ.com-Login zu ändern.

## Updates

**Settings → Software update** zeigt, ob eine neue Version bereitsteht, und installiert sie per Knopfdruck. Danach im Browser die Seite mit **Ctrl+F5** neu laden. Versionen sind nummeriert, z. B. **v1.0.3**: Die ersten beiden Stellen setzt ein Release (v1.0.0, v1.1.0 …), die letzte zählt jede Änderung danach hoch.

# Dashboard

Das Dashboard ist die zentrale Seite des SHACK-SERVER. Hier kommen Stationsdaten, Ausbreitung, DX- und Live-Spots sowie der aktive Transceiver zusammen. Die Seitenleiste links lässt sich mit dem kleinen Pfeil ein- und ausklappen.

![Dashboard](../images/screenshots/01-dashboard.jpg)

## Propagation Overview

Die Propagation-Anzeige zeigt die aktuellen Ausbreitungsbedingungen. Quelle ist die NOAA (National Oceanic and Atmospheric Administration, USA).

## SIDC Forecast

Der SIDC Forecast ist – im Gegensatz zu den aktuellen NOAA-Werten – eine Vorhersage der Ausbreitung für die nächsten Stunden. Quelle ist das Solar Influences Data Analysis Center in Brüssel.

## Best Opportunity

Best Opportunity schlägt den Spot vor, den du **jetzt** arbeiten kannst und der sich am meisten lohnt (höchster [DX-Score](#der-dx-score)). Berücksichtigt werden nur die Bänder des aktiven Transceivers (beim QMX seine Bandversion), deine Modes und frische Spots; Stationen, die auf diesem Band schon im Log sind, nie. Darunter steht der Grund, z. B. *NEW DXCC · NEAR · 3 SOURCES · 2 MIN*. **Ein Klick auf die Kachel stimmt den Transceiver ab** (wie TUNE), ein Klick auf das Rufzeichen öffnet das QSO-Fenster. Modes und maximales Alter der Spots: *Settings › Best Opportunity*.

## Actual Propagation

Actual Propagation vergleicht das Modell (NOAA/SIDC) mit der Wirklichkeit (Anzahl aktueller DX-Spots pro Band):

| Anzeige | Bedeutung |
|---|---|
| **OPENING** | Modell und Spots passen zusammen: Das Band ist offen. |
| **ACTIVE** | Viele Spots, obwohl das Modell nur mittelmässige Bedingungen erwartet. |
| **POSSIBLE** | Das Modell sieht gut aus, aber im Moment ist kaum Aktivität. |

## Station und aktiver Transceiver

Im Bereich **Station** steht der aktive Transceiver mit Name, CAT-Status, Frequenz, Betriebsart und Leistung. Links daneben wählt man aus den eingerichteten Transceivern den aktiven aus; es ist immer nur einer aktiv.

Ist ein Transceiver mit eigener Fernsteuerungsseite aktiv (FTDX10, FTX-1, IC-7300, IC-7600, IC-7610, RGO ONE), öffnet der Knopf mit seinem Namen diese Seite (siehe [Fernsteuerung](#fernsteuerung)).

## Rotorsteuerung

![Rotor](images/rotator.jpg){width=25%}

Ist ein Antennenrotor eingerichtet, erscheint im Bereich Station ein Kompass mit der aktuellen Richtung und einer **STOP**-Taste. Ein Klick auf den **AZ**-Wert eines Spots dreht die Antenne in diese Richtung. Die Einrichtung steht im Kapitel [Antennenrotor](#antennenrotor).

## Manual QSO / Watch

Manual QSO dient dazu, schnell ein Rufzeichen nachzuschlagen, das nicht in den Live-Spots erscheint – und das QSO bei Bedarf gleich zu speichern.

![Manual QSO](images/manual-qso.jpg){width=32%} ![Nach der QRZ-Abfrage](images/manual-qso-qrz.jpg){width=36%}

Ist ein Transceiver per CAT verbunden, übernehmen **Band, Mode und Frequenz** laufend dessen Werte (grün **kHz · CAT**). Jede Änderung am Transceiver (VFO-Knopf, Klick auf einen Spot) trägt die Werte neu ein – auch nach einer eigenen Eingabe. Ein von Hand eingetragener Wert bleibt also nur so lange stehen, bis sich der Transceiver bewegt. Ein Klick auf einen Spot füllt die Felder sofort, auch ohne CAT.

- **Enter** oder **VIEW** fragt QRZ.com ab: Name, Land, Zonen, Locator.
- **VIEW** (die „Augen“) öffnet zusätzlich ein Fenster mit Karte und QRZ-Bild.
- **→ QSO** öffnet das QSO-Fenster mit den übernommenen Daten.

### Rufzeichen-Prüfung beim Tippen

Schon beim Tippen öffnet sich unter dem Feld eine Liste:

- sofort das **Land** des Präfixes mit CQ- und ITU-Zone – „SQ2“ ergibt Polen. Land und Zonen werden gleich ins Formular übernommen.
- **Vorschläge**, die wahrscheinlichsten zuerst:
  - Stationen, die gerade **gespottet** sind, vor allem nahe der Transceiver-Frequenz (grünes Abzeichen **◉ HERE**). Wer „SQ2…“ auf 14.025 MHz gehört hat, findet die dort gespottete Station ganz oben.
  - Rufzeichen aus dem **eigenen Log** (`LOG 3×`) und der **Watch-Liste**.
  - die **SCP-Datenbank** (Super Check Partial) mit rund 180'000 aktiven Rufzeichen von Club Log, wöchentlich aktualisiert.
- Der getippte Teil darf irgendwo im Rufzeichen stehen: „Q2A“ findet SQ2ABC. Ein `?` steht für ein Zeichen, das man nicht verstanden hat: „SQ2?BC“.
- **Falsch verstanden?** Rufzeichen mit genau einem Zeichen anders, zu viel oder zu wenig erscheinen mit `≈`. Zeichen, die in CW oder SSB ähnlich klingen (S/H/5, B/D/6, M/N, P/T …), kommen dabei zuerst.
- Klickt man ins **leere Feld**, zeigt die Liste, wer gerade auf der eigenen Frequenz gespottet ist. **Esc** leert das Feld und zeigt diese Liste wieder; ein zweites Esc schliesst sie.

Mit den Pfeiltasten und **Enter** oder per Klick übernimmt man einen Vorschlag: Rufzeichen, Band, Mode und Frequenz werden eingetragen und die QRZ-Abfrage läuft.

### Watch-Liste

![Watch-Alarm](images/manual-qso-watch.jpg){width=32%}

Mit **WATCH** oder **ADD TO WATCH** kommt ein Rufzeichen auf die Watch-Liste; beliebig viele Rufzeichen sind möglich. Sobald die Station gespottet wird, zeigt das Dashboard einen Alarm, zum Beispiel „K1ABC DETECTED! 14.030 MHz CW“. Auf Wunsch kommt zusätzlich eine Push-Nachricht aufs Handy (siehe [Benachrichtigungen](#benachrichtigungen)).

## CW-Decoder und CW-Encoder

![CW-Zeilen unten im Dashboard](images/cw-line.jpg)

Die untersten zwei Zeilen des Dashboards lassen sich für CW verwenden (die Live-Spots zeigen dafür entsprechend weniger Zeilen). Ein- und ausgeschaltet werden sie unter *Settings › Split & CW › CW line on the dashboard*:

- **CW RX – Decoder:** decodiert das Empfangs-Audio des Transceivers (seine USB-Soundkarte, dieselbe wie für das Remote-Audio) auf dem Raspberry Pi. Der Algorithmus ist der des T-Embed-CW-Keys: Goertzel-Tonerkennung mit automatischer Tonhöhe, nachgeführter Rauschboden, Punktlänge passt sich dem Tempo an; für Empfänger-Rauschen zusätzlich ein schmaleres Filter (16 ms), der Rauschboden aus dem Spektrum und eine Sperre gegen einzelne E und T aus dem Rauschen. Angezeigt werden Tonhöhe und Tempo; ein Klick auf ein Rufzeichen im Text übernimmt es in Manual QSO. Die Tonhöhe lässt sich auch fest einstellen (CW-Pitch des Transceivers). **STOP / START** rechts in der Zeile hält den Decoder an (z. B. beim Funken in SSB) und startet ihn wieder; das gilt für Dashboard und Contest-Konsole gemeinsam. Nach einem Start von SHACK-SERVER steht der Decoder auf STOP; **START** schaltet ihn ein.
- **CW TX – Encoder:** Text eintippen, **Enter** sendet über den aktiven Transceiver, **Esc** / STOP bricht ab. Makros CQ, MY, 5NN, TU; `{CALL}` steht für das eigene Rufzeichen. Das Tempo (WPM) kommt aus den Settings und wird vor dem Senden am Transceiver eingestellt.

| Transceiver | CW-Text senden |
|---|---|
| IC-7300, QMX / QMX+ | direkt per CAT |
| RGO ONE | direkt per CAT (KY, Firmware 1.11 oder neuer) |
| FTDX10, FTX-1 | über Keyer-Speicher 5 (wird beschrieben, abgespielt und danach wiederhergestellt) |
| Hamlib | `send_morse`, sofern das Modell es unterstützt |

FTDX10: Vor CW-Speichern und CW-Text wird der eingebaute Tuner geprüft und bei Bedarf gestartet. Wer mit einem **externen Tuner** arbeitet, schaltet unter *Settings › Split & CW* „Use the internal antenna tuner …“ aus – dann wird weder abgestimmt noch geprüft.

Dieselben zwei Zeilen gibt es unten in der **Contest-Konsole**, getrennt einschaltbar (*Show the CW decoder / encoder in the contest console*). Ein Klick auf ein Rufzeichen im decodierten Text setzt es dort ins Callsign-Feld (mit Rufzeichen-Prüfung und Dupe-Anzeige).

## Voice Keyer (SSB)

![Voice Keyer: acht Meldungen](images/voice-keyer.jpg)

Der Voice Keyer spielt aufgenommene Meldungen (CQ, Rapport, TU, eigenes Rufzeichen …) in die **USB-Soundkarte** des Transceivers, also auf denselben Weg wie das Remote-Mikrofon, und tastet den Transceiver dabei per CAT (PTT). Er funktioniert mit FTDX10, FTX-1, IC-7300, IC-7600, IC-7610, RGO ONE und Hamlib, in SSB, AM und FM; in CW sendet er nicht.

**Aufnehmen** auf der Seite *Voice keyer* (Knopf ✎ rechts in der Zeile oder Link in den Settings): Jede der 8 Meldungen hat einen Namen für den Knopf und folgende Knöpfe:

- **● REC / ■ STOP**: Aufnahme mit dem Mikrofon des PCs. Der Browser erlaubt das Mikrofon nur auf einer **HTTPS-Seite** (`https://<Pi>`, siehe Kapitel Netzwerk). Höchstens 30 Sekunden.
- **FILE**: lädt eine Audiodatei (WAV, MP3, M4A …), die man woanders aufgenommen hat. Das geht auch ohne HTTPS.
- **▶ LISTEN**: anhören im Browser. **TX** sendet die Meldung zum Test. **✕** löscht sie.

Stille am Anfang und Ende wird abgeschnitten, und alle Meldungen werden auf denselben Pegel gebracht. Den Sendepegel stellt man einmal am Transceiver ein (USB-Modulationspegel), so dass die ALC kaum ausschlägt. Der Transceiver muss in SSB das Audio von USB nehmen, wie beim Remote-Mikrofon.

![Voice-Keyer-Zeile im Dashboard](images/voice-line.jpg)

**Senden**: Unter *Settings › Split & CW* schaltet man die Zeile **VOICE** im Dashboard und getrennt in der Contest-Konsole ein. Ein Klick auf eine Meldung sendet sie, ein zweiter Klick oder **STOP** bricht ab. **ONCE / ↻ n s** wiederholt die Meldung nach n Sekunden Hören (CQ-Schleife), bis STOP, eine andere Meldung oder 30 Minuten. In der Contest-Konsole senden **F1–F8** die Meldungen. Sicherheit: PTT fällt nach dem Ende der Meldung immer ab, spätestens 3 Sekunden nach ihrer Länge. Solange das Remote-Mikrofon sendet, ist der Voice Keyer gesperrt.

## New – "needed" Callsigns

![New – "needed" Callsigns](../images/screenshots/needed-alerts.jpg)

Unter der Watch-Liste stehen die zuletzt gespotteten Stationen, die man noch braucht – verglichen mit dem eigenen Log nach DXCC-Gebiet: **NEW COUNTRY**, **NEW BAND COUNTRY** und optional neues Band oder neuer Mode für eine schon gearbeitete Station. **NEAR** heisst: Ein Spotter in der Nähe des eigenen QTH hat die Station gehört. Ein Klick stimmt den Transceiver ab; mit der Maus über einem Eintrag erscheinen **VIEW** (Details, QRZ) und **LOG** (QSO-Fenster). Einrichtung: siehe [Benachrichtigungen](#benachrichtigungen).

## DX- und Live-Spots

Die Live-Spots zeigen die aktuell gemeldeten Stationen mit Frequenz, Mode, Land, Entfernung, Richtung, Quelle und Score.

![Live-Spots](images/live-spots.jpg)

- Alle Spalten lassen sich auf- und absteigend **sortieren**, die wichtigen Felder haben **Filter**: Band, Mode (Mehrfachauswahl), Land, Quelle.
- **Reset filters** löscht alle Filter, **Get new spots** holt neue Spots und behält die Filter.
- **Search** filtert beim Tippen: Rufzeichen, Land, Kommentar, Mode, Band, Frequenz oder Quelle. Mehrere Wörter müssen alle passen, z. B. „ft8 japan“ oder „3x 40m“. **Esc** leert das Feld.
- Ein Mauszeiger über der Flagge zeigt das Land.
- **Augen** (VIEW): Fenster mit Weltkarte, Distanz und Richtung zwischen dem eigenen QTH und der DX-Station.
- **Zielscheibe** (TUNE): stellt Frequenz und Mode am Transceiver ein.
- **Notizblock**: öffnet das QSO-Fenster; Frequenz und Mode sowie Name und Locator aus QRZ.com werden übernommen.
- **AZ**: dreht den Rotor in Richtung der Station.

![Spot auf der Karte](images/spot-map.jpg)

### Spot-Informationen

Die farbigen Punkte links der Flagge zeigen, ob Station, Land und Band schon gearbeitet sind. Ein Klick auf **?** zeigt die Legende.

In der Spalte **Source** steht die erste Quelle des Spots (RBN bzw. PSK Reporter bevorzugt, sonst der Cluster, der ihn zuerst gemeldet hat) und dahinter **+n** für die weiteren Quellen. Mit der Maus darüber – am Handy antippen – erscheinen alle Quellen. So bleibt die Zeile auch mit vielen Clustern einzeilig.

![Legende](images/worked-legend.jpg){width=25%}

**POTA**-Stationen sind mit einem grünen Dreieck markiert, **SOTA**-Stationen mit einem weissen. So sieht man sofort, ob man es mit einer Park- oder Gipfelaktivierung zu tun hat.

![POTA- und SOTA-Markierung](images/sota-pota-marker.jpg)

Steht im Spot „UP 2“, „UP 1-3“, „DOWN 1“, „QSX 14025“ oder „LSN 14.205“, zeigt die Liste den **Split** als oranges Abzeichen neben der Frequenz (siehe [Split](#split)). Ein grünes **NEAR** heisst: in der Nähe des eigenen QTH gehört.

Die Besonderheit von SHACK-SERVER: Neben den DX-Clustern werden auch **HolyCluster** und **DX Summit** abgefragt. Die Daten werden in der Fusion Engine zusammengeführt und angereichert – unter anderem mit Land, Entfernung, Richtung, Zonen sowie SOTA- und POTA-Informationen.

### Der DX-Score

Der Score setzt sich aus mehreren unabhängigen Teilen zusammen:

| Kriterium | Bedingung | Punkte |
|---|---|---:|
| Worked-Status: neu | Station, Land und Band neu | +100 |
| Worked-Status: Land | Land bekannt, Station/Band offenbar neu | 0 |
| Worked-Status: Station | Station schon gearbeitet | −20 |
| Worked-Status: Land-Band | Land gearbeitet, aber auf diesem Band neu | +60 |
| Worked-Status: Station-Band | Station auf diesem Band schon gearbeitet | −80 |
| Neues Band für Land | Land bekannt, aber noch nicht auf diesem Band | +60 |
| Neue Station auf Band | Rufzeichen bekannt, aber noch nicht auf diesem Band | +30 |
| Neue Station | Worked-Status „neu“ | +15 |
| Multi-Cluster | Spot aus 2 oder mehr Quellen | +20 |
| In der Nähe gehört | Spotter in der Nähe des eigenen QTH (NEAR) | +15 |
| Confidence | 0–100 % | 0 bis +15 |
| Spot-Alter unter 60 s | sehr frisch | +15 |
| Spot-Alter 60–179 s | | +10 |
| Spot-Alter 180–299 s | | +5 |
| Spot-Alter ab 300 s | | 0 |
| Entfernung über 8000 km | | +15 |
| Entfernung 5000–8000 km | | +11 |
| Entfernung 2000–5000 km | | +7 |
| Entfernung bis 2000 km | | +3 |

# QSO erfassen

Ein Klick auf den Notizblock eines Spots (oder **→ QSO** bei Manual QSO) öffnet das QSO-Fenster. Frequenz und Mode werden übernommen, QRZ.com liefert Name und Locator.

![QSO-Fenster](images/qso-popup.jpg){width=50%}

Gespeicherte QSOs landen im [QSO-Log](#qso-log) und werden – wenn eingerichtet – automatisch zu QRZ.com, Club Log und LoTW hochgeladen.

# QSO-Log

![QSO-Log](images/qso-log.jpg)

Das QSO-Log verwaltet alle QSOs. Die Tabelle lässt sich nach Datum, Zeit, Rufzeichen, Name, Band, Mode, Quelle, Frequenz, Land und weiteren Feldern sortieren. Mit **Edit** und **Delete** lassen sich QSOs bearbeiten und löschen.

- **Source** zeigt, woher ein QSO stammt: **Spot** (aus den Live-Spots), **Manual** (von Hand erfasst), **ADIF** (importiert) oder zum Beispiel WSJT-X. Das Auswahlfeld **All sources** zeigt nur eine Quelle.
- **QS** / **QR**: QSL-Karte gesendet / erhalten.

Die Spalte **Upload** zeigt für jedes QSO den Stand bei QRZ.com (Q), Club Log (C) und LoTW (L): ✓ hochgeladen, … wartend, ✖ Fehler. Der Mauszeiger über dem Zeichen zeigt Zeitpunkt oder Fehlermeldung. Bestätigungen aus LoTW werden angezeigt und zählen in der [DXCC-Tabelle](#dxcc-tabelle).

## Suche

Über das Suchfeld findet man QSOs nach Rufzeichen oder Land.

## ADIF-Import und -Export

**IMPORT ADIF** liest bestehende Logdaten ein, zum Beispiel aus einem früheren Logprogramm. **EXPORT ADIF** erstellt eine ADIF-Datei für andere Logprogramme. POTA-, SOTA- und WWFF-Referenzen werden dabei übernommen. Exportiert wird, was die Liste gerade zeigt: Stehen im Log mehrere eigene Rufzeichen (z. B. HB9ISO und ein Gast-Rufzeichen wie A45/HB9ISO), wählt die Auswahl **My calls** eines davon – so entsteht z. B. die Datei mit den Gast-QSOs für den Club. Auch Quelle und Suche filtern den Export; die Taste zeigt dann die Anzahl.

## Online-Logbücher

SHACK-SERVER lädt neue QSOs im Hintergrund automatisch hoch. Eingerichtet wird das unter **Settings → Log Uploads**, mit einem Konto pro eigenem Rufzeichen. Portabel-Rufzeichen (/P, /M, /QRP …) werden automatisch dem Konto zugeordnet, andere Formen (zum Beispiel A61/HB9BC) über Aliase.

| Dienst | Was man braucht |
|---|---|
| **QRZ.com** | API-Schlüssel des QRZ-Logbuchs (QRZ.com → Logbook → Settings) |
| **Club Log** | E-Mail und App-Passwort von Club Log; der Club-Log-API-Schlüssel wird einmal pro Installation eingetragen |
| **LoTW** | Rufzeichen-Zertifikat (.p12) aus TQSL; für Bestätigungen zusätzlich das LoTW-Web-Login |

**Test** prüft die Zugangsdaten. **Upload existing QSOs** stellt auch das bestehende Log ein.

### LoTW (Logbook of the World)

SHACK-SERVER signiert die QSOs selbst – TQSL ist auf dem Pi nicht nötig.

1. In TQSL am PC: *Callsign Certificates* → Rechtsklick auf das Rufzeichen → *Save the Callsign Certificate File*. Es entsteht eine `.p12`-Datei (Passwort optional).
2. *Settings → Log Uploads*: das Logbuch-Konto speichern, dann **Add certificate (.p12)**. Ein gesetztes Passwort vor der Dateiauswahl eintragen.
3. **LoTW** ankreuzen und speichern. Neue QSOs werden im Hintergrund hochgeladen; **Upload existing QSOs** stellt das bestehende Log ein (nur QSOs im Zeitraum des Zertifikats).
4. Für Bestätigungen das **LoTW-Web-Login** eintragen. Bestätigungen werden alle 6 Stunden geholt (oder mit **Fetch confirmations**) und zählen in der DXCC-Tabelle als bestätigt.

Als Standort dienen der Locator aus *Settings → Station*, die DXCC-Nummer aus dem Zertifikat und die Zonen des Landes. Hat ein Land mehrere Zonen, lassen sie sich pro Konto einstellen. Noch nicht unterstützt sind US-Staaten, Countys, kanadische Provinzen und andere Unterteilungen.

# DXCC-Tabelle

![DXCC-Tabelle](../images/screenshots/04-dxcc.jpg)

Die DXCC-Tabelle zeigt alle 340 DXCC-Gebiete über die Bänder 160 m bis 6 m: gearbeitet oder bestätigt (QSL oder LoTW), wahlweise für alle Modes, CW, Phone oder Digital. Filter zeigen zum Beispiel nur die fehlenden Gebiete (*Needed*), die gearbeiteten, aber noch nicht bestätigten, oder einen einzelnen Kontinent.

# Jahresrückblick

![Jahresrückblick](images/year-review.jpg)

**Year in Review** in der Seitenleiste fasst ein Jahr aus dem eigenen Log zusammen. Oben wählt man das Jahr; ohne Auswahl erscheint das letzte Jahr mit QSOs.

- **Kacheln**: QSOs, verschiedene Stationen, DXCC-Gebiete und Kontinente, **neue DXCC** (Gebiete, mit denen man in diesem Jahr zum ersten Mal überhaupt ein QSO hatte), aktive Tage, Bestätigungsquote und die Summe aller Distanzen ("× um die Erde").
- **Karte**: jede Station als Punkt, mit Grosskreis-Linie vom eigenen QTH, farbig nach Band; die Band-Knöpfe zeigen nur ein Band. Ein Klick auf einen Punkt zeigt Rufzeichen, Land, Band, Mode, Distanz und Datum. Die Position kommt aus dem Locator des QSOs, sonst aus dem DXCC-Gebiet.
- **Diagramme**: QSOs pro Monat und pro Stunde (UTC, der stärkste Wert gelb), Bänder und Modes.
- **Listen**: die zehn meistgearbeiteten Länder, alle neuen DXCC, das weiteste QSO und der stärkste Tag.

# Wann kann ich es arbeiten?

![When to Work](images/when-to-work.jpg)

**When to Work** in der Seitenleiste (oder ⏱ in der „needed“-Liste) zeigt für ein Land, auf welchem Band und zu welcher Stunde (UTC) der Weg zu deinem QTH offen ist. Gesucht wird nach Rufzeichen, Präfix oder Landesname.

- **HEARD NEAR YOU**: SHACK-SERVER lernt aus jedem Report, den es sieht (DX-Cluster, RBN-Skimmer, PSK Reporter). Hört ein Spotter im Umkreis von 1500 km eine Station des Landes auf einem Band, war der Weg in dieser Stunde offen. Die Farbe zeigt, an wie vielen der letzten bis zu 28 Tage das so war. Das Lernen beginnt mit dem Update; nach einigen Tagen wird das Bild aussagekräftig.
- **SUN MODEL**: eine Faustregel aus dem Sonnenstand entlang des Weges – hohe Bänder brauchen Tag in der Wegmitte, tiefe Bänder Nacht an beiden Enden, die Greyline hilft. Wird angezeigt, solange noch zu wenige Tage gesammelt sind; darunter steht dann, was bisher wirklich gehört wurde (**HEARD NEAR YOU SO FAR**). Gezählt werden nur Stunden, in denen SHACK-SERVER lief – in der ersten Woche als „2 von 3 Tagen“ statt in Prozent.
- Darüber zwei Streifen mit Tag, Greyline und Nacht hier und dort sowie Sonnenauf- und -untergang. Die Zusammenfassung nennt „Open now“, das nächste Fenster und die besten Fenster. Ein ✓ beim Band heisst: Land auf diesem Band schon im Log.
- **NEEDED · NEXT 3 HOURS** rechts: Länder, die noch nicht im Log sind und zu dieser Tageszeit oft bei dir zu hören waren. Ein Klick zeigt die Details.

# DXpeditionen

![DXpeditionen](../images/screenshots/05-dxpeditions.jpg)

Die Seite **DXpeditions** zeigt angekündigte DX-Unternehmungen (Quelle: NG3K ADXO), wird automatisch aktualisiert und mit dem eigenen Log verglichen. **QRV NOW** sind die laufenden, **UPCOMING** die kommenden. Wird eine DXpedition gerade gespottet, stimmt ein Klick den Transceiver ab.

# Contest

Die Contest-Konsole dient dem schnellen Arbeiten während eines Contests. Sie enthält Contest-Auswahl, Contest-Session, Bandstatistik, QSO-Erfassung und eine Live-Bandanzeige.

![Contest-Konsole](images/contest-console.jpg)

## Contest-Session

Nach der Wahl eines Contests legt man eine Session an, startet, pausiert und beendet sie. Die Contests selbst werden im [Contest Manager](#contest-manager) erfasst. Mehrere Operatoren können gleichzeitig an verschiedenen Stationen arbeiten – alle über dieselbe Adresse. Sessions und Contest-QSOs sind über das Menü oben links erreichbar. Contest-QSOs werden getrennt vom normalen Logbuch gespeichert.

## QSO-Erfassung

Die QSO-Erfassung enthält Rufzeichen, Name, Locator, RST gesendet und empfangen sowie die Exchange-Felder. Welche Exchange-Felder nötig sind, legt die Contest-Konfiguration fest. Ist als gesendeter Exchange **Serial Number** eingestellt, trägt SHACK-SERVER die nächste laufende Nummer selbst ein: die höchste bisher gesendete Nummer der Session plus 1 – über alle Operatoren hinweg. Bei **CQ Zone**, **ITU Zone** oder **Locator** kommt der Wert aus dem Stationsrufzeichen (Klubrufzeichen) und dem Locator des Contests im Contest Manager. Ein Klick auf einen Spot in der Live-Bandanzeige trägt Rufzeichen, Mode und Frequenz ein.

Beim Tippen des Rufzeichens erscheint wie im Dashboard die **Rufzeichen-Prüfung**: Land und Zonen aus dem Präfix, Vorschläge aus Spots, eigenem Log und der SCP-Datenbank. Zusätzlich zeigt jeder Vorschlag den Contest-Stand der Session: **DUPE** (rot), wenn das Rufzeichen auf dem gewählten Band schon geloggt ist, und gelb die Bänder, auf denen es bereits gearbeitet wurde. Mit ↑/↓ und Enter oder per Klick wird ein Vorschlag übernommen – bei einem Spot auch Band, Mode und Frequenz, und mit CAT wird der Transceiver auf den Spot abgestimmt. Enter loggt das QSO nur, wenn kein Vorschlag markiert ist. Das erste Esc schliesst die Liste, das zweite leert die Erfassung.

## Live-Band

Die Live-Bandanzeige zeigt die Spot-Aktivität auf dem gewählten Band. Die Beschriftungen sind auf mehrere Spuren verteilt, damit sie sich nicht überlagern.

## QSO-Historie und Cabrillo

![Contest-QSO-Historie](../images/screenshots/07-contest.jpg)

Die QSO-Historie zeigt alle Contest-QSOs mit Operator und Station. Der **Cabrillo-Export** erstellt die Datei für die Einsendung an den Contest-Veranstalter; sie enthält nur die gewählte Contest-Gruppe.

# Contest Manager

![Contest Manager](images/contest-manager.jpg)

Der Contest Manager verwaltet die Contests: Hier werden sie erfasst und danach in der Contest-Konsole gewählt und gestartet. Auch die Rufzeichen, die an Contests teilnehmen, werden hier erfasst.

**Upcoming Contests** (oben im Contest Manager): die Contests der nächsten 60 Tage – CQ WW, WPX, ARRL DX, IARU HF, WAE, Helvetia, die IARU-R1-VHF/UHF-Contests, DARC-Contests und weitere. Die Termine berechnet SHACK-SERVER selbst aus den Regeln der Contests (z. B. «CQ WW SSB = letztes volles Wochenende im Oktober, 00:00 UTC, 48 h») – für jedes Jahr, ohne fremde Datenquelle. Angezeigt in der eigenen Ortszeit, mit UTC-Start, Dauer und Countdown; ein laufender Contest ist rot markiert (**ON AIR**). Filter: **CH**, **EU**, **WORLD**, **VHF**, **NA**. **RULES** öffnet die Ausschreibung, **USE** legt eine neue Contest-Definition mit Name, Bändern, Modes und Exchange an. «check rules» heisst: Termin nach der üblichen Regel – vor dem Contest die aktuelle Ausschreibung prüfen.

# Station und Transceiver

SHACK-SERVER bedient alle Transceiver über eine gemeinsame Schnittstelle. Das Dashboard, die Spots und das Log funktionieren deshalb mit jedem unterstützten Gerät gleich.

## Unterstützte Geräte

| Transceiver | Anbindung | Status |
|---|---|---|
| Yaesu FTDX10 | USB / CAT, eigener Treiber | integriert, mit Fernsteuerungsseite |
| Yaesu FTX-1 | USB / CAT, eigener Treiber | integriert, mit Fernsteuerungsseite |
| RGO ONE | USB / CAT, eigener Treiber | integriert, mit Fernsteuerungsseite |
| Icom IC-7300, IC-7300MK2 | USB / CI-V, eigener Treiber | integriert, mit Fernsteuerungsseite und Scope; Test am Gerät offen |
| Icom IC-7610 | USB / CI-V, eigener Treiber | integriert, mit Fernsteuerungsseite und Scope (Hauptempfänger); Test am Gerät offen |
| Icom IC-7600 | USB / CI-V, eigener Treiber | integriert, mit Fernsteuerungsseite; Scope und Wasserfall aus dem SDR (RSP1B); Test am Gerät offen |
| Icom IC-705 und andere Icom | USB / CI-V, eigener Treiber | vorbereitet, Hardwaretest offen |
| QRP Labs QMX / QMX+ | USB / CAT, eigener Treiber | integriert, mit Fernsteuerungsseite; Test am Gerät offen |
| rund 400 weitere Modelle | Hamlib | integriert |

## Transceiver einrichten

**Settings → Transceivers → + Add Transceiver**:

1. **Transceiver / Treiber** wählen – einen eigenen Treiber oder **Hamlib - other transceivers** mit Hersteller und Modell.
2. **Serial port** wählen. Erkannte Schnittstellen erscheinen mit lesbarem Namen; bei Yaesu-Geräten mit zwei Schnittstellen ist der CAT-Port markiert.
3. **Baud rate** – muss zur CAT-Einstellung im Menü des Transceivers passen. Bei Hamlib meist *Model default*.
4. Bei Icom zusätzlich die **CI-V-Adresse**.
5. **Test connection** – zeigt bei Erfolg die aktuelle Frequenz, sonst die Ursache im Klartext (Gerät aus, falsche Baudrate, Port belegt …).
6. **Save transceiver** – gilt sofort, ohne Neustart.

Der Transceiver verbindet sich automatisch neu, wenn er eingeschaltet oder das USB-Kabel wieder eingesteckt wird.

## Aktiven Transceiver wählen

Im Dashboard wird nur der aktive Transceiver angezeigt. Die Auswahl erfolgt über das Auswahlfeld links neben der Station-Karte.

## CAT-Status

Die Station-Karte zeigt, ob eine CAT-Verbindung besteht. Ohne Verbindung fehlen Frequenz und Betriebsart oder werden als unbekannt angezeigt. Erste Hilfe: Ist der Transceiver eingeschaltet? Stimmt die Baudrate? Ist das USB-Kabel eingesteckt? Details zeigt die Seite [Diagnostics](#diagnostics).

## Transceiver mit anderen Programmen teilen

Eine serielle Schnittstelle kann nur ein Programm gleichzeitig öffnen. Soll der Transceiver zusätzlich von WSJT-X oder einem Logprogramm gesteuert werden, startet man ein gemeinsames `rigctld` und wählt in SHACK-SERVER beim Treiber **Hamlib** die Verbindung **Existing rigctld**.

## Split

Steht im Spot „UP 2“, „UP 1-3“, „DOWN 1“, „QSX 14025“, „QSX 025“ oder „LSN 14.205“, setzt **TUNE** die Empfangsfrequenz auf VFO A, die Sendefrequenz auf VFO B und schaltet Split ein. Das Abstimmen auf einen Spot ohne Split schaltet Split wieder aus. FT8- und FT4-Spots werden ohne Split abgestimmt (DXpedition-Modus in WSJT-X).

Unterstützt: Yaesu FTDX10, Yaesu FTX-1, RGO ONE und alle Transceiver über Hamlib mit Split-Steuerung. Ausschalten unter *Settings → Split & CW*. Unter *Settings → Split & CW* stellt man ausserdem das **CW-Seitenband** ein: CW-U oder CW-L (Icom: CW bzw. CW-R). Es gilt für jeden CW-Spot und jeden Klick auf „CW“, auf allen Bändern.

# Fernsteuerung

Die Fernsteuerungsseiten bedienen den Transceiver im Browser – im Shack oder über das Internet, mit Empfangs-Audio und Mikrofon. Mikrofon-Audio funktioniert nur über `https://` (Browser-Vorgabe).

## Yaesu FTDX10

![FTDX10, klassische Ansicht](images/remote-ftdx10.jpg)

Die Oberfläche des FTDX10 lehnt sich an das Gerät an: VFO A und B, alle Modes, Filter (Width, Shift), Notch, Contour, DNR, NB, RF- und AF-Gain, PTT, Spektrum und Wasserfall über das SDR. Das CTR2-MIDI-Bedienteil wird unterstützt. Umschaltbar zwischen der klassischen Yaesu-Ansicht und einer einfarbigen Darstellung.

![FTDX10, einfarbige Ansicht](images/remote-ftdx10-mono.jpg)

## Yaesu FTX-1

![FTX-1-Seite](images/remote-ftx1.jpg)

Ist der FTX-1 der aktive Transceiver, öffnet der Knopf **FTX-1** im Dashboard eine eigene Seite, gestaltet nach dem Display des Geräts:

- **MAIN** und **SUB** wie am Gerät; die Sendeseite ist rot mit **TRX** markiert, die andere grün mit **RX**.
- S-Meter, PO, SWR, ALC.
- Abstimmknopf (ziehen, Mausrad oder Pfeiltasten; Schritte von 10 Hz bis 25 kHz), PTT (Knopf halten oder Leertaste), Tuner, Split.
- Alle Bänder einschliesslich **2 m, 70 cm** und Flugfunk, alle Modes einschliesslich C4FM.
- Filter, DSP (DNR, NB, DNF, Notch, Contour, APF), AF, RF, Squelch, ATT, Vorverstärker, AGC.
- FM-Relaisablage, CTCSS und DCS.
- Sendeleistung (Field-Head 0,5–10 W, mit SPA-1 / Optima 5–100 W), Mic-Gain, Prozessor.
- CW-Tempo, Break-in, CW-Speicher 1–5, Empfangs-Audio.

**MEM – Speicherkanäle:** **READ CHANNELS** liest die Kanäle 1–99 mit Name, Frequenz, Mode, Ablage und Ton (etwa 10 Sekunden). Ein Kanal lässt sich auf MAIN oder SUB abrufen; CH ▲/▼ blättert, QMB legt ab und ruft ab. Die aktuelle Einstellung von MAIN oder SUB lässt sich mit Namen in einen Kanal speichern (mit Rückfrage vor dem Überschreiben), Kanäle lassen sich umbenennen.

Die Seite passt ohne Scrollen auf einen Bildschirm mit 1920 × 1080 Punkten.

## Icom IC-7300

![IC-7300-Seite](images/remote-ic7300.jpg)

Ist der IC-7300 (oder IC-7300MK2) der aktive Transceiver, öffnet der Knopf **IC-7300** im Dashboard eine eigene Seite im Stil des IC-7300-Touchscreens:

- **Spektrum und Wasserfall direkt aus dem IC-7300** über USB – kein SDR nötig. Ein Klick ins Spektrum stimmt dorthin ab, das Mausrad stimmt im eingestellten Schritt. CENT/FIX, Span (±2,5 kHz bis ±500 kHz), Referenzpegel und Geschwindigkeit wie am Gerät. Das Gerät sendet die Scope-Daten nur, solange die Seite offen ist.
- **Frequenz:** Mausrad über einer Ziffer stimmt genau diese Stelle; Klick auf die Frequenz öffnet die Eingabe. Abstimmknopf (ziehen oder Mausrad), Schritte 10 Hz bis 10 kHz, Pfeiltasten.
- **Statuszeile** wie oben im Display: RX/TX, P.AMP, ATT, AGC, NB, NR, AN, MN, COMP, VOX, BK-IN, SPLIT, RIT, TUNER, Band.
- **Instrument:** S, PO, SWR, ALC – Klick wechselt, AUTO zeigt beim Senden PO.
- **Soft-Keys** unten: BAND, MODE (mit DATA, FIL1–3, Twin-PBT), RX/DSP (P.AMP, ATT, AGC, NB, NR, AN, MN, RF-Gain, Squelch), TX (Leistung, Mic-Gain, Kompressor, VOX, Monitor, Tuner), CW (Tempo, Break-in, Text senden, Makros F1–F5), VOICE (Sprachspeicher T1–T8), AUDIO.
- **PTT** (Knopf halten oder Leertaste), TUNE, SPLIT, A⇄B, A=B, RIT.

Einstellungen am IC-7300: *SET › Connectors › CI-V*: **CI-V USB Baud Rate** 115200, **CI-V Address** 94h (IC-7300MK2: B6h), **CI-V Transceive** ON, **CI-V USB Echo Back** OFF. In SHACK-SERVER als Treiber **Icom IC-7300 / IC-7300MK2** wählen.

### IC-7610 und IC-7600

Dieselbe Seite gibt es für den **IC-7610** und den **IC-7600** (Knopf **IC-7610** bzw. **IC-7600** im Dashboard, Treiber **Icom IC-7610** bzw. **Icom IC-7600**). Der Titel zeigt das Modell, die Dämpfung schaltet in den Stufen 6 / 12 / 18 dB, 4 m fehlt.

- **IC-7610:** Spektrum und Wasserfall kommen aus dem Gerät (Hauptempfänger), wie beim IC-7300. Am Gerät *SET › Connectors › CI-V*: **CI-V USB Port** „Unlink from [REMOTE]“, **CI-V USB Baud Rate** 115200 (beides nötig für die Scope-Daten), **CI-V Address** 98h, **CI-V Transceive** ON. Von den zwei seriellen USB-Ports den ersten verwenden.
- **IC-7600:** Er sendet **keine Scope-Daten über CI-V** (das kam erst mit IC-7300 / IC-7610). Ist ein **SDR (RSP1B)** an SHACK-SERVER angeschlossen, bildet die Seite Spektrum und Wasserfall aus dem SDR: um die Frequenz des Transceivers, mit Span und REF wie gewohnt; das SDR folgt dem Transceiver, solange die Seite offen ist (und der DX Hunter wartet so lange). Das SDR braucht dazu die Antenne mit, z. B. über einen Empfangs-Splitter oder den Empfangsantennen-Ausgang des Transceivers, sofern vorhanden. Ohne SDR zeigt die Seite einen Hinweis, alle anderen Funktionen gehen. Am Gerät *SET › Others*: **CI-V Baud Rate** 19200 (oder Auto), **CI-V Address** 7Ah, **CI-V Transceive** ON.

## QRP Labs QMX / QMX+

![QMX-Seite](images/remote-qmx.jpg)

Ist ein QMX oder QMX+ der aktive Transceiver, öffnet der Knopf **QMX** im Dashboard eine eigene Seite im Stil des QMX mit dem gelben Punktmatrix-LCD:

- **LCD:** zeigt die echten 2 × 16 Zeichen des QMX (CAT-Befehl `LC`). Antippen links / rechts stimmt einen Schritt, Wischen oder Mausrad stimmt laufend. Ältere Firmware ohne `LC`: das LCD wird aus Frequenz, Mode und VFO aufgebaut.
- **Instrumente** im LCD-Stil: S-Meter, beim Senden Leistung und SWR.
- **Modes** auf einer Zeile (LSB, USB, CW, CW-R, AM, FSK, FSK-R), **Bänder** 160–6 m mit Band ▲/▼ (Band-Knöpfe gehen auf die letzte Frequenz im Band).
- **Bandversion:** Es erscheinen nur die Bänder des eigenen Geräts – QMX 80/60/40/30/20 m, QMX 60/40/30/20/17/15 m, QMX 20/17/15/12/11/10 m oder QMX+ 160–6 m. **Auto** erkennt die Version am Gerät (Bandnummer `BN` zusammen mit dem aktuellen Band); fest einstellen lässt sie sich direkt rechts in der Band-Zeile (oder in den Transceiver-Einstellungen). Ältere Firmware (z. B. 1_02) meldet die Bandnummer nicht – dann leuchtet die Auswahl gelb und die Version muss einmal gewählt werden. Befehle, die eine Firmware nicht kennt, werden nach dem Verbinden erkannt und nicht mehr abgefragt.
- **VFO-Knopf** rechts neben dem LCD: drehen (ziehen) oder Mausrad. **Abstimmen** auch über ◀ ▶, Frequenzeingabe in kHz und Pfeiltasten; die Schrittweite (STEP − / +, 10 Hz – 10 kHz) gilt für Knopf, LCD und Pfeile und bleibt im Browser gespeichert.
- **VFO A / B, SPLIT, A=B, A↔B, RIT** mit Versatz ±10 / ±50 Hz.
- **AF-Gain, RF-Gain, CW-Tempo** als Schieber.
- **CW:** Text senden (auch Makros CQ, eigenes Rufzeichen, 5NN, TU 73), STOP; darunter die Zeile des **CW-Decoders** des QMX. Rauschen erzeugt im QMX-Decoder viele Einzelzeichen; die Zeile zeigt deshalb nur ganze Wörter und lässt Rausch-Wörter weg (einzelne Buchstaben ausser K und R, zwei Zeichen aus E/T/I/M/N/A, alles mit „*“).
- **CARRIER:** Träger, solange der Knopf gedrückt ist, höchstens 15 Sekunden – für einen Antennentuner oder SWR-Kontrolle.

Einstellungen am QMX: CAT über den virtuellen COM-Port (USB), im System-Menü die **KY-Kompatibilität aus** (SHACK-SERVER sendet CW-Text im QMX-Format `KY text;`). In SHACK-SERVER als Treiber **QRP Labs QMX / QMX+** wählen.

## RGO ONE und andere

![RGO ONE](images/remote-rgo.jpg)

Für den RGO ONE gibt es eine eigene Fernsteuerungsseite mit Modes (auch DIG), VFO A/B und Split, VFO-Knopf mit Abstimmschritten (1 Hz bis 1 kHz, Maus, Mausrad, Pfeile oder CTR2-MIDI), CW-Tempo, Break-in, Leistung (0–50 W), Bändern, Preamp, ATT, NB, AGC, Tuner (interner ATU, Menü 34), RF- und Mic-Gain, Messinstrument S/PWR/ALC/SWR/COMP und RX-Audio im Browser (AUDIO). Nötig ist die RGO-Firmware 1.11 oder neuer.

Der Knopf **SDR** im Wasserfall wählt den Eingang des SDRplay: **ANT** (an einer Antenne, das SDR folgt dem Band), **IF 9 MHz** (am ZF-Ausgang des RGO, das SDR bleibt auf 9 MHz und das Bild wird auf die Frequenz des RGO umgerechnet) oder **IF INV** (dasselbe, spiegelverkehrt). Liegen die Signale spiegelverkehrt, die andere IF-Einstellung wählen.

Wie bei Yaesu wird der Wasserfall nicht über USB übertragen; dafür ist das SDRplay-SDR eingebunden (siehe [SDR](#sdr-sdrplay-rsp1b)). Weitere Geräte mit CAT lassen sich mit wenig Aufwand einbinden; für Remote-Betrieb mit Audio braucht das Gerät nur eine USB-Soundkarte.

## CTR2-MIDI

Das Bedienteil **CTR2-MIDI** von Lynovation hat einen bequemen VFO-Knopf und sechs Tasten. Es wird **nicht** am Raspberry Pi angeschlossen, sondern per USB am Computer oder Tablet, auf dem die Fernsteuerungsseite läuft. Der Browser liest es über WebHID (Chrome oder Edge, über `https://`). Ein Schritt am Knopf ändert die Frequenz des aktiven VFO um 10 Hz.

# SDR (SDRplay RSP1B)

![SDR](images/sdr-rsp1b.jpg)

SHACK-SERVER hat eine eigene SDR-Seite für den **SDRplay RSP1B**: Spektrum und Wasserfall, Demodulation, Spitzenwert-Anzeige, Bandübersicht von 160 m bis 70 cm und ein Suchlauf über den ganzen Bereich.

Auf den Fernsteuerungsseiten dient der RSP1B als separates SDR für Spektrum und Wasserfall des Transceivers. Er ist unabhängig vom CAT-Anschluss; die Frequenz des Transceivers bestimmt, welcher Ausschnitt angezeigt wird.

**CONNECT / DISCONNECT:** Der RSP1B läuft nur, solange ihn jemand braucht – im Betrieb belegt er einen ganzen Prozessorkern des Raspberry Pi. **DISCONNECT** stoppt ihn auf dem Server (Anzeige oben rechts **STOPPED**), **CONNECT** startet ihn wieder (**CONNECTED**). Zusätzlich schaltet er sich selbst ab: 60 Sekunden nachdem die letzte Seite geschlossen wurde und wenn die SDR-Seite oder eine Fernsteuerungsseite 60 Sekunden im Hintergrund liegt. Ein laufender **FULL SCAN** wird nicht unterbrochen. Beim nächsten Öffnen startet er von selbst.

**Hören (LISTEN):** Die Seite gibt das Empfangs-Audio des SDR im Browser wieder – auf dem PC, Tablet oder Handy, auch über das Internet.

| Taste | Betriebsart | Filter |
|---|---|---|
| **LSB / USB** | SSB | 1,8 / 2,4 / 2,8 kHz |
| **CW** | CW, Ton 600 Hz; das Signal wird zusätzlich als **Text** gelesen (mit WPM) | 250 / 500 Hz / 1 kHz |
| **FM** | Schmalband-FM für 2 m und 70 cm, mit Rauschsperre (**Squelch** ON/OFF) | 12,5 / 25 kHz |
| **AM** | Flugfunk (118–137 MHz), Rundfunk; Lautstärke folgt der Modulation, nicht der Signalstärke | 6 / 8 kHz |
| **OFF** | kein Audio | |

- Beim Hören wählt ein **Klick in den Wasserfall** die Empfangsfrequenz, das SDR bleibt stehen. Der gelbe Balken zeigt den Durchlass. Bei CW springt der Klick auf das stärkste Signal in der Nähe.
- **Mausrad** oder **← →** stimmen fein ab (CW 10 Hz, SSB 50 Hz, FM 6,25 kHz; mit Shift ×10). **Shift+Klick** verschiebt das SDR.
- **Frequenzeingabe** in der Abstimmleiste: `14.025` oder `438.65` (MHz), `145500` (kHz), auch `7074k` / `438.65M`, dann Enter oder **GO**. Beim Hören ist das die Empfangsfrequenz (liegt sie ausserhalb, rückt das SDR nach), sonst die Mitte des SDR.
- Die Leiste unter dem Wasserfall zeigt Frequenz, Betriebsart und bei CW den gelesenen Text.
- **Relais (FM)**: Der Subton (CTCSS) ist aus dem Audio gefiltert und wird erkannt. Die RX-Leiste zeigt z. B. „CTCSS 88.5 Hz“; gedimmt heisst „zuletzt gehört“. **Tone squelch** öffnet das Audio nur beim gewählten Subton.
- **REPEATER**: eigene Relaisliste auf dem Pi (`data/repeaters.json`, auch im Backup).
  - **IMPORT CSV**: CHIRP-Export oder eine Tabelle mit Frequenz, Ablage bzw. Eingabe und Subton. Digitale Relais (DMR, D-STAR …) werden übersprungen.
  - **SAVE**: speichert die gehörte Frequenz mit dem erkannten Subton. Die Ablage wird nach Band gesetzt (2 m −0,6 MHz, 70 cm −7,6 MHz).
  - **INPUT**: hört die Relaiseingabe, also die Station direkt; nochmals klicken = zurück zur Ausgabe.
  - **DELETE**: zweimal klicken.
  - SHACK-SERVER liefert keine Relaisdaten mit.
- Es gibt einen Empfänger für alle Seiten: Hört eine zweite Seite woanders, folgen beide dieser Frequenz.
- Während auf der SDR-Seite gehört wird, wartet der DX Hunter.
- Das Audio braucht das SDR-Programm, das bei *Software update* auf dem Pi gebaut wird (SDRplay-API installiert). Ein älteres Programm meldet die Seite; dann einmal *Software update* ausführen.

Die SDR-Seite wird unter *Settings → Optional Modules* eingeschaltet.

# RBN & Memory

Das **Reverse Beacon Network (RBN)** ist ein weltweites Netz von Empfangsstationen (Skimmern), die die Amateurfunkbänder laufend abhören. Sie dekodieren CW und digitale Betriebsarten, erkennen das Rufzeichen, messen Signalstärke (SNR) und Tempo und melden das sofort.

![RBN & Memory](images/rbn-memory.jpg)

Die Seite **RBN & Memory** verbindet beides:

- **Transceiver Memory**: fünf Tasten **CW 1–5** rufen die CW-Speicherkanäle des Transceivers ab (Yaesu FTDX10 und FTX-1). Rechts stehen Frequenz und Mode; die Frequenz kann man hier auch ändern.
- **RBN Spots**: Sobald Skimmer das eigene Rufzeichen melden, erscheinen sie hier und auf der Karte (**MAP**). Man sieht sofort, wie gut und wohin das eigene Signal gerade kommt. Typisch: CQ über eine Speichertaste senden und zusehen, wer einen hört.

Oben fassen fünf Kacheln zusammen:

| Kachel | Inhalt |
|---|---|
| **Heard** | gemeldetes Rufzeichen, Frequenz (oder Bänder) und Mode |
| **Skimmers** | Anzahl Skimmer, darunter die Anzahl Meldungen |
| **Best Signal** | bestes SNR und der Skimmer, der es gemessen hat |
| **Farthest** | weitester Skimmer mit Distanz |
| **Last Report** | Zeit der letzten Meldung (UTC) und wie lange sie her ist |

Darunter steht pro Skimmer **eine Zeile**: Flagge und Rufzeichen (mehrere Meldungen desselben Skimmers als «×2», es zählt das beste Signal), **Distanz** vom eigenen QTH, **Signal** als Balken mit dB-Wert (grün ab +20 dB, gelb ab +10 dB, sonst rot), **WPM** und **Last** (Zeit der letzten Meldung). Ein Klick auf **DISTANCE**, **SIGNAL** oder **LAST** sortiert danach; der Browser merkt sich die Wahl. Wird man auf mehreren Bändern gehört, gibt es pro Band eine eigene Tabelle. Mouse-over auf eine Zeile zeigt Anzahl Meldungen und Frequenz des besten Signals. Skimmer ohne Locator haben keine Distanz.

Die Seite wird unter *Settings → Optional Modules* eingeschaltet. Unabhängig davon nutzt SHACK-SERVER den kompletten RBN-Datenstrom für die Live-Spots und für „Heard near you“.

# DX Hunter

![DX Hunter](images/dx-hunter.jpg)

Ein Spot sagt nur, dass *jemand irgendwo* eine Station hört. Der **DX Hunter** (Seitenleiste) prüft, ob **deine** Station sie hört: Eingeschaltet geht er der Reihe nach die Spots der Stationen durch, die du noch brauchst – neues Land, Land auf neuem Band, Station auf neuem Band (wie unter *Settings › "needed"*) – auf allen Bändern, und hört jeweils kurz zu.

- **CW**: Der CW-Decoder liest mit (Standard 20 s). Erscheint das Rufzeichen, ist die Station **HEARD** – ein Beweis. Ein klarer Ton ohne Rufzeichen gibt **SIGNAL**.
- **SSB**: S-Meter und Audiopegel (8 s). Sprache deutlich über den Pausen gibt **SIGNAL** – ein Hinweis, kein Beweis.
- FT8, FT4 und andere digitale Betriebsarten werden übersprungen (dafür gibt es PSK Reporter).

**Hören mit TRX oder SDR** (Knöpfe oben links):

- **TRX**: der aktive Transceiver (CAT, USB-Audio, S-Meter; FTDX10, FTX-1, IC-7300, IC-7600, IC-7610, RGO ONE …). Er ist während der Jagd belegt. Sobald du am VFO drehst oder auf einen Spot klickst, pausiert der Hunter einige Minuten und lässt dir die Frequenz. Ohne zu prüfende Spots kehrt er auf deine Frequenz und Betriebsart zurück. Während der Baken-Monitor oder der Voice Keyer läuft, wartet er.
- **SDR**: der RSP1B demoduliert die Spot-Frequenz selbst, der **Transceiver bleibt frei** zum Funken. Solange eine Seite den Wasserfall des SDR zeigt (SDR-Seite, Remote-Seite), verstellt der Hunter das SDR nicht und wartet. DISCONNECT auf der SDR-Seite stoppt auch den Hunter für einige Minuten. Das SDR-Programm mit Audio wird bei *Software update* auf dem Pi gebaut (dafür muss die SDRplay-API installiert sein).

Mit **CW / SSB** und den Band-Knöpfen schränkst du ein (kein Band gewählt = alle Bänder), **HUNT / STOP** schaltet ein und aus; die Einstellung bleibt nach einem Neustart erhalten.

Das **Radar** zeigt die gesuchten Stationen nach Richtung und Distanz, in den Farben der Live-Spots: weiss = neues Land, violett = Land auf neuem Band, gelb = Station auf neuem Band. Eine gehörte Station **blinkt grün**, ein Signal ohne Rufzeichen hat einen grünen Ring, nicht gehörte werden blass, NEAR (ein Spotter in deiner Nähe hört sie) ist ein gestrichelter Ring. **NOW HUNTING** zeigt die Station, die Restzeit, die Signalkurve und den dekodierten Text, **HEARD HERE** die Ergebnisse (Klick = Transceiver abstimmen). Im Dashboard steht in der needed-Liste zusätzlich **HEARD** (blinkend) oder **SIG**.

# Baken-Monitor

Die Seite **Beacons** (Sidebar) hört mit dem eigenen Transceiver die 18 Baken des **NCDXF / IARU International Beacon Project** auf 14.100, 18.110, 21.150, 24.930 und 28.200 MHz ab – eine Ausbreitungsanzeige aus dem eigenen Empfang, ganz ohne SDR. Unterstützt werden der **Yaesu FTDX10** und der **FTX-1** (IC-7300 folgt).

Jede Bake sendet 10 Sekunden: Rufzeichen in CW, dann vier Striche mit **100 W, 10 W, 1 W und 0,1 W**. Nach 3 Minuten sind alle 18 durch. SHACK-SERVER kennt den Zeitplan (genaue Uhrzeit des Pi) und weiss deshalb jederzeit, welche Bake gerade wo sendet. Gemessen wird doppelt: über die **USB-Soundkarte** (Ton, genaue Zeit der Striche) und über das **S-Meter** (CAT, absolute Stärke). Ohne Audio werden die Striche aus dem S-Meter gezählt.

![Baken-Monitor](images/beacon-monitor.jpg)

| Bedienung | |
|---|---|
| **ALL BANDS** | jede 10 Sekunden das nächste Band – nach 15 Minuten ist jede Bake auf jedem Band gemessen |
| **ONE BAND** | auf einem Band bleiben – alle 18 Baken alle 3 Minuten |
| **START / STOP** | der Transceiver wird auf CW und die Bakenfrequenz gestellt; STOP stellt Frequenz und Mode zurück |

- **Propagation Radar**: Karte rund um das eigene QTH (Locator aus Settings → Station), Baken nach Richtung und Distanz. Die Farbe zeigt, bis zu welchem Strich die Bake gehört wurde: rot 100 W, orange 10 W, gelb 1 W, grün 0,1 W. Der Zeiger zeigt in die Richtung der Bake, die gerade gehört wird. **BEST** zeigt das beste Band der letzten 30 Minuten, die Band-Knöpfe ein einzelnes Band. Mouse-over zeigt alle Bänder einer Bake.
- **Now Listening**: Bake, Band, Distanz, S-Meter, ein Countdown für die 10 Sekunden und die Signalkurve live; darunter das Ergebnis der letzten Bake.
- **On the Air**: welche Bake gerade auf welchem Band sendet.
- **Beacons × Bands**: das letzte Ergebnis jeder Bake auf jedem Band (vier Balken = vier Striche); älter als 30 Minuten = blass.
- **Band Openings**: pro Band, wie viele Baken in den letzten 1–24 Stunden gehört wurden – man sieht, wann ein Band auf- und zugeht. Die Messungen bleiben 24 Stunden gespeichert; **CLEAR** löscht sie.

Während der Monitor läuft, ist der Transceiver belegt. Er sendet nie, er hört nur.

# SOTA und POTA

SOTA- und POTA-Aktivierungen werden aus den Spots erkannt und in den Live-Spots markiert: POTA mit einem grünen, SOTA mit einem weissen Dreieck. SOTA-Spots kommen über den SOTA-Cluster, POTA-Spots über die POTA-Schnittstelle.

Fallen diese Markierungen aus, funktioniert SHACK-SERVER selbst trotzdem; meist ist der externe Dienst gerade nicht erreichbar. Die Seite [Diagnostics](#diagnostics) zeigt solche Störungen.

Wer selbst aktiviert, nutzt das Portabel-Log der [Handy-App](#handy-app-und-portabel-log).

# Handy-App und Portabel-Log

Auf dem Handy die Adresse des SHACK-SERVER mit `/m` öffnen, zum Beispiel `https://shack.example.ch/m`, und **Zum Home-Bildschirm** wählen (iPhone: Teilen-Menü, Android: Browser-Menü oder der Knopf *Install*). Für die Installation als App ist `https://` nötig.

Die App zeigt:

- neue "needed" Callsigns und Treffer der Watch-Liste,
- Live-Spots – antippen stimmt den Transceiver ab, mit Split,
- den Transceiver: Band, Mode, Split aus, Rotor,
- ein schnelles QSO-Log.

**Gastbetrieb:** Im Tab LOG auf **GUEST** umschalten, für den Betrieb an einer fremden Station oder Clubstation ohne eigenen Transceiver. Eingetragen werden das eigene Rufzeichen laut Gastbewilligung (z. B. `A45/HB9ISO`) oder das Club-Rufzeichen, der Locator der Station, optional der **Operator** (das eigene Rufzeichen, wenn unter dem Club-Rufzeichen gefunkt wird) und der Name der **Station**. Das Profil bleibt getrennt vom Portabel-Profil gespeichert. Im Gastmodus sind die Frequenzzeile oben und der Tab RADIO ausgeblendet (es ist nicht das eigene Funkgerät); ein Tipp auf einen Spot stimmt das Funkgerät zu Hause nicht ab, sondern übernimmt Rufzeichen, Frequenz, Band und Mode ins Log. Die QSOs bekommen dieses Rufzeichen als eigenes Rufzeichen (STATION_CALLSIGN) und die Notiz „Guest operation at …“. Hochgeladen wird nur, wenn unter *Settings → Log Uploads* ein Konto für dieses Rufzeichen eingerichtet ist (LoTW: eigenes Zertifikat für das Gast-Rufzeichen).

**Portabel-Log:** Im Tab LOG auf **PORTABLE** umschalten. Eigenes Rufzeichen mit /P oder /M, Locator vom Handy-GPS, POTA-, SOTA- oder WWFF-Referenz (und die Referenz der Gegenstation für Park-zu-Park oder Gipfel-zu-Gipfel), Band und Mode mit einem Tipp, auch 2 m und 70 cm.

Ohne Netz – auf dem Gipfel, im Park – bleiben die QSOs auf dem Handy und werden automatisch übertragen, sobald SHACK-SERVER wieder erreichbar ist, jedes QSO nur einmal. Die Referenzen gehen in den ADIF-Upload. Der Zähler zeigt die QSOs der Aktivierung (POTA 10, SOTA 4, WWFF 44).

# Benachrichtigungen

SHACK-SERVER prüft jeden neuen Spot – auch wenn kein Browser offen ist – und schickt bei Treffern eine Push-Nachricht aufs Handy. Dafür wird die kostenlose App **ntfy** verwendet.

![Benachrichtigungen](../images/screenshots/11-settings-notifications.jpg)

## Einrichten

1. App **ntfy** installieren (Android oder iOS).
2. **Settings → Watch list notifications**: *Push notifications* ankreuzen, mit **Suggest** einen schwer erratbaren Topic-Namen erzeugen, **Save**.
3. In der ntfy-App: *Subscribe to topic* mit demselben Topic-Namen (Server ntfy.sh).
4. **Send test**.

**Sperrzeit** (Standard 15 Minuten) verhindert wiederholte Alarme derselben Station, **Ruhezeiten** unterdrücken Nachrichten in der Nacht. Unter **Link** trägt man die Adresse des eigenen SHACK-SERVER ein; ein Tipp auf die Nachricht öffnet ihn.

## Watch-Liste

Die Glocke 🔔 neben jedem Rufzeichen der Watch-Liste schaltet die Push-Nachricht für dieses Rufzeichen ein oder aus. Beispiel: `FW3GT DETECTED – 14.001 MHz CW – Wallis & Futuna – via RBN`.

## New – "needed" Callsigns

**Settings → New – "needed" callsigns** meldet Stationen, die man noch braucht – ohne Rufzeichen einzutragen. Verglichen wird mit dem Log nach DXCC-Gebiet; Kanarische Inseln, asiatisches Russland und so weiter zählen separat.

- Stufen: **NEW COUNTRY**, **NEW BAND COUNTRY**, optional **NEW BAND** und **NEW MODE** für eine schon gearbeitete Station.
- Filter: Bänder, Modes, Mindest-Score, *nur wenn in meiner Region gehört*.
- Sperrzeit pro Land und Band: Ein Pileup meldet sich nur einmal.

## Heard near you

Eine Station gilt als **in der Nähe gehört** (NEAR), wenn ein Spotter im eingestellten Umkreis des eigenen QTH (Standard 1000 km) sie in den letzten 15 Minuten auf diesem Band gemeldet hat. Quellen sind der komplette RBN-Datenstrom, die Spotter der DX-Cluster und optional der **PSK Reporter** für FT8, FT4 und andere digitale Modes.

# WSJT-X

QSOs, die in **WSJT-X** oder **JTDX** geloggt werden, übernimmt SHACK-SERVER automatisch ins Log und lädt sie wie alle anderen QSOs hoch.

1. **Settings → WSJT-X**: *Receive QSOs from WSJT-X / JTDX* ankreuzen, Port (Standard 2237).
2. In WSJT-X: *Settings → Reporting → UDP Server* = IP-Adresse des SHACK-SERVER, Port wie oben, *Accept UDP requests* ankreuzen.

Teilen sich mehrere Programme (JTAlert, GridTracker) den Datenstrom, trägt man an beiden Orten dieselbe Multicast-Adresse ein, zum Beispiel 224.0.0.1.

# Antennenrotor

SHACK-SERVER dreht die Antenne über Hamlib. Unterstützt werden alle Steuergeräte, die Hamlib kennt, zum Beispiel Yaesu GS-232, SPID Rot2Prog, Hy-Gain DCU-1, ERC und K3NG.

1. **Settings → Rotator** → **Use a rotator** ankreuzen.
2. **Controller on a serial port**: Hersteller, Modell und Schnittstelle wählen (Baudrate meist *Model default*).
   Oder **Existing rotctld**: Host und Port eines bereits laufenden `rotctld`, zum Beispiel gemeinsam mit PSTRotator oder N1MM.
3. **Test** zeigt die aktuelle Antennenrichtung.
4. **Save**.

Danach erscheint im Dashboard der Kompass. Ein Klick auf den **AZ**-Wert eines Spots dreht die Antenne; die Spot-Details (VIEW) bieten Short Path und Long Path.

# Remote-Audio: die richtige Soundkarte

Das Empfangs-Audio des Transceivers (Remote-Audio im Browser, CW-Decoder, Baken, DX Hunter über den TRX) kommt von seiner USB-Soundkarte. Alle Yaesu-Geräte melden sich als „USB Audio CODEC“: Hängen zwei davon am Pi (z. B. FTDX10 und FTX-1), heissen sie CODEC und CODEC_1 – und nach einem Neustart kann die Reihenfolge wechseln. Dann hört SHACK-SERVER die Soundkarte des anderen Geräts, und das Remote-Audio bleibt still (die Anzeige oben auf der Remote-Seite zeigt etwa „RX AUDIO · −69 dB“).

Unter **Settings → Station → Remote audio** stehen alle Soundkarten mit Aufnahme-Eingang. **Test levels** nimmt von jeder eine Sekunde auf und zeigt den Pegel – die Karte des Transceivers zeigt einen deutlichen Pegel (Bandrauschen genügt), die anderen bleiben um −70 dB oder tiefer. Die richtige Karte anwählen und **Use the selected card**: Gespeichert wird der USB-Anschluss der Soundkarte, die Wahl bleibt nach einem Neustart richtig. Die Remote-Seite zeigt oben laufend „RX AUDIO · Pegel“.

# Audio-Mixer

Der **SHACK AUDIO MIXER** ist ein eigener Raspberry Pi, der das Empfangs-Audio von bis zu vier Transceivern auf Lautsprecher und Kopfhörer mischt. Er hat ein eigenes Kurzhandbuch (siehe unten). SHACK-SERVER liest per CAT, welcher Transceiver gerade sendet – bei allen eingerichteten Transceivern, nicht nur beim aktiven – und meldet es dem Mixer. Der Mixer schaltet währenddessen seine Empfänger stumm, sodass man das eigene Signal nicht laut über die anderen Empfänger im Shack hört (**TX-Mute**).

## Einrichten

Die Einstellung steht unter **Settings → Tab Station → Audio mixer**.

1. **Report the transmit state to the audio mixer** ankreuzen.
2. **Mixer address**: `audiomix.local` (Standard) oder die IP-Adresse des Mixers, z. B. `192.168.1.60`. **Port**: 8080 (Standard des Mixers).
3. **Test** drücken. Ist der Mixer erreichbar, erscheint *Connected – channels: …* mit den Kanalnamen aus dem Mixer.
4. Unter **Transceiver → channel** bei jedem Transceiver den Mixer-Kanal wählen, an dem sein Empfangs-Audio hängt (1–4, oder keiner). Die Liste zeigt die Namen aus dem Mixer. Sendet ein Transceiver, erscheint neben seinem Namen ein rotes **TX** – so lässt sich die Zuordnung prüfen.
5. **Save Settings**.

Funktioniert `audiomix.local` nicht (manche Router oder Windows-PCs lösen `.local`-Namen nicht auf), die IP-Adresse eintragen und sie im Router dem Mixer fest zuweisen.

Den Sendezustand melden FTDX10, FTX-1, RGO ONE, QMX / QMX+, IC-7300, IC-7600, IC-7610 und Transceiver über Hamlib.

## Welche Kanäle stumm werden

Das legt man **im Mixer** fest, pro Kanal im Feld **EINGÄNGE** unter **TX-MUTE**:

| TX-MUTE | Der Kanal wird stumm, … |
|---|---|
| **AUS** | nie |
| **EIGEN** | wenn der Transceiver dieses Kanals sendet |
| **ALLE** (Standard) | sobald irgendein Transceiver sendet |

In der Praxis ist **ALLE** meist richtig: Der sendende Transceiver schaltet seinen eigenen Empfänger meist selbst stumm, die anderen Empfänger im Shack hören das starke eigene Signal aber laut.

## Zeitverhalten

- SHACK-SERVER schaut zehnmal pro Sekunde nach dem Sendezustand. Wie schnell ein Transceiver ihn liefert, hängt vom Treiber ab; die ersten 0,2–0,4 s einer Sendung können noch hörbar sein.
- Jede Änderung geht sofort an den Mixer, sonst wiederholt SHACK-SERVER den Zustand alle 2 Sekunden.

## Wenn der Mixer nicht erreichbar ist

- In **Settings → Audio mixer** steht der Grund, z. B. *host name not found*, *connection refused (mixer not running?)* oder *no answer (timeout)*. Das Server-Log meldet es einmal mit `AUDIO MIXER: …`.
- SHACK-SERVER arbeitet normal weiter: CAT, Spots und alle anderen Funktionen sind nicht betroffen. Er versucht es alle 5 Sekunden erneut; sobald der Mixer wieder da ist, steht *AUDIO MIXER: connected* im Log.
- **Kein Empfänger bleibt hängen:** Ein gemeldetes Senden gilt im Mixer nur 10 Sekunden. Kommt keine neue Meldung (SHACK-SERVER aus, Netz weg), hebt der Mixer die Stummschaltung selbst auf.
- Schaltet man die Funktion aus oder trägt einen anderen Mixer ein, meldet SHACK-SERVER dem bisherigen Mixer zuerst „niemand sendet“.

## Kurzhandbuch SHACK AUDIO MIXER

Aufbau, Anschluss der Funkgeräte und Bedienung des Mixers beschreibt das eigene Kurzhandbuch `AUDIO-MIXER_Kurzhandbuch_DE.pdf` unter <https://github.com/cgraf63/SHACK-SERVER/releases/tag/manual>. Für den Mikrofon-Sprachprozessor gibt es ebenda das Kurzhandbuch `VOICE-PROC_Kurzhandbuch_DE.pdf`.

# Telnet-Server / DX-Cluster auf Port 8000

SHACK-SERVER ist auf Port **8000** selbst ein DX-Cluster und lässt sich so in andere Logprogramme einbinden – mit allen zusammengeführten Spots. Als Adresse die IP-Adresse oder den Namen des SHACK-SERVER angeben, Port 8000; beim Login das eigene Rufzeichen. Ein Passwort ist nicht nötig.

# Netzwerk und System

![Netzwerk](images/network.jpg)

Die Seite **Network** zeigt Netzwerk und Systemzustand des Raspberry Pi. Für unterwegs gibt es einen **WLAN-Suchlauf**: verfügbare WLANs anzeigen und sich mit einem verbinden.

Unter den Systemaktionen lassen sich SHACK-SERVER neu starten, der Raspberry Pi neu starten und ausschalten.

## Zugriff von unterwegs

SHACK-SERVER hat keine eigene Anmeldung. Für den Zugriff aus dem Internet deshalb nie einfach einen Port im Router weiterleiten, sondern einen geschützten Weg verwenden, zum Beispiel **Cloudflare Access**: Nur freigegebene Personen kommen nach einer Anmeldung durch. Die Einrichtung beschreibt die Installationsanleitung. Dasselbe gilt für die Handy-App unterwegs und das Mikrofon-Audio, das `https://` braucht.

# Settings

Die Settings öffnet man über **Settings** in der Seitenleiste. Links stehen fünf **Tabs** – Station, Spots & DX, Operating, Log, System –, rechts die Abschnitte des gewählten Tabs. **Save Settings** speichert alle Tabs zusammen; beim nächsten Öffnen erscheint der zuletzt benutzte Tab.

| Tab | Abschnitt | Inhalt | Kapitel |
|---|---|---|---|
| Station | Station | Rufzeichen, Name, Locator, Klub; Link zum Setup-Assistenten (auch für das QRZ.com-Login) | [Erste Schritte](#erste-schritte) |
| Station | Transceivers | Transceiver einrichten, testen, aktivieren | [Station und Transceiver](#station-und-transceiver) |
| Station | Rotator | Antennenrotor | [Antennenrotor](#antennenrotor) |
| Station | Audio mixer | Empfänger des SHACK AUDIO MIXER beim Senden stummschalten | [Audio-Mixer](#audio-mixer) |
| Spots & DX | DX Sources | DX-Cluster (DXSpider), DX Summit, HolyCluster ein- und ausschalten, eigene Cluster hinzufügen | [DX- und Live-Spots](#dx--und-live-spots) |
| Spots & DX | Watch list notifications | Push-Nachrichten, Sperrzeit, Ruhezeiten | [Benachrichtigungen](#benachrichtigungen) |
| Spots & DX | New – "needed" callsigns | Meldungen für neue Länder und Bänder, Heard near you | [Benachrichtigungen](#benachrichtigungen) |
| Spots & DX | Best Opportunity | Modes und maximales Alter der Spots für die Kachel oben im Dashboard | [Best Opportunity](#best-opportunity) |
| Operating | WSJT-X | QSOs aus WSJT-X / JTDX übernehmen | [WSJT-X](#wsjt-x) |
| Operating | Split & CW | automatischen Split, CW-Seitenband (CW-U / CW-L), interner Tuner, CW-Zeilen (Decoder / Encoder), CW-Tempo | [Split](#split) |
| Log | Log Uploads | QRZ.com, Club Log, LoTW pro Rufzeichen | [Online-Logbücher](#online-logbücher) |
| System | Backup | tägliche Sicherung nach Dropbox / NAS | [Backup](#backup) |
| System | Software update | neue Version installieren | [Updates](#updates) |
| System | Optional Modules | RBN & Memory, SDR | [RBN & Memory](#rbn-memory), [SDR](#sdr-sdrplay-rsp1b) |

Zugangsdaten (Passwörter, API-Schlüssel) bleiben auf dem SHACK-SERVER und werden nie an den Browser zurückgeschickt. Ein leeres Passwortfeld heisst: Das gespeicherte Passwort bleibt.

# Backup

**Settings → Backup** sichert QSO- und Contest-Log, Einstellungen und Transceiver einmal täglich zur eingestellten Uhrzeit. Wie viele Sicherungen aufbewahrt werden, ist einstellbar.

- **Dropbox, Google Drive, OneDrive …** über *rclone*. Das Ziel wird einmal auf dem Pi eingerichtet (siehe Installationsanleitung), danach in den Settings zum Beispiel `dropbox:SHACK-SERVER` eintragen und **Test** drücken.
- **NAS (SMB)**: Adresse, Freigabe, Ordner, Benutzer und Passwort des NAS. **Test** prüft den Zugriff.

**Backup now** sichert sofort. Die letzten drei Sicherungen bleiben zusätzlich auf dem Pi. Das Wiederherstellen beschreibt die Installationsanleitung.

# Datenimport und -export

**ADIF** ist das zentrale Austauschformat für Logdaten. Der Import übernimmt bestehende QSOs in den SHACK-SERVER, der Export erlaubt die Weiterverwendung in anderen Logprogrammen (siehe [QSO-Log](#qso-log)).

**Cabrillo** wird für Contest-Logs verwendet und enthält nur die gewählte Contest-Gruppe (siehe [Contest](#contest)).

# Diagnostics

![Diagnostics](images/diagnostics.jpg)

Die Seite **Diagnostics** zeigt den Zustand von SHACK-SERVER: Verbindungen zu den DX-Clustern, CAT, Probleme mit externen Diensten (SOTA, POTA, QRZ.com, Uploads) und Rufzeichen, zu denen QRZ.com keinen Eintrag findet. **Run System Check** startet eine aktuelle Prüfung.

![System Check](images/diagnostics-check.jpg)

# Bandplan

Unter **Bandplan** in der Seitenleiste stehen die Bandpläne von 160 m bis 70 cm.

![Bandplan](images/bandplan.jpg)

# Anhang

## Begriffe

| Begriff | Bedeutung |
|---|---|
| ADIF | Amateur Data Interchange Format – Austauschformat für Logdaten |
| Cabrillo | Standardformat für Contest-Logs |
| CAT | Computer Aided Transceiver – Steuerung eines Transceivers durch Software |
| CI-V | Steuerprotokoll von Icom |
| Club Log | Online-Logbuch und DXCC-Auswertung |
| DXCC | DX Century Club – Liste der 340 DXCC-Gebiete |
| Hamlib | Bibliothek zur Steuerung von Transceivern und Rotoren |
| LoTW | Logbook of the World der ARRL – elektronische QSL-Bestätigung |
| NOAA | National Oceanic and Atmospheric Administration, USA |
| ntfy | kostenloser Dienst für Push-Nachrichten aufs Handy |
| POTA | Parks on the Air |
| PSK Reporter | Netz von Empfangsstationen für digitale Modes |
| QRZ.com | Rufzeichen-Datenbank und Online-Logbuch |
| RBN | Reverse Beacon Network |
| SCP | Super Check Partial – Liste aktiver Rufzeichen |
| SIDC | Solar Influences Data Analysis Center, Brüssel |
| SOTA | Summits on the Air |
| WWFF | World Wide Flora and Fauna |

## Adressen und Ports

| Adresse / Port | Zweck |
|---|---|
| `http://shack-server.local:3000` | Weboberfläche im Heimnetz (fertiges Image) |
| `/setup` | Setup-Assistent |
| `/m` | Handy-App |
| `/ftx1` | Fernsteuerung Yaesu FTX-1 |
| Port 3000 | Weboberfläche (HTTP) |
| Port 443 | Weboberfläche über HTTPS (mit Caddy, optional) |
| Port 8000 | eigener DX-Cluster (Telnet) |
| UDP 2237 | Empfang der QSOs aus WSJT-X / JTDX |
| `http://audiomix.local:8080` | SHACK AUDIO MIXER (eigener Pi), Sendezustand an `/api/tx` |
