# TPPeak

![TPPeak-Logo](docs/logo.svg)

Eigene, OpenWrt-basierte Firmware-Oberfläche für Geräte im Heimnetz.

> **Status:** Grundgerüst. Backend im OpenWrt-Container getestet. Noch nichts davon lief auf echter Hardware.

## Geräte

| Ordner | Gerät | Stand |
|---|---|---|
| [`xiaomi-r4a/`](xiaomi-r4a/README.md) | Xiaomi Mi Router 4A Gigabit (MT7621) | Grundgerüst, ungetestet auf Hardware |
| [`tp-link-wa850re/`](tp-link-wa850re/README.md) | TP-Link TL-WA850RE (Repeater) | fertig laut Vorprojekt, ungeflasht; Quellen noch nicht importiert |
| `fritzbox-6430-cable/` | FRITZ!Box 6430 Cable | geplant, noch kein Ordner |

## Aufbau

- Jedes Gerät hat einen eigenen Top-Level-Ordner. Es gibt bewusst **keinen gemeinsamen Codekern**.
- Gemeinsam ist nur die Dokumentationsstruktur: [`docs/GERAETE-README-VORLAGE.md`](docs/GERAETE-README-VORLAGE.md).
- Passt ein neues Feature auch zu einem anderen Gerät, wird es dort nachgezogen (kopiert und angepasst).

## Sicherheit beim Einchecken

Keine Passwörter, Schlüssel, Sicherungen oder echten MAC-/IP-Daten ins Repo. Beispiele nutzen
OpenWrt-Standardadressen und den für Dokumentation reservierten MAC-Bereich `00:00:5E:00:53:xx` (RFC 7042).

## Lizenz

[MIT](LICENSE). Eingebundene Fremdbibliotheken behalten ihre eigene Lizenz (zum Beispiel `qrcode-generator`, ebenfalls MIT, siehe
`xiaomi-r4a/files/www/tppeak/js/vendor/qrcode-generator/NOTICE.md`). OpenWrt und seine Pakete im Image stehen unter ihren eigenen Lizenzen.
