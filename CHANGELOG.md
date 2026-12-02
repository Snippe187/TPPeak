# Changelog

Alle nennenswerten Änderungen, nach Gerät getrennt. Format angelehnt an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
Versionen nach [SemVer](https://semver.org/lang/de/). Datumsangaben JJJJ-MM-TT.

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
- Tests: 21 Oberflächen-Tests, 616 Backend-Prüfungen im OpenWrt-Container (GitHub Actions), Probebau des v1-Images.
- Lizenz: MIT.

#### Bekannte Grenzen
- Keine Installation von Updates (Signaturprüfung und veröffentlichte Images fehlen).
- Kein Funk-Mesh, keine native Handy-App, kein Offline-Betrieb der Web-App (HTTP im Heimnetz).
- Beim Herunterladen keine Priorisierung je Gerät.

## TP-Link TL-WA850RE (`tp-link-wa850re/`)

### [Unveröffentlicht]
Platzhalter ohne Code; die Quellen des Vorprojekts fehlen noch.
