# TPPeak – Android-App

![CI](https://github.com/Snippe187/TPPeak/actions/workflows/xiaomi-r4a.yml/badge.svg)

Kleine Android-App, die TPPeak-Geräte im Heimnetz **findet** und ihre Weboberfläche ohne Browser-Adressleiste öffnet. Die App ersetzt die
Oberfläche nicht: Sie zeigt dieselbe Weboberfläche des Geräts in einer WebView.

## Gerät
| | |
|---|---|
| Plattform | Android 7.0 oder neuer (API 24), getestet gebaut gegen Android 14 (API 34) |
| Sprache | Kotlin, keine Fremdbibliotheken (nur Android-Bordmittel) |
| Zielgeräte | TPPeak-Geräte im selben WLAN, aktuell [`xiaomi-r4a/`](../xiaomi-r4a/README.md) |
| Paketname | `io.github.snippe187.tppeak` |
| Version dieses Ordners | siehe [`VERSION`](VERSION), Änderungen im [CHANGELOG](../CHANGELOG.md) |
| Größe | Debug-APK etwa 0,8 MB |

## Status (2026-12-02)
**Gebaut, aber noch nie auf einem Handy gestartet.**

| Was | Ergebnis |
|---|---|
| Bau (Debug-APK) auf dem Entwicklungs-PC | gelingt |
| Unit-Tests (Adressprüfung, Prüfung der Geräteantwort, Link-Regeln) | 5 Tests grün |
| Start auf einem echten Handy, mDNS-Suche, Anzeige der Oberfläche | **nicht getestet** |
| Veröffentlichung (Play Store, signierte Version) | **nicht vorgesehen** |

## Funktionen
| Nr. | Funktion | Unit-Test | Handy | Hinweise |
|---|---|---|---|---|
| 1 | Geräte im Heimnetz per mDNS suchen (Dienst `_tppeak._tcp`) | – | – | Suche selbst nur am Handy prüfbar |
| 2 | Jeden Fund nachprüfen (`tppeak.info` des Geräts) und Modell, Version, Betriebsart anzeigen | ja | – | Angaben kommen vom Gerät, nicht aus der Ankündigung |
| 3 | Adresse von Hand eingeben (private IP oder Name auf `.lan`/`.local`) | ja | – | |
| 4 | Weboberfläche des Geräts in einer WebView öffnen | – | – | gleiche Oberfläche wie im Browser |
| 5 | Letztes Gerät merken und direkt öffnen | – | – | gespeichert wird nur die Adresse |
| 6 | Deutsch und Englisch | – | – | folgt der Handy-Sprache |

## Sicherheit
- Die App lädt **nur Seiten aus dem Heimnetz**: private IPv4-Adressen (10/8, 172.16/12, 192.168/16, 169.254/16) und Namen ohne Punkt oder auf
  `.lan`/`.local`. Alles andere, auch Weiterleitungen und Unteranfragen, wird blockiert. Android kann Klartext-HTTP nicht auf
  Adressbereiche beschränken; deshalb erledigt die App das selbst (`Hosts.kt`, getestet).
- Links aus der Oberfläche öffnen nur dann im Browser, wenn sie auf `https://github.com/Snippe187/TPPeak` zeigen (zum Beispiel die Release-Seite).
- Es werden **keine Zugangsdaten gespeichert**: kein Speichern von Passwörtern oder Formulardaten in der WebView, `allowBackup` aus, keine
  Cloud-Sicherung. Gemerkt wird nur die Adresse des letzten Geräts.
- Die Verbindung zum Gerät ist unverschlüsseltes HTTP (das Gerät spricht im Heimnetz nur HTTP). Wer im selben WLAN mitliest, sieht auch das
  Passwort bei der Anmeldung. Das ist keine Eigenschaft der App, sondern des Geräts; siehe dessen Sicherheits-Doku.
- Keine Dateizugriffe der WebView, keine JavaScript-Brücke in die App, kein Remote-Debugging.

## Entwickeln ohne Gerät
Voraussetzungen: JDK 17, Android SDK (Plattform 34). Im Ordner `tppeak-android`:

```sh
./gradlew testDebugUnitTest   # Unit-Tests
./gradlew assembleDebug       # Debug-APK: app/build/outputs/apk/debug/app-debug.apk
```
Die Oberfläche des Geräts lässt sich ohne Handy mit `node dev/server.mjs --configured` im Ordner `xiaomi-r4a` ausprobieren.

## Bauen
Wie oben; GitHub Actions baut die App bei jedem Push (Unit-Tests und Debug-APK), lädt aber **nichts** hoch.
Eine signierte Version gibt es nicht und ist nicht vorgesehen. Wer die App auf dem eigenen Handy nutzen will, baut sie selbst und
installiert die Debug-APK (Entwickleroptionen, „Unbekannte Apps installieren“ für den Installationsweg erlauben).

## Installieren
Debug-APK per USB (`adb install app-debug.apk`) oder Dateiübertragung auf das Handy bringen. Die App fragt nach keinen Rechten außer dem
Netzwerkzugriff. Voraussetzung: Handy und TPPeak-Gerät sind im selben WLAN; die Geräte-Ankündigung („Dieses Gerät im Netz ankündigen“,
Seite „TPPeak-Geräte im Netzwerk“) muss eingeschaltet sein, sonst hilft nur die Eingabe der Adresse.

## Weitere Dokumente
- [Xiaomi-Gerät: Peers und Ankündigung](../xiaomi-r4a/docs/ARCHITEKTUR.md)
- [Dokumentationsvorlage](../docs/GERAETE-README-VORLAGE.md)
- [Zurück zur Übersicht](../README.md)
