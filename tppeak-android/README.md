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
| Größe | Debug-APK etwa 0,98 MB (mit Demo-Oberfläche) |

## Status (2026-12-02)
**Gebaut, aber noch nie auf einem Handy gestartet.**

| Was | Ergebnis |
|---|---|
| Bau (Debug-APK) auf dem Entwicklungs-PC | gelingt |
| Unit-Tests (Adressprüfung, Prüfung der Geräteantwort, Link-Regeln, Demo-Pfade, Bereiche der Leiste) | 14 Tests grün |
| Demo-Ablauf (Oberfläche mit Mock-Backend, Anmeldung, Geräteliste) in einem Desktop-Browser | läuft |
| Demo in der echten WebView des Handys | **nicht getestet** (der Emulator läuft auf diesem PC ohne Hardware-Beschleunigung nicht) |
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
| 7 | **Handy-Oberfläche der App**: Karten mit gestaffelter Einblendung, pulsierender Suchpunkt, weiche Übergänge, Ladebalken, Tipp-Rückmeldung (Schrumpfen, Vibration) | – | – | ohne Fremdbibliothek (nur Android-Animationen); respektiert die Systemeinstellung für Animationen |
| 8 | **Untere Navigationsleiste** in der Geräteansicht (auch in der Demo): Übersicht, Geräte, WLAN, Speedtest und „Mehr“ (Aufklappmenü mit den übrigen 14 Bereichen, gruppiert); selbst gezeichnete Symbole, Kapsel und Farbwechsel beim Wählen; folgt der Seite, wenn diese den Bereich wechselt | ja (Routen) | – | die Navigation der Weboberfläche wird in der App ausgeblendet (Erkennung über die Benutzerkennung `TPPeakApp`) |
| 9 | **Demo-Modus**: die Oberfläche läuft mit erfundenen Daten, ohne Gerät und ohne Netz | ja | – | Knopf „Demo ansehen“ auf der Startseite; gelbes Band „Demo-Modus“ |

## Demo-Modus
Der Knopf „Demo ansehen“ öffnet die komplette Weboberfläche des Xiaomi-Geräts **mit erfundenen Daten**, ganz ohne Gerät. Die Oberfläche und das
simulierte Backend (`xiaomi-r4a/dev/mock-api.mjs`, dasselbe wie im Entwicklungsserver) liegen als Dateien in der App und kommen beim Bauen aus dem
Xiaomi-Ordner. Die App tut so, als läge die Oberfläche unter `http://demo.lan/`; jede Anfrage dorthin wird aus den App-Dateien beantwortet und
**geht nie ins Netz**. Jedes Passwort wird angenommen. Ein gelbes Band zeigt „Demo-Modus“.

## Mit einem echten Gerät ausprobieren (zum Beispiel dem TP-Link-Repeater)
1. Debug-APK bauen und auf das Handy bringen (siehe „Installieren“).
2. Handy und Gerät in dasselbe WLAN bringen.
3. In der App die **Adresse von Hand eingeben** und „Verbinden“ wählen (zum Beispiel `192.168.1.1` bei OpenWrt-Standard oder die Adresse des Repeaters).
   Die automatische Suche findet nur Geräte, die sich per mDNS als `_tppeak._tcp` ankündigen (die Xiaomi-Firmware tut das); ob die Firmware des
   TP-Link-Repeaters das kann, ist offen. Von Hand eingegebene Adressen werden **nicht** vorab nachgeprüft: Die App öffnet einfach die Seite des Geräts.
4. Voraussetzung: Die Oberfläche des Geräts ist unter `http://<Adresse>/` auf Port 80 erreichbar.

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
