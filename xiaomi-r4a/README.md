# TPPeak – Xiaomi Mi Router 4A Gigabit (R4A)

![CI](https://github.com/Snippe187/TPPeak/actions/workflows/xiaomi-r4a.yml/badge.svg)

## Gerät
| | |
|---|---|
| Modell | Xiaomi Mi Router 4A Gigabit Edition |
| SoC | MediaTek MT7621 (880 MHz, 2 Kerne / 4 Threads) |
| Speicher | 128 MB RAM, 16 MB Flash |
| Funk | 2,4 GHz und 5 GHz WLAN |
| Ports | 3 × Gigabit-Ethernet (1 × WAN, 2 × LAN) |
| Ziel-Firmware | OpenWrt 25.12.6, Plattform `ramips/mt7621` |
| Version dieses Ordners | siehe [`VERSION`](VERSION), Änderungen im [CHANGELOG](../CHANGELOG.md) |

**Vor dem Bauen die Hardware-Revision klären.** OpenWrt kennt zwei Profile mit verschiedenen
WLAN-Treibern: `xiaomi_mi-router-4a-gigabit` und `xiaomi_mi-router-4a-gigabit-v2`.
Ein falsches Image kann das Gerät unbrauchbar machen.

Stand 2026-12-02 für das vorgesehene Gerät: Hinweise auf **v1** (die Original-Firmware meldet für 5 GHz
einen MT7612). Flash-Chip und Partitionen sind noch **nicht** am Gerät ausgelesen. Vor dem Flashen
per Shell bestätigen.

## Status (2026-12-02)
**Alle 19 Funktionen sind gebaut, aber noch nichts lief auf echter Hardware.**

| Was | Ergebnis |
|---|---|
| Oberfläche (Entwicklungsserver mit simuliertem Backend) | läuft; 21 UI-Tests grün |
| Backend im OpenWrt-25.12.6-Container (GitHub Actions, x86_64, Beispielkonfiguration) | 640 von 640 Prüfungen bestanden (kein echtes WLAN, kein Datenverkehr) |
| Image bauen (v1-Profil, ohne es zu veröffentlichen) | gelingt, 10 682 958 Bytes von 15 204 352 (70 %) |
| uci-defaults, WLAN, Start des Images, Oberfläche mit echtem Backend im Browser | **nicht getestet** |
| Alles auf echter Hardware | **nicht getestet** |

Den aktuellen Stand der Prüfungen zeigt das Badge oben; die Zahlen in dieser Tabelle gelten für das genannte Datum.

## Startseite
Erreichbar über das Logo (und direkt nach der Anmeldung), bewusst ohne Eintrag in der Seitenleiste.
Live-Diagramme für CPU, Arbeitsspeicher, Download und Upload am WAN-Port, dazu Laufzeit, Systemlast
und Betriebsart. Abfrage alle 2 Sekunden, nur bei sichtbarer Seite; Verlauf nur im Browser. Solange
die Seite offen und sichtbar ist, läuft die Anmeldung nicht ab. Am echten Gerät zu prüfen: ob die
Zähler des WAN-Ports bei Hardware-Offloading stimmen.

## Funktionen
Legende: **Container** = im OpenWrt-Container der CI getestet, **Gerät** = auf echter Hardware getestet (bisher bei keiner Funktion).
„nur Router“ heißt: im Access-Point-Modus nicht verfügbar.

| Nr. | Modul | Funktion | Container | Gerät | Hinweise |
|---|---|---|---|---|---|
| 1 | `setup` | Einrichtungsassistent (AP, Router, Sicherung einspielen, Zeitzone, Frage nach der Update-Prüfung) | ja | – | Sicherung auch verschlüsselt |
| 2 | `system` | Admin-Passwort getrennt vom WLAN-Passwort | ja | – | |
| 3 | `system` | Access Point / Router umschaltbar; Geräteinfo, Hostname, Neustart, Werkseinstellung (mit Admin-Passwort), Systemprotokoll | ja | – | erfolgreiche Werkseinstellung bewusst nicht getestet |
| 4 | `radios` | 2,4 / 5 GHz einzeln, Zeitplan, Funkkanal, Umgebungs-Scan mit Kanalempfehlung und Kanalgrafik | teilweise | – | der Scan selbst nur am Router prüfbar |
| 5 | `guest` | Gastnetz | ja | – | Router- und AP-Modus, nur IPv4 |
| 6 | `devices` | Geräteliste: Name, Kategorie, Blacklist/Whitelist, Verlauf | ja | – | |
| 7 | `leases` | Feste IP-Zuweisungen | ja | – | nur Router; Liste startet leer |
| 8 | `wireguard` | Fernzugriff: VPN-Server, Clients mit auf dem Gerät erzeugten Schlüsseln, einmalige Konfiguration mit QR-Code | ja | – | nur Router; QR-Code noch nicht mit einem Handy gescannt |
| 9 | `qos` | Priorisierung: Bandbreite begrenzen, gleichmäßig verteilen, Geräte und Anwendungen beim Hochladen bevorzugen | ja | – | nur Router; Anwendungen nur nach Protokoll und Port erkannt |
| 10 | `adblock` | Werbe-/Tracker-Blocker (DNS, Hosts-Listen, Ausnahmen) | ja | – | wirkt nur bei Geräten, die dieses Gerät als DNS-Server nutzen |
| 11 | `parental` | Kindersicherung: Profile, Internet-Pause nach Zeitplan und von Hand, Webseiten-/Kategorie-Sperren, Erwachsenenfilter | ja | – | nur Router |
| 12 | `netmap` | Netzwerkkarte | ja | – | SVG, aktualisiert alle 5 s |
| 13 | `schedules` | Zeitpläne (Übersicht) | ja | – | nur Anzeige; geändert wird in `radios` und `parental` |
| 14 | `security` | Hinweise bei unbekannten Geräten und vielen SSH-Fehl-Anmeldungen, Symbol in der Kopfzeile | ja | – | Fehl-Logins der Weboberfläche werden nicht erfasst |
| 15 | `speedtest` | Speedtest mit Verlauf | teilweise | – | echte Messung nur am Router prüfbar |
| 16 | `backup` | Sicherung: manuell, verschlüsselt, Netzwerkziel (SMB), wöchentlich | teilweise | – | SMB-Verbindung nur am Router prüfbar |
| 17 | `mesh` | Mesh / Roaming (Gruppe per Kabel, 802.11r/k/v, usteer) | ja | – | kein Funk-Mesh; nicht mit zwei echten Geräten erprobt |
| 18 | `peers` | TPPeak-Geräte im Netzwerk (mDNS) | teilweise | – | Erkennung zwischen zwei echten Geräten ungetestet |
| 19 | `update` | Update-Hinweis gegen GitHub (Version vergleichen, Symbol in der Kopfzeile, Rhythmus einstellbar) | teilweise | – | **keine Installation**: Signaturprüfung und veröffentlichte Images fehlen |

Die Oberfläche ist als Web-App vorbereitet (Zum Startbildschirm hinzufügen); eine native App gibt es nicht.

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
