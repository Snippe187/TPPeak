# TPPeak – Xiaomi Mi Router 4A Gigabit (R4A)

## Gerät
MediaTek MT7621 (880 MHz, 2 Kerne / 4 Threads), 128 MB RAM, 16 MB Flash, 2,4 + 5 GHz WLAN, 3 Ethernet-Ports.
Ziel: OpenWrt `ramips/mt7621`.

**Vor dem Bauen die Hardware-Revision klären.** OpenWrt kennt zwei Profile mit verschiedenen
WLAN-Treibern: `xiaomi_mi-router-4a-gigabit` und `xiaomi_mi-router-4a-gigabit-v2`.
Ein falsches Image kann das Gerät unbrauchbar machen.

Stand 2026-12-01 für das vorgesehene Gerät: Hinweise auf **v1** (die Original-Firmware meldet für 5 GHz
einen MT7612). Flash-Chip und Partitionen sind noch **nicht** am Gerät ausgelesen. Vor dem Flashen
per Shell bestätigen.

## Status (2026-12-01)
Grundgerüst. Die Oberfläche läuft mit dem Entwicklungsserver (simuliertes Backend).
In GitHub Actions: Backend in einem OpenWrt-25.12.6-Container (x86_64, Beispielkonfiguration)
449 von 449 Prüfungen bestanden (alle bisherigen Module bis WireGuard; kein echtes WLAN, kein
Datenverkehr); das v1-Image lässt sich bauen
(8 716 878 Bytes mit allen bisherigen Paketen).
**Nicht getestet:** Oberfläche zusammen mit dem echten Backend im Browser, uci-defaults, WLAN,
Start des Images, alles auf echter Hardware.

## Startseite
Erreichbar über das Logo (und direkt nach der Anmeldung), bewusst ohne Eintrag in der Seitenleiste.
Live-Diagramme für CPU, Arbeitsspeicher, Download und Upload am WAN-Port, dazu Laufzeit, Systemlast
und Betriebsart. Abfrage alle 2 Sekunden, nur bei sichtbarer Seite; Verlauf nur im Browser. Solange
die Seite offen und sichtbar ist, läuft die Anmeldung nicht ab. Am echten Gerät zu prüfen: ob die
Zähler des WAN-Ports bei Hardware-Offloading stimmen.

## Funktionen
| Nr. | Modul | Funktion | Stand |
|---|---|---|---|
| 1 | `setup` | Einrichtungsassistent (AP, Router, Sicherung einspielen) | Grundgerüst |
| 2 | `system` | Admin-Passwort getrennt vom WLAN-Passwort | gebaut |
| 3 | `system` | Access Point / Router umschaltbar; dazu Geräteinfo, Hostname, Neustart, Werkseinstellung (mit Admin-Passwort), Systemprotokoll | gebaut; Backend im Container getestet (erfolgreiche Werkseinstellung bewusst nicht), echtes Zurücksetzen nur am Router prüfbar |
| 4 | `radios` | 2,4 / 5 GHz einzeln, Zeitplan, Funkkanal, Umgebungs-Scan mit Kanalempfehlung | gebaut; Auswertung im Container getestet, der Scan selbst nur am Router prüfbar |
| 5 | `guest` | Gastnetz | gebaut, Router- und AP-Modus, nur IPv4; nur im Container getestet |
| 6 | `devices` | Geräteliste: Name, Kategorie, Blacklist/Whitelist, Verlauf | gebaut; im Container getestet |
| 7 | `leases` | Feste IP-Zuweisungen (Liste startet leer) | gebaut, nur Router-Modus; nur im Container getestet |
| 8 | `wireguard` | Fernzugriff: VPN-Server, Clients mit auf dem Gerät erzeugten Schlüsseln, Konfiguration einmalig angezeigt mit QR-Code (Bibliothek eingebunden) | gebaut, nur Router-Modus; Backend im Container getestet; QR-Code noch nicht mit einem Handy gescannt |
| 9 | `qos` | Priorisierung: Bandbreite begrenzen, gleichmäßig verteilen, Geräte beim Hochladen bevorzugen | gebaut, nur Router-Modus; im Container getestet; Anwendungsprofile (nur Upload, nach Protokoll und Port) gebaut, Wirkung am Router ungeprüft |
| 10 | `adblock` | Werbe-/Tracker-Blocker (DNS, Hosts-Listen, Ausnahmen) | gebaut; im Container getestet; wirkt nur bei Geräten mit diesem Gerät als DNS-Server |
| 11 | `parental` | Kindersicherung: Profile, Internet-Pause nach Zeitplan und von Hand, Webseiten-/Kategorie-Sperren, Erwachsenenfilter über Familien-DNS | gebaut, nur Router-Modus; im Container getestet |
| 12 | `netmap` | Netzwerkkarte | gebaut (SVG, aktualisiert alle 5 s); im Container getestet |
| 13 | `schedules` | Zeitpläne | Baustein gebaut und in `radios` und `parental` genutzt; Übersichtsseite (nur Anzeige) gebaut, Backend im Container getestet |
| 14 | `security` | Hinweise bei unbekannten Geräten und vielen SSH-Fehl-Anmeldungen, Symbol in der Kopfzeile | gebaut; im Container getestet; Fehl-Logins der Weboberfläche werden nicht erfasst |
| 15 | `speedtest` | Speedtest mit Verlauf | gebaut; Rechnung und Ablauf im Container getestet, echte Messung nur am Router prüfbar |
| 16 | `backup` | Sicherung, wöchentlich, auch SMB | gebaut: manuell, verschlüsselt (Passwort), Netzwerkziel (SMB) und wöchentlich; Backend im Container getestet (ohne echte Freigabe), SMB-Verbindung nur am Router prüfbar |
| 17 | `mesh` | Mesh / Roaming (Gruppe per Kabel, 802.11r/k/v, usteer) | gebaut, im Container getestet; kein Funk-Mesh; nicht mit zwei echten Geräten erprobt |
| 18 | `peers` | TPPeak-Geräte im Netzwerk | gebaut (mDNS über umdns, Geräteangaben von `tppeak.info` des Geräts selbst); Auswertung im Container getestet, Erkennung zwischen zwei echten Geräten ungetestet |
| 19 | `update` | Update-Prüfung gegen GitHub | gebaut als reiner Hinweis (Version vergleichen, Symbol in der Kopfzeile, Link zur Release-Seite); **keine Installation** (Signaturprüfung und veröffentlichte Images fehlen); Auswertung im Container getestet, Abruf von GitHub erst nach dem Push prüfbar |

## Entwickeln ohne Gerät
Node 20 oder neuer, keine Abhängigkeiten, kein Build-Schritt. In diesem Ordner:

```sh
node dev/server.mjs               # Einrichtungsassistent
node dev/server.mjs --configured  # Verwaltung; jedes Passwort wird angenommen
node --test tests/ui.test.mjs
```
Adresse: <http://127.0.0.1:8087>

## Bauen
`build/build.sh` nutzt den OpenWrt ImageBuilder (Linux).
Vorgesehen ist OpenWrt 25.12.6 (am 2026-12-01 aktuell laut downloads.openwrt.org). Beide Profile sind in
dessen `profiles.json` vorhanden. GitHub Actions (`.github/workflows/xiaomi-r4a.yml`) testet das Backend und baut das Image probeweise,
ohne es zu veröffentlichen.
Die Paketnamen sind durch diesen Build bestätigt. Ein gebautes Image ist nicht getestet.

## Installieren
Noch nicht freigegeben. Reihenfolge, wenn es so weit ist:
1. Revision und Flash-Layout am Gerät feststellen, Original-Partitionen sichern.
2. Wiederherstellungsweg für genau diese Revision klären und bereitlegen.
3. Zuerst unverändertes OpenWrt testen.
4. Erst dann TPPeak als Sysupgrade-Image.

Nach dem Flashen hat `root` kein Passwort und das WLAN ist aus: die Einrichtung per LAN-Kabel
sofort in einem vertrauenswürdigen Netz abschließen.

## Weitere Dokumente
- [Architektur und Entscheidungen](docs/ARCHITEKTUR.md)
- [Module nachrüsten](docs/MODULE.md)
- [Flash-Grenze](docs/FLASH-GRENZE.md)
- [Sicherheit](docs/SICHERHEIT.md)
- [Docker auf einem NAS](nas/README.md) (auf dem getesteten Gerät nicht funktionsfähig)
