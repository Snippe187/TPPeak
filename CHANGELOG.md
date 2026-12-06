# Changelog

Alle nennenswerten Änderungen, nach Gerät getrennt. Format angelehnt an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
Versionen nach [SemVer](https://semver.org/lang/de/). Datumsangaben JJJJ-MM-TT.

## TP-Link TL-WA850RE (`tp-link-wa850re/`)

### [Unveröffentlicht]
- 2026-12-05: Oberfläche aus dem Xiaomi-Stand angepasst (Access Point und Repeater, nur 2,4 GHz), Mock-Backend und Tests.
  **Kein Geräte-Backend, kein Image, nicht auf Hardware getestet.** Weggefallene Funktionen: siehe Geräte-README.

## Xiaomi Mi Router 4A Gigabit (`xiaomi-r4a/`)

### [Unveröffentlicht]
Bisher kein Release; es gibt noch keine veröffentlichten Images.

### [0.1.0] – 2026-12-01 bis 2026-12-02 (Entwicklungsstand)
Erster vollständiger Funktionsumfang, **nicht auf Hardware getestet**.

#### Hinzugefügt
- Einrichtungsassistent (Access Point, Router, Sicherung einspielen) mit Zeitzone und Frage nach der Update-Prüfung.
- Module: Startseite mit Live-Diagrammen, Geräteliste (Blacklist/Whitelist, Verlauf), WLAN-Bänder (Zeitplan, Funkkanal,
  Umgebungs-Scan mit Kanalempfehlung und Kanalgrafik), Gastnetz, feste IP-Adressen, Netzwerkkarte, Mesh/Roaming, Priorisierung (QoS,
  Geräte und Anwendungsprofile), Sicherheitshinweise, Werbeblocker, Kindersicherung, Fernzugriff (WireGuard mit QR-Code),
  Zeitpläne-Übersicht, Speedtest, Sicherung (verschlüsselt, SMB, wöchentlich), TPPeak-Geräte im Netzwerk (mDNS), Updates (nur Hinweis),
  System (Geräteinfo, Hostname, Neustart, Werkseinstellung, Protokoll).
- Web-App-Manifest (Zum Startbildschirm hinzufügen), zweisprachige Oberfläche (DE/EN).
- Weboberfläche auf dem Handy: wischbare, mitlaufende Navigationsleiste, weiche Seitenübergänge, größere Tippflächen, kompakte Kopfzeile; Animationen respektieren „weniger Bewegung“.
- Entwicklungsserver und Demo-Modus der Android-App teilen sich das simulierte Backend `dev/mock-api.mjs`.
- Tests: 21 Oberflächen-Tests, 640 Backend-Prüfungen im OpenWrt-Container (GitHub Actions), Probebau des v1-Images.
- Lizenz: MIT.

#### Bekannte Grenzen
- Keine Installation von Updates (Signaturprüfung und veröffentlichte Images fehlen).
- Kein Funk-Mesh, keine native Handy-App, kein Offline-Betrieb der Web-App (HTTP im Heimnetz).
- Beim Herunterladen keine Priorisierung je Gerät.

## TPPeak-Android-App (`tppeak-android/`)

### [0.1.0] – 2026-12-02 (Entwicklungsstand)
Erstes Gerüst, **nie auf einem Handy gestartet**.

#### Hinzugefügt
- Suche nach TPPeak-Geräten per mDNS, Nachprüfung jedes Funds bei `tppeak.info`, Adresseingabe von Hand, letztes Gerät merken.
- Weboberfläche des Geräts in einer WebView; geladen wird nur aus dem Heimnetz (private Adressen und Namen auf `.lan`/`.local`).
- Untere Navigationsleiste in der Geräteansicht (Übersicht, Geräte, WLAN, Speedtest, Mehr) mit selbst gezeichneten Symbolen; „Mehr“ als gruppiertes Aufklappmenü. Die Weboberfläche blendet in der App ihre eigene Navigation aus.
- Handy-Oberfläche: Startseite mit Karten, gestaffelten Einblendungen, pulsierendem Suchpunkt, weichen Übergängen und Ladebalken.
- **Demo-Modus**: komplette Weboberfläche mit erfundenen Daten ohne Gerät und ohne Netz (Mock-Backend aus `xiaomi-r4a/dev/mock-api.mjs`).
- Deutsch und Englisch, 14 Unit-Tests, Debug-APK (1,0 MB).

#### Bekannte Grenzen
- Keine signierte Version, keine Veröffentlichung im Play Store, kein iPhone.
- Verbindung zum Gerät über HTTP (wie die Weboberfläche im Heimnetz).

## TP-Link TL-WA850RE (`tp-link-wa850re/`)

### [Unveröffentlicht]
Platzhalter ohne Code; die Quellen des Vorprojekts fehlen noch.
