---
title: VOICE PROC
subtitle: Kurzhandbuch
tagline: Mikrofon-Sprachprozessor für SSB
author: Christoph Graf, HB9ISO
lang: de
version: "0.1"
---

# Über dieses Kurzhandbuch {.unnumbered}

**VOICE PROC** ist ein Sprachprozessor für das SSB-Mikrofon: Noise Gate, Equalizer, Kompressor, De-Esser und Limiter, mit Spektrum und Pegelanzeigen im Browser. Er läuft **eigenständig** auf einem Raspberry Pi Zero 2 W (oder Pi 3/4/5) und braucht weder PC noch SHACK-SERVER.

Programm und technische Details: <https://github.com/cgraf63/MIC-VOICE-PROCESSOR>. Die aktuelle Fassung dieses Kurzhandbuchs: <https://github.com/cgraf63/SHACK-SERVER/releases/tag/manual>.

![Die Oberfläche: Spektrum mit EQ-Kurve, Pegel und Kompressor-Regelung, Karten der Module, Kette unten](images/voiceproc-ui.jpg)

# Aufbau

## Signalweg

```
Mikrofon ──XLR──> USB-Interface, Mic-In (z. B. Scarlett Solo)
         ──USB──> Pi Zero 2 W (Gate, EQ, Kompressor, De-Esser, Limiter)
         ──USB──> USB-Interface, Line-Out
         ───────> Abschwächer ≈ −34 dB ──> MIC-Buchse des Transceivers
```

- Das Mikrofon steckt im **USB-Interface**, z. B. Focusrite Scarlett Solo. Der Pi rechnet die Kette und gibt das Ergebnis über den Line-Ausgang desselben Interfaces aus.
- Ein **Abschwächer** bringt den Line-Pegel auf Mikrofonpegel: 4,7 kΩ in Reihe, 100 Ω gegen Masse (≈ −34 dB). Von dort über den vorhandenen Adapter in die **MIC-Buchse des Transceivers**.
- Die **PTT** bleibt, wie sie ist (Fussschalter oder Taste direkt am Transceiver). Der Pi hat keine Verbindung zum Transceiver, der USB-Anschluss des Transceivers bleibt frei für den PC.
- **Notfall-Bypass**: das Mikrofon direkt in den Adapter stecken. In der Oberfläche schaltet **BYPASS** die ganze Bearbeitung ab (gleiche Laufzeit, kein Klicken).

## Hardware

- **Raspberry Pi Zero 2 W** (ohne Bildschirm, Bedienung per Browser). Pi 3/4/5 gehen auch.
- **Focusrite Scarlett Solo** oder ein anderes USB-Interface mit Mikrofoneingang und Line-Ausgang. Am Scarlett: **Direct Monitor AUS, 48V AUS, Air AUS** (48V nur für Kondensatormikrofone).
- Abschwächer wie oben; optional ein 1:1-Trenntrafo gegen Brummen, Ferrite auf allen Kabeln.

Beim **Scarlett Solo 4. Generation** ist der XLR-Eingang Kanal 2 (Voreinstellung), bei der 3. Generation Kanal 1 (Einstellung in `/etc/default/voiceproc`).

## Erster Start

1. Das Image `voiceproc-<version>-arm64.img.xz` (Releases auf GitHub) mit dem **Raspberry Pi Imager** auf eine SD-Karte schreiben (*Eigenes Image verwenden*, keine Anpassungen nötig).
2. Karte einstecken, Interface per USB anschliessen, Pi einschalten. Der erste Start dauert 1–2 Minuten.
3. Nach etwa 1,5 Minuten erscheint das WLAN **VOICEPROC-Setup**: mit dem Handy verbinden, auf der Einrichtungsseite (sonst `http://10.42.0.1`) das eigene WLAN wählen, Passwort eingeben. Der Zero 2 W kann nur **2,4 GHz**.
4. Im Browser **http://voiceproc.local:8080/** öffnen.

Ohne erreichbares WLAN (portabel, Fieldday) bleibt der Hotspot offen und die Bearbeitung läuft trotzdem; die Oberfläche ist dann unter `http://10.42.0.1:8080/` erreichbar. Für die Fehlersuche ohne Bildschirm schreibt die WLAN-Einrichtung `voiceproc-log.txt` auf die Boot-Partition.

# Die Kette

Die Zeile **CHAIN** unten zeigt die Reihenfolge: **MIC → GATE → EQ → COMP → DE-ESS → LIMIT → Transceiver**. Jedes Modul lässt sich in seiner Karte mit **ACTIVE / OFF** einzeln abschalten.

## Noise Gate

Schliesst in Sprechpausen, damit Lüfter- und Raumgeräusche nicht über den Kompressor hochgezogen werden.

| Regler | Start | Bedeutung |
|---|---|---|
| THRESHOLD | −45 dB | darunter schliesst das Gate |
| RANGE | 25 dB | so stark wird abgesenkt (nicht ganz zu, klingt natürlicher) |
| ATTACK | 1 ms | Öffnen |
| HOLD | 150 ms | bleibt nach dem letzten Wort so lange offen |
| RELEASE | 200 ms | Schliessen |

THRESHOLD so einstellen, dass in der Anzeige **GATE** beim Sprechen **OPEN** steht und in Pausen **CLOSED**. Werden Wortenden abgeschnitten: THRESHOLD tiefer oder HOLD länger.

## Equalizer

Fünf Punkte: **HPF** (Hochpass), **LOW**, **MID**, **PRES** (Präsenz) und **LPF** (Tiefpass).

- Die Punkte im **SPECTRUM** mit der Maus **ziehen**: links/rechts = Frequenz, hoch/runter = Anhebung oder Absenkung (bei LOW, MID, PRES).
- **Mausrad** über einem Punkt ändert die Güte Q (Breite).
- In der Karte **EQUALIZER** lässt sich der gewählte Punkt mit Reglern fein einstellen.
- Der Bereich ausserhalb 300–2700 Hz ist abgedunkelt: Das überträgt der SSB-Sender ohnehin nicht.

Startwerte: HPF 120 Hz · LOW 250 Hz −4 dB · MID 1 kHz 0 dB · PRES 2 kHz +3,5 dB · LPF 2,9 kHz. Weniger Bass bringt mehr Leistung in die Verständlichkeit; die Präsenz um 2 kHz macht die Stimme durchsetzungsfähig.

**PRE / POST / BOTH** wählt, ob das Spektrum vor oder nach der Bearbeitung (oder beides) zeigt.

## Kompressor

Hebt leise Silben an und hält die Lautstärke gleichmässig – mehr mittlere Leistung bei gleicher Spitzenleistung.

| Regler | Start | Bedeutung |
|---|---|---|
| THRESHOLD | −26 dB | ab hier wird komprimiert |
| RATIO | 4:1 | wie stark |
| ATTACK | 5 ms | Reaktion auf Silbenanfänge |
| RELEASE | 100 ms | Rückkehr |
| MAKEUP | +8 dB | gleicht die Absenkung wieder aus |

Ziel: Der Ring **dB COMP GR** in **PROCESSING** zeigt beim normalen Sprechen **6–10 dB**. Mehr klingt gepresst und zieht Hintergrundgeräusche hoch; ab 12 dB wird der Ring gelb.

## De-Esser

Senkt scharfe S- und Zischlaute ab, die nach EQ und Kompressor sonst hervorstechen. **FREQUENCY** (Start 3 kHz, im Spektrum als **DS** markiert), **THRESHOLD** (−32 dB), **MAX REDUCTION** (4 dB). Anzeige **DE-ESS**: **IDLE** oder die aktuelle Absenkung.

## Limiter

Die letzte Stufe hält den Ausgang sicher unter **−1 dBFS**, damit das Interface nie übersteuert. Die Anzeige **LIMITER** zeigt **OK** oder **LIMITING**. Dauernd LIMITING heisst: MAKEUP des Kompressors zurücknehmen.

# Presets

Oben rechts stehen die Presets **DX**, **RAGCHEW** und **CONTEST**. Ein Klick lädt das Preset; **SAVE** speichert die aktuelle Einstellung im gewählten Preset (auf dem Pi, bleibt nach einem Neustart erhalten).

| Preset | Kompressor | EQ | Klang |
|---|---|---|---|
| **DX** | −30 dB · 6:1 · 3/80 ms · +11 dB | HPF 150 · LOW 300 Hz −5 · PRES 2,2 kHz +5 · LPF 2,7 kHz | dicht und durchsetzungsfähig für schwache Verbindungen und Pile-ups |
| **RAGCHEW** | −22 dB · 3:1 · 8/140 ms · +6 dB | HPF 100 · LOW 250 Hz −2 · PRES 2 kHz +2 · LPF 2,9 kHz | natürlich und angenehm für lange QSOs |
| **CONTEST** | −34 dB · 8:1 · 2/60 ms · +14 dB | HPF 200 · LOW 350 Hz −6 · MID 1,2 kHz +1 · PRES 2,3 kHz +6 · LPF 2,6 kHz | maximal verdichtet, nur für kurze Durchgänge |

Die Presets sind Startpunkte: An die eigene Stimme und das Mikrofon anpassen und mit **SAVE** speichern.

# Pegel richtig einstellen

Die Reihenfolge ist wichtig – von vorne nach hinten:

1. **Am Transceiver** den internen Sprachprozessor und den Mikrofon-EQ **ausschalten**. Sonst wird doppelt komprimiert.
2. **Gain am Scarlett**: normal ins Mikrofon sprechen und den Gain-Regler so stellen, dass der Ring am Regler grün bleibt und nur bei lauten Silben kurz gelb wird. In der Oberfläche zeigt **INPUT** dann etwa −20 bis −10 dBFS; rot (über −3 dBFS) ist zu viel.
3. **Gate**: THRESHOLD so, dass es in Pausen schliesst (siehe oben).
4. **Kompressor**: THRESHOLD so, dass **dB COMP GR** beim Sprechen 6–10 dB zeigt. MAKEUP so, dass **OUTPUT** bei −6 bis −3 dBFS liegt und der **LIMITER** nur selten LIMITING zeigt.
5. **Ausgang Scarlett**: Den Regler **OUTPUT** am Scarlett einmal fest einstellen (etwa Mitte) und nicht mehr verändern.
6. **Mikrofon-Gain am Transceiver** (beim FTDX10 *MIC GAIN*): In Betriebsart SSB, Meter auf **ALC**, an einer Dummy Load oder auf einer freien Frequenz sprechen. MIC GAIN so einstellen, dass die **ALC nur leicht ausschlägt** – etwa im unteren Drittel des ALC-Bereichs. Volle ALC bedeutet Übersteuerung und Splatter, auch wenn die Leistungsanzeige gut aussieht.
7. Gegenprobe: ein Rapport mit einer Station in der Nähe oder ein WebSDR; BYPASS ein und aus vergleichen.

Wird eine Einstellung im Pi geändert (z. B. ein anderes Preset), ändert sich die Lautstärke am Ausgang kaum, weil MAKEUP und Limiter den Pegel halten. Trotzdem nach einem Preset-Wechsel kurz auf die ALC schauen.

# Fehlersuche

| Beobachtung | Ursache / Abhilfe |
|---|---|
| Anzeige **KEIN AUDIO** | Interface nicht angeschlossen oder falscher Eingangskanal (Scarlett 4. Gen.: Kanal 2) |
| Man hört sich doppelt / mit Echo im Kopfhörer | **Direct Monitor** am Scarlett ausschalten |
| Brummen | Masseschleife: Trenntrafo im Ausgang, Ferrite, Pi und Transceiver an derselben Steckdosenleiste |
| HF im Audio (Brummen nur beim Senden) | Ferrite an Mikrofon-, USB- und Ausgangskabel; Abschwächer abgeschirmt aufbauen |
| Klingt gepresst, Hintergrundgeräusche laut | Kompressor zu stark: THRESHOLD höher oder RATIO kleiner (Ziel 6–10 dB GR) |
| Wortenden abgeschnitten | Gate: THRESHOLD tiefer, HOLD länger |
| ALC schlägt voll aus | MIC GAIN am Transceiver zurück, nicht den Ausgang des Pi verändern |
| `voiceproc.local` geht nicht | IP-Adresse im Router nachsehen; der Zero 2 W braucht ein 2,4-GHz-WLAN |
| Knacken / Aussetzer (xruns) | Blockgrösse in `/etc/default/voiceproc` erhöhen |

**Service-Zugang (SSH)**: SSH ist aus. Eine Textdatei `voiceproc-access.txt` mit `user=admin` und `password=…` auf die Boot-Partition legen; beim nächsten Start legt der Pi den Benutzer an und schaltet SSH ein (`ssh admin@voiceproc.local`).
