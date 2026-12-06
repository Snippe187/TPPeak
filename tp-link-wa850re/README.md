# TPPeak – TP-Link TL-WA850RE

> **Noch keine getestete Firmware.** Hier liegen die Oberfläche, ein simuliertes Backend und Tests. Auf einem Gerät tut dieser Ordner
> **nichts**: Es gibt kein Geräte-Backend, kein Image und keinen Build.

## Gerät
WLAN-Repeater, nur 2,4 GHz, ein LAN-Port (100 Mbit/s). Angaben aus Suchtreffern zum OpenWrt-Wiki (2026-12-05, die Wiki-Seite
selbst ließ sich nicht abrufen), **am Gerät nicht geprüft**:

| Version (Aufkleber „Ver:“) | Speicher | OpenWrt |
|---|---|---|
| v1, v2 | 4 MB Flash, 32 MB RAM | offizielle Unterstützung beendet; letzte Reihe 19.07 (ohne Sicherheitsupdates) |
| v5, v6 | 4 MB Flash, 32 MB RAM | nicht unterstützt |
| andere | unbekannt | unbekannt |

Beim neueren der zwei Geräte steht laut Eigentümer „Ver: 1.24“ (2026-12-05), also vermutlich v1; genau 1.24 ist in den Suchtreffern
nicht genannt (dort 1.2 und 1.25). Die Version des anderen Geräts ist **unbekannt**. Vorher nichts flashen: Ein falsches Image kann das Gerät unbrauchbar machen.

## Status (2026-12-05)
| Was | Ergebnis |
|---|---|
| Oberfläche mit simuliertem Backend | 10 Tests grün; im Browser alle Seiten in beiden Betriebsarten ohne Fehler, Assistent bei 375 Pixel Breite |
| Geräte-Backend | Grundgerüst (2026-12-06): Shell-Plugins für rpcd (OpenWrt 19.07 hat kein ucode), Betriebsart AP/Repeater mit WLAN-Suche; 6 Backend-Tests mit nachgestelltem uci, Lauf in OpenWrt 19.07 über CI; **nie auf einem Gerät** |
| Image, Flash- und RAM-Bedarf | Bau über CI (ImageBuilder 19.07.10, Grenze 3 997 696 Bytes); Ergebnis siehe CI-Lauf; **nicht getestet**. Flash-Layout: docs/FLASH-LAYOUT.md |
| Echte Hardware | **nicht getestet** |

Die Oberfläche ist 144 KiB groß (je Datei gepackt rund 59 KiB). Ob das neben dem Betriebssystem in 4 MB passt, ist **offen**.

## Funktionen
„Oberfläche“ heißt: nur mit dem Mock-Backend nachgestellt.

| Nr. | Funktion | Oberfläche | Container | Gerät | Unterschied zum Xiaomi |
|---|---|---|---|---|---|
| 1 | Einrichtungsassistent (Access Point, Repeater, Sicherung) | ja | – | – | Repeater statt Router; fragt nach dem vorhandenen WLAN |
| 2 | Admin-Passwort getrennt vom WLAN-Passwort | ja | – | – | |
| 3 | Betriebsart, Geräteinfo, Hostname, Neustart, Werkseinstellung, Protokoll | ja | – | – | |
| 4 | WLAN an/aus, Zeitplan, Kanal, Umgebungs-Scan | ja | – | – | nur 2,4 GHz; im Repeater-Modus kein Kanal und kein Scan |
| 5 | Gastnetz | ja | – | – | nur Access Point |
| 6 | Geräteliste, Blacklist/Whitelist, Verlauf | ja | – | – | Sperren wirken nur auf WLAN-Geräte |
| 12 | Netzwerkkarte | ja | – | – | ohne 5 GHz |
| 13 | Zeitpläne (Übersicht) | ja | – | – | nur WLAN |
| 14 | Sicherheits-Hinweise | ja | – | – | |
| 16 | Sicherung von Hand | ja | – | – | ohne Verschlüsselung und Netzwerkziel |
| 18 | TPPeak-Geräte im Netzwerk | ja | – | – | |

Dazu die Startseite mit Live-Diagrammen (Uplink statt WAN-Port), Deutsch/Englisch und dasselbe Design.

## Was wegfällt und warum
„Hardware“ ist zwingend, „Platz“ und „Aufwand“ sind Entscheidungen, die sich ändern lassen.

| Funktion | Art | Grund |
|---|---|---|
| 5 GHz | Hardware | kein 5-GHz-Funk |
| Router-Modus | Hardware | nur ein LAN-Port, kein WAN-Port |
| Feste IP-Zuweisungen (7) | Betriebsart | das Gerät vergibt keine Adressen, das macht der Router |
| Fernzugriff WireGuard (8), samt QR-Code | Betriebsart, Platz | nicht das Gateway; Pakete und QR-Bibliothek zu groß; nicht in jedem Fall unmöglich |
| Priorisierung QoS (9) | Betriebsart, Platz | nicht das Gateway; Zusatzpakete |
| Werbeblocker (10) | Platz, RAM | nicht der DNS-Server; Listen brauchen zweistellige MB (geschätzt) bei 32 MB RAM |
| Kindersicherung (11) | Betriebsart, Platz | nicht das Gateway; `dnsmasq-full` und nftables fehlen |
| Mesh/Roaming (17) | Platz, Aufwand | `usteer` und volles `wpad` zu groß; nur 802.11r wäre denkbar |
| Speedtest (15) | Platz | Messung braucht HTTPS-Bibliotheken |
| Update-Hinweis (19) | Platz | Abruf von GitHub braucht HTTPS-Bibliotheken |
| Sicherung: Verschlüsselung, SMB, wöchentlich | Platz | `openssl`, `cifs` zusammen mehrere MB |

Die Platz-Gründe sind aus den Paketgrößen des Xiaomi-Stands abgeleitet, nicht für dieses Gerät gemessen.

## Entwickeln ohne Gerät
Node 20 oder neuer, keine Abhängigkeiten. In diesem Ordner:

```sh
node dev/server.mjs               # Einrichtungsassistent
node dev/server.mjs --configured  # Verwaltung; jedes Passwort wird angenommen (erfundene Daten)
node --test tests/ui.test.mjs
```
Adresse: <http://127.0.0.1:8088>

## Bauen
Noch nicht möglich. Vor einem Geräte-Backend zu klären:
1. Hardware-Version bestätigen (1.24 prüfen, zweites Gerät ablesen).
2. Basis: OpenWrt 19.07 kennt weder `ucode` noch `fw4`. Das Xiaomi-Backend läuft dort **nicht**; es müsste neu geschrieben werden
   (zum Beispiel als Shell-Plugins für `rpcd`). Die Methoden dafür stehen in [`dev/mock-api.mjs`](dev/mock-api.mjs).
3. Repeater-Betrieb (voraussichtlich `relayd`) und Platz im Image messen.

## Installieren
Es gibt nichts zu installieren. Vor jedem späteren Flashen: Version ablesen, Original-Firmware und Wiederherstellungsweg für genau
diese Version bereitlegen.

## Weitere Dokumente
- [Xiaomi-Variante (Vorlage)](../xiaomi-r4a/README.md)
- [Dokumentationsvorlage für Geräte-READMEs](../docs/GERAETE-README-VORLAGE.md)
- [Zurück zur Übersicht](../README.md)
