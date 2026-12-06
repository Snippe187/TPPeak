# TPPeak

![TPPeak-Logo](docs/logo.svg)

![CI](https://github.com/Snippe187/TPPeak/actions/workflows/xiaomi-r4a.yml/badge.svg)
![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-blue.svg)

Eigene, auf **OpenWrt** aufbauende Firmware-Oberfläche für Geräte im Heimnetz: ein dunkles, zweisprachiges (DE/EN) Web-Frontend mit
Einrichtungsassistent und Baukasten-Modulen (Geräteliste, WLAN, Gastnetz, Kindersicherung, VPN, Sicherung und mehr), das ohne
LuCI auskommt und in wenige Megabyte Flash passt.

> **Wichtig vor dem Flashen:** TPPeak ist **noch auf keinem echten Gerät getestet**. Wer Firmware auf ein Gerät schreibt, tut das auf
> eigene Gefahr; ein falsches Image kann das Gerät unbrauchbar machen. Es gibt bewusst noch keine veröffentlichten Images.

## Geräte

| Gerät | Ordner | Hardware | Stand | Version | Zuletzt geprüft |
|---|---|---|---|---|---|
| **Xiaomi Mi Router 4A Gigabit** | [`xiaomi-r4a/`](xiaomi-r4a/README.md) | MT7621, 128 MB RAM, 16 MB Flash, 2,4 + 5 GHz | alle 19 Funktionen gebaut; Container-Tests grün; Image baut; **nicht auf Hardware getestet** | 0.1.0 | 2026-12-02 (CI) |
| **TP-Link TL-WA850RE** (Repeater) | [`tp-link-wa850re/`](tp-link-wa850re/README.md) | 4 MB Flash, 32 MB RAM, nur 2,4 GHz (laut Wiki-Suche; Version offen) | nur Oberfläche mit simuliertem Backend; **kein Geräte-Backend, kein Image** | 0.1.0 | 2026-12-05 (lokal) |
| **TPPeak-Android-App** (Begleiter für Handys) | [`tppeak-android/`](tppeak-android/README.md) | Android 7.0+, Kotlin, 1,0 MB | gebaut (Debug-APK) mit Demo-Modus und Navigationsleiste, 14 Unit-Tests grün; **nie auf einem Handy gestartet** | 0.1.0 | 2026-12-02 (lokal) |
| FRITZ!Box 6430 Cable | – | – | geplant, erst nach dem Xiaomi am echten Gerät; noch kein Ordner | – | – |

Stand-Begriffe: **gebaut** = Code und Oberfläche vorhanden · **Container-Test** = Backend in einem OpenWrt-Container der CI geprüft ·
**Hardware-Test** = auf echtem Gerät erprobt (bisher keiner). Details und Datum stehen im README des jeweiligen Geräts.

## Schnellstart (ohne Gerät)

Die Oberfläche lässt sich am PC ausprobieren (Node 20 oder neuer, keine Abhängigkeiten):

```sh
cd xiaomi-r4a
node dev/server.mjs --configured   # Verwaltung; jedes Passwort wird angenommen (erfundene Daten)
node --test tests/ui.test.mjs
```

Dann <http://127.0.0.1:8087> öffnen. Der Server simuliert das Gerät mit erfundenen Daten.

## Aufbau des Repos

- Jedes Gerät hat einen eigenen Top-Level-Ordner mit `README.md` (nach der [Vorlage](docs/GERAETE-README-VORLAGE.md)) und `VERSION`.
  Es gibt bewusst **keinen gemeinsamen Codekern**. Passt ein neues Feature auch zu einem anderen Gerät, wird es dort nachgezogen.
- Pro Gerät beschreibt `docs/` Architektur, Sicherheit und Grenzen (zum Beispiel [Xiaomi: Architektur](xiaomi-r4a/docs/ARCHITEKTUR.md)).
- Im Repo-Wurzelverzeichnis stehen nur geräteübergreifende Dinge: dieses README, [CHANGELOG](CHANGELOG.md), [Beitragen](CONTRIBUTING.md),
  [Sicherheit](SECURITY.md), [Lizenz](LICENSE) und die [Dokumentationsvorlage](docs/GERAETE-README-VORLAGE.md).

## Dokumentation pro Gerät

Jedes Geräte-README enthält in dieser Reihenfolge: **Gerät** (Hardware, Ziel-Firmware) · **Status** (mit Datum, was getestet ist und
was nicht) · **Funktionen** (Tabelle mit Stand) · **Entwickeln ohne Gerät** · **Bauen** · **Installieren** (mit Wiederherstellungsweg) ·
**Weitere Dokumente**. Ein automatischer Test prüft, dass diese Abschnitte vorhanden sind und die Links stimmen.

## Beitragen, Fehler melden, Sicherheit

- Fehler und Wünsche: über die [Issue-Vorlagen](.github/ISSUE_TEMPLATE) auf GitHub; bitte **keine** Passwörter, Schlüssel, Sicherungen
  oder echten MAC-/IP-Daten anhängen.
- Mitarbeiten: siehe [CONTRIBUTING.md](CONTRIBUTING.md).
- Sicherheitslücken bitte nicht öffentlich melden: siehe [SECURITY.md](SECURITY.md).

## Keine Geheimnisse im Repo

Keine Passwörter, Schlüssel, Sicherungen oder echten MAC-/IP-Daten ins Repo. Beispiele nutzen
OpenWrt-Standardadressen und den für Dokumentation reservierten MAC-Bereich `00:00:5E:00:53:xx` (RFC 7042).

## Lizenz

[MIT](LICENSE). Eingebundene Fremdbibliotheken behalten ihre eigene Lizenz (zum Beispiel `qrcode-generator`, ebenfalls MIT, siehe
`xiaomi-r4a/files/www/tppeak/js/vendor/qrcode-generator/NOTICE.md`). OpenWrt und seine Pakete im Image stehen unter ihren eigenen Lizenzen.
