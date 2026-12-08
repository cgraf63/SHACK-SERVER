---
title: SHACK AUDIO MIXER
subtitle: Kurzhandbuch
tagline: Vier Empfänger – ein Kopfhörer
author: Christoph Graf, HB9ISO
lang: de
version: "0.1"
---

# Über dieses Kurzhandbuch {.unnumbered}

Der **SHACK AUDIO MIXER** mischt das Empfangs-Audio von bis zu vier Funkgeräten auf Lautsprecher und Kopfhörer. Er läuft auf einem eigenen Raspberry Pi mit einem Behringer UMC404HD und gehört zur SHACK-SERVER-Familie. Bedient wird er im Browser.

Dieses Kurzhandbuch beschreibt Aufbau, Anschluss und Bedienung. Programm und technische Details: <https://github.com/cgraf63/4Channel-SDR-Audiomixer>. Die aktuelle Fassung dieses Kurzhandbuchs: <https://github.com/cgraf63/SHACK-SERVER/releases/tag/manual>.

![Die Oberfläche: vier Kanalzüge und Master, Spektrum, Eingänge, Bandpass / Notch / AGC des gewählten Kanals](images/audiomix-ui.jpg)

# Aufbau

## Hardware

- **Raspberry Pi 4** (Pi 5 geht auch; ein Zero 2 W läuft mit grösserer Blockgrösse)
- **Behringer UMC404HD**: 4 Line-Eingänge, 4 Ausgänge, 48 kHz, per USB am Pi
- pro analogem Eingang ein **NF-Übertrager 1:1** (600 Ω : 600 Ω) als Trenntrafo gegen Brummschleifen
- Ferrite auf allen Kabeln

Einstellungen am UMC404HD:

- Regler **MIX** ganz auf **PLAYBACK**. Sonst hört man die Eingänge zusätzlich direkt und ungefiltert.
- Eingänge 1 und 2: Schalter **LINE/INST** auf **LINE**.
- Die Eingangsregler so stellen, dass die Spitzen in der Oberfläche (Feld **EINGÄNGE**) bei etwa −18 dBFS liegen und nie rot werden.
- Lautsprecher an die Ausgänge **1/2**, Kopfhörer an **3/4**. Prüfen, welche Ausgänge die Kopfhörerbuchse des UMC404HD wiedergibt; gibt sie 1/2 wieder, einen separaten Kopfhörerverstärker an 3/4 hängen.

## Bis zu vier Kanäle

Jeder der vier Kanäle bekommt sein Audio auf einem von zwei Wegen:

**Analog über Trenntrafo** an einem Eingang des UMC404HD. Abgegriffen wird ein Ausgang mit festem Pegel (DATA OUT, ACC) oder der Kopfhörer- bzw. Lautsprecherausgang. Die Sekundärseite des Übertragers geht symmetrisch auf Spitze/Ring der 6,3-mm-Klinke. Bei Kopfhörer- oder Lautsprecherausgängen den Lautstärkeregler am Funkgerät einmal einstellen und dann stehen lassen; die AGC im Mixer gleicht kleinere Unterschiede aus.

| Kanal | Beispiel | Abgriff |
|---|---|---|
| 1 | FTDX10 | DATA OUT, Pin 5 am RTTY/DATA-Anschluss (fester Pegel) |
| 2 | RGO ONE | ACC1 oder externer Lautsprecher-Ausgang |
| 3 | FTX-1 | Buchse mit festem Pegel, sonst Kopfhörer |
| 4 | QMX+ | Kopfhörer |

**Über die USB-Soundkarte des Funkgeräts**, direkt am Pi angesteckt. Das spart den Trenntrafo. Der Mixer gleicht den eigenen Takt des Funkgeräts aus (Tempo ±0,5 %, unhörbar); das Gerät muss 48 kHz können, was bei Funkgeräten üblich ist.

> **Wichtig:** Ein USB-Audiogerät kann nur *ein* Rechner gleichzeitig nutzen. Hängt die USB-Soundkarte des Funkgeräts am Pi des Mixers, steht sie **WSJT-X am PC nicht mehr zur Verfügung**. Für Funkgeräte, die am PC für FT8 & Co. gebraucht werden, den analogen Weg wählen.

Der Mixer hört nur zu: Er hat keine Verbindung zu PTT oder CAT. Das Mikrofon bleibt bewusst getrennt (siehe Kurzhandbuch **VOICE PROC**).

## Erster Start

1. Das Image `audiomix-<version>-arm64.img.xz` (Releases auf GitHub) mit dem **Raspberry Pi Imager** auf eine SD-Karte schreiben (*Eigenes Image verwenden*, keine Anpassungen nötig).
2. Karte einstecken, UMC404HD per USB anschliessen, Pi einschalten. Der erste Start dauert 1–2 Minuten.
3. **Mit Netzwerkkabel** weiter zu Schritt 4. **Ohne Kabel** erscheint nach etwa 1,5 Minuten das WLAN **AUDIOMIX-Setup**: mit dem Handy verbinden, auf der Einrichtungsseite (sonst `http://10.42.0.1`) das eigene WLAN wählen und das Passwort eingeben.
4. Im Browser **http://audiomix.local:8080/** öffnen.

Ohne erreichbares WLAN (Fieldday) bleibt der Hotspot offen, der Mixer läuft trotzdem; die Oberfläche ist dann unter `http://10.42.0.1:8080/` erreichbar. Für die Fehlersuche ohne Bildschirm schreibt die WLAN-Einrichtung `audiomix-log.txt` auf die Boot-Partition der SD-Karte.

# Setup der Kanäle

**SETUP** oben rechts oder ein Doppelklick auf einen Kanalnamen öffnet das Setup. Pro Kanal:

- **NAME** (bis 12 Zeichen) – erscheint überall in der Oberfläche
- **FARBE** – Lime, Petrol, Orange oder Pink; Kanalzug, Eingangszeile und Spektrum erscheinen in dieser Farbe
- **QUELLE** – ein Eingang des UMC404HD oder ein USB-Audiogerät mit Kanalwahl. Der Status zeigt, ob die Quelle läuft. **GERÄTE NEU SUCHEN** nach dem Einstecken eines Geräts.

USB-Geräte werden mit ihrem Namen gespeichert; die Zuordnung bleibt nach einem Neustart oder Umstecken erhalten. Wird ein USB-Gerät abgezogen, wird nur sein Kanal still.

# Bedienung

## Kanalzüge

Oben stehen die vier Kanalzüge. Ein Klick auf einen Kanalzug wählt ihn für das grosse Spektrum und die Detailkarten unten.

| Element | Funktion |
|---|---|
| **SSB / CW / DIGI** | Voreinstellung für Bandpass und AGC-Regelzeit: SSB 250–2800 Hz, CW 450–950 Hz, DIGI 100–3200 Hz |
| **VOL** (Fader) | Lautstärke −∞ bis +10 dB. Doppelklick = 0 dB, Mausrad = 0,5-dB-Schritte. Daneben Pegel, AGC-Verstärkung und Eingangspegel |
| **PAN** | Position im Stereobild. Startwerte L60 · L20 · R20 · R60, damit sich die Geräte im Kopfhörer räumlich trennen |
| **MUTE** | Kanal stumm |
| **SOLO** | Sobald ein Kanal auf SOLO steht, hört man nur noch die Solo-Kanäle |
| **AGC** | automatische Pegelregelung ein/aus (Einstellungen in der Karte AGC unten) |
| **TX** | leuchtet, wenn das Funkgerät dieses Kanals sendet (Meldung vom SHACK-SERVER) |

Fader, Mute und Pan werden pro Audioblock weich übergeblendet – es klickt nicht. Der Pi speichert alle Einstellungen 3 Sekunden nach der letzten Änderung.

## Spektrum mit Bandpass und Notch

Das grosse **SPECTRUM** zeigt den gewählten Kanal von 0 bis 4 kHz: **IN** vor dem Filter, **FILTER** danach, **BOTH** beides, dazu die Filterkurve.

- **Bandpass**: die Flanken **LO** und **HI** ziehen; die Mitte ziehen verschiebt den Durchlass; das Mausrad ändert die Breite. Hoch- und Tiefpass sind steil (48 dB/Oktave).
- **Notch**: ein **Doppelklick auf einen Pfeifton** setzt die Kerbe. In der Karte **NOTCH** lassen sich **FREQUENZ** (100–3900 Hz) und **GÜTE Q** (1–40; hohe Güte = schmale Kerbe) fein einstellen.

Die Karten unten zeigen für den gewählten Kanal **BANDPASS** (Voreinstellung, untere und obere Grenze), **NOTCH** und **AGC**:

- **ZIELPEGEL** – auf diesen Pegel regelt die AGC
- **MAX. VERSTÄRKUNG** – mehr hebt sie nicht an
- **SCHWELLE** – darunter bleibt die Verstärkung stehen, damit das Rauschen in Sendepausen nicht hochgezogen wird
- **REGELZEIT** – **FAST** (150 ms, für CW/DIGI) oder **SLOW** (800 ms, für SSB)

## Master

Rechts oben im Feld **MASTER**:

- getrennte Fader für **SPEAKER** (Ausgänge 1/2) und **PHONES** (3/4)
- **SPK** und **PHONES** schalten den jeweiligen Ausgang ein und aus
- **MONO** mischt beide Seiten zusammen (z. B. für einen einzelnen Lautsprecher)
- **LIMIT** leuchtet, wenn der Limiter eingreift: Er hält die Ausgänge unter −1 dBFS und schützt Ohren und Lautsprecher

**MUTE ALL** oben rechts schaltet alles stumm.

## Eingänge: Trim und TX-MUTE

Das Feld **EINGÄNGE** zeigt pro Kanal den Eingangspegel.

- **TRIM** (±20 dB) gleicht die Eingänge untereinander ab – nachdem die Regler am UMC404HD grob stimmen (Spitzen bei etwa −18 dBFS).
- **TX-MUTE** legt fest, wann der Kanal beim Senden stumm wird:

| TX-MUTE | Der Kanal wird stumm, … |
|---|---|
| **AUS** | nie |
| **EIGEN** | wenn das Funkgerät dieses Kanals sendet |
| **ALLE** (Standard) | sobald irgendein Funkgerät sendet |

**ALLE** ist meist richtig: Das sendende Funkgerät schaltet seinen eigenen Empfänger meist selbst stumm, die anderen Empfänger im Shack hören das starke eigene Signal aber laut.

# Stummschalten beim Senden mit SHACK-SERVER

Den Sendezustand meldet der **SHACK-SERVER**. Er liest per CAT bei allen eingerichteten Funkgeräten mit, wer gerade sendet. Einrichtung im SHACK-SERVER unter **Settings → Station → Audio mixer**:

1. **Report the transmit state to the audio mixer** ankreuzen.
2. **Mixer address** `audiomix.local` (oder die IP-Adresse des Mixers), **Port** 8080, **Test**.
3. Bei jedem Transceiver den Mixer-Kanal wählen, **Save Settings**.

Nur der SHACK-SERVER muss den Mixer kennen; der Mixer wartet nur auf Meldungen. Die ersten 0,2–0,4 s einer Sendung können noch hörbar sein. Bleibt die Meldung 10 Sekunden aus (SHACK-SERVER aus, Netz weg), hebt der Mixer die Stummschaltung selbst auf – ein Empfänger bleibt nie hängen.

Zum Testen ohne Funkgerät: **TX** am Kanalzug anklicken oder `http://audiomix.local:8080/api/tx?ch=1&on=1` im Browser öffnen.

# Fehlersuche

| Beobachtung | Ursache / Abhilfe |
|---|---|
| Anzeige **KEIN AUDIO** | UMC404HD nicht angeschlossen oder ohne Strom. Der Pi sucht alle 5 Sekunden neu. |
| Man hört die Eingänge ungefiltert doppelt | Regler **MIX** am UMC404HD nicht ganz auf PLAYBACK |
| Brummen | Trenntrafo fehlt oder ist überbrückt, Masseschleife über USB/Netzteil; Ferrite setzen |
| Eingang rot / verzerrt | Eingangsregler am UMC404HD zurücknehmen (Spitzen ≈ −18 dBFS), dann TRIM |
| Kanal mit USB-Quelle still | Gerät abgezogen oder nicht erkannt: **SETUP → GERÄTE NEU SUCHEN** |
| WSJT-X findet die Soundkarte des Funkgeräts nicht | Sie hängt am Pi des Mixers – für dieses Gerät den analogen Weg nehmen |
| `audiomix.local` geht nicht | IP-Adresse des Mixers im Router nachsehen und fest zuweisen |
| Kein Stummschalten beim Senden | Im SHACK-SERVER unter **Settings → Audio mixer** den Status und die Kanalzuordnung prüfen; TX-MUTE des Kanals nicht auf AUS |

**Service-Zugang (SSH)**: SSH ist aus. Eine Textdatei `audiomix-access.txt` mit `user=admin` und `password=…` auf die Boot-Partition legen; beim nächsten Start legt der Pi den Benutzer an und schaltet SSH ein (`ssh admin@audiomix.local`).
