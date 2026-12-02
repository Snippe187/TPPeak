# Sicherheit

## Umgesetzt
- Admin-Passwort = Passwort von `root` (rpcd-Anmeldung, gilt damit auch für SSH). Es ist vom
  WLAN-Passwort getrennt; gleiche Werte werden abgelehnt.
- Ohne Anmeldung nur `tppeak.info` (Produkt, Gerät, Version, eingerichtet, Betriebsart).
- Eingabeprüfung im Backend; Passwort geht nur über stdin an `passwd`.
- Oberfläche erzeugt DOM nur mit Textknoten, weil Gerätenamen fremdbestimmt sind (per Test geprüft).

## Bekannte Lücken
- **Nur HTTP.** Passwörter gehen unverschlüsselt durch das LAN. HTTPS mit eigenem Zertifikat nachrüsten.
- **Vor der Einrichtung** kann jeder im LAN das Gerät übernehmen (kein Root-Passwort, wie bei OpenWrt).
- Keine eigene Bremse gegen Passwort-Raten (Modul `security`).
- Sitzungsschlüssel liegt in `sessionStorage`; keine Content-Security-Policy.
- `rfc1918_filter` bleibt an. Die Oberfläche nie ins Internet freigeben; Fernzugriff nur über WireGuard.

## Im Container geprüft (2026-12-01, OpenWrt 25.12.6 x86_64, 31 Prüfungen bestanden)
- ACL: ohne Anmeldung gesperrt; `root` erhält nach der Anmeldung die TPPeak-Rechte.
- `passwd` über `popen` und der ucode-Modulpfad `tppeak.*` funktionieren.
- `set_admin_password` prüft das alte Passwort asynchron (`bus.defer`). Der frühere blockierende
  Aufruf an rpcd aus rpcd heraus bekam keine Antwort.
- Text nach einem Nullbyte kommt nicht im Backend an; geprüft und gesetzt wird der gekürzte Wert.
  Die Oberfläche lehnt Nullbytes vorher ab.

## Am Gerät zu prüfen
- Dasselbe mit der echten Standardkonfiguration des Routers (der Test nutzt Beispielkonfigurationen).
- `uci-defaults`, Neustart, WLAN, Portnamen und Erreichbarkeit nach dem Umschalten.

## Repo
Öffentlich. Keine Schlüssel, Passwörter, Sicherungen, echten MAC- oder IP-Daten.

## Gastnetz
Eigene Bridge und Zone: Eingang und Weiterleitung abgelehnt, erlaubt sind DNS, DHCP und der Weg ins
WAN ohne private IPv4-Netze. Der Schlüssel muss sich vom WLAN- und Admin-Passwort unterscheiden und
wird nicht an die Oberfläche zurückgegeben.

Grenzen:
- **Der Datenverkehr ist nie getestet worden.** Vor echter Nutzung am Router prüfen, dass Gäste weder
  LAN noch Oberfläche noch das Netz hinter dem WAN-Port erreichen.
- Das Gast-Subnetz ist fest `192.168.3.0/24`; nutzt das Netz hinter dem WAN-Port dasselbe, kollidiert es.
- Über den DNS-Server des Routers können Gäste Namen aus dem LAN auflösen.
- `isolate` wirkt je Funkmodul; Gäste auf verschiedenen Bändern sind nicht voneinander getrennt.

## Sicherung
JSON mit sechs uci-Konfigurationen (system, network, wireless, dhcp, firewall, tppeak). Kein Archiv,
damit beim Einspielen keine beliebigen Dateien geschrieben werden können. Vor dem Schreiben wird alles
geprüft; geschriebene Dateien sind nur für `root` lesbar.

Grenzen:
- Die Datei ist **nur mit Passwort verschlüsselt**; ohne Passwort enthält sie WLAN-Schlüssel und weitere in uci gespeicherte Geheimnisse.
- Das Admin-Passwort ist nicht enthalten.
- uci-Konfigurationen können selbst Skripte einbinden, und der Inhalt wird nicht inhaltlich bewertet:
  **nur eigene Sicherungen einspielen.**
- Pakete späterer Module mit eigenen Konfigurationen müssen in `backupfile.uc` ergänzt werden; ältere
  Sicherungen brauchen dann eine neue `schema`-Version.
- Höchstens 48 000 Bytes Klartext (Anfragegrenze von uhttpd). Verschlüsselt wird die Datei größer (Base64); die Grenze liegt bei 65 000 Zeichen. Am echten Gerät prüfen, ob die Konfiguration passt.

## Blacklist, Whitelist, Verlauf
- Blacklist: WLAN-MAC-Filter auf allen Netzen; im Router-Modus zusätzlich Firewall-Regel Richtung WAN.
- „Nur Whitelist ins WLAN“ gilt nur für das Haupt-WLAN. Es lässt sich nicht mit leerer Whitelist
  einschalten, und der letzte Eintrag lässt sich währenddessen nicht entfernen.
- **MAC-Filter sind kein starker Schutz:** MAC-Adressen lassen sich ändern und mitlesen.
- Kabelgeräte lassen sich im AP-Modus nicht sperren. Bestehende Verbindungen können weiterlaufen.
- Die Sperre trennt nicht den Zugriff auf den Router selbst (Oberfläche, DNS) über Kabel.
- Der Anwesenheitsverlauf ist personenbezogen: nur im RAM, nur mit Anmeldung abrufbar.
- Am Gerät zu prüfen: wirkt der MAC-Filter, Format von `hostapd.*` `get_clients`, cron-Eintrag.

### Gastnetz im Access-Point-Modus
Das Gerät routet dann nur das Gast-Subnetz (`192.168.3.0/24`): eigenes DHCP (dnsmasq, nur für Gäste;
`dhcp.lan` bleibt ignoriert, damit kein zweiter DHCP-Server im Heimnetz entsteht), Firewall mit
NAT NUR für dieses Subnetz Richtung LAN, Gäste dürfen nicht in private Netze.
- **Die Trennung hängt allein an der Firewall dieses Geräts.** Läuft sie nicht, kann Gästen der Weg ins
  Heimnetz offenstehen (ohne NAT kommen Antworten meist nicht zurück, das ist aber kein Schutz).
- Im AP-Modus ohne Gastnetz bleiben Firewall und dnsmasq aus, wie bisher. Mit Gastnetz werden sie
  eingeschaltet; ohne Zone `lan` mit `input=ACCEPT` wird das abgelehnt, damit das Gerät erreichbar bleibt.
- Nutzt das Heimnetz selbst `192.168.3.x`, wird das Gastnetz nicht eingeschaltet.
- Beim Wechsel der Betriebsart werden die Gäste abgeschaltet und müssen neu eingeschaltet werden.
- Am Gerät zu prüfen: dass Gäste weder Geräte im Heimnetz noch das Gerät selbst erreichen, dass
  dnsmasq nur Gäste bedient, und die Reihenfolge beim Start nach einem Neustart.

## Sicherung: Verschlüsselung, Netzwerkziel, wöchentlich
- **Verschlüsselung:** AES-256-CBC, Schlüssel aus dem Passwort mit PBKDF2-SHA256 (200 000 Runden), über `openssl enc`.
  Das Passwort geht über die Standardeingabe an openssl, nie in eine Befehlszeile. Es gibt **keine Wiederherstellung ohne
  das Passwort**. Der Modus CBC hat keinen eigenen Echtheitsschutz: beschädigte oder veränderte Dateien fallen beim
  Entschlüsseln und bei der Formatprüfung auf, ein gezieltes Verändern ist ohne Passwort aber nicht möglich.
- **Netzwerkziel (SMB):** Das Gerät hängt die Freigabe nur für die Dauer der Sicherung ein (`mount -t cifs`, nosuid, nodev, noexec),
  schreibt die Datei und hängt wieder aus. Server, Freigabe, Ordner und Benutzer werden streng geprüft (kein führender Strich,
  keine Leerzeichen, kein `..`); der Aufruf ist eine feste Argumentliste ohne Shell.
- **Zugangsdaten:** Passwort der Freigabe (`/etc/tppeak-smb.cred`) und Passwort für die verschlüsselten Sicherungen
  (`/etc/tppeak-backup.key`) liegen nur für root lesbar im Flash des Geräts, **nicht** in der uci-Konfiguration und damit
  nicht in jeder Sicherung. Wer Zugriff auf das Gerät hat, kann sie lesen. Nach dem Einspielen einer Sicherung oder dem
  Neuflashen müssen sie neu eingegeben werden.
- **Aufräumen:** Optional bleiben nur die neuesten N Dateien. Gelöscht wird ausschließlich, was dem Muster
  `tppeak-backup-JJJJMMTT-HHMM[.enc].json` entspricht, und nur im gewählten Ordner. 0 = nie löschen.
- **Wöchentlich:** cron sonntags 03:15; das Skript läuft nur, wenn die Option an ist und die Uhr per NTP bestätigt wurde.

## TPPeak-Geräte im Netzwerk (mDNS)
- Das Gerät kündigt sich per mDNS an (Dienst `_tppeak._tcp`, Name, Modell, Version); abschaltbar. Die Version ist über
  `tppeak.info` ohnehin ohne Anmeldung abrufbar.
- Was per mDNS eintrifft, ist fremde Eingabe. Nur **private IPv4-Adressen** (10/8, 172.16/12, 192.168/16, 169.254/16)
  werden beachtet, höchstens 16 Geräte. Der Name aus dem Netz wird nur angezeigt (strenge Zeichenprüfung), nie ausgewertet.
- Jedes Gerät wird nachgeprüft: eine feste Anfrage `tppeak.info` an `http://<Adresse>/ubus` (3 s Zeitgrenze, Antwort höchstens
  4 KiB, Produkt/Modell/Version/Betriebsart streng geprüft). Die Angaben in der Liste stammen aus dieser Antwort, nicht aus
  dem mDNS-Text. Es werden keine Anmeldedaten gesendet.
- Der Link „Oberfläche öffnen“ wird nur aus der geprüften Adresse gebaut (`http://<ip>/`), nie aus mitgeschickten Adressen.
- Ein Gerät im Netz kann sich als TPPeak ausgeben; es erscheint dann nur in der Liste, mehr passiert nicht.

## Updates (nur Hinweis)
- Das Gerät lädt höchstens `update.json` aus diesem Repo (`raw.githubusercontent.com/Snippe187/TPPeak/main/xiaomi-r4a/update.json`,
  feste Adresse, HTTPS mit Zertifikatsprüfung von `uclient-fetch`, 15 s Zeitgrenze, höchstens 4 KiB). Es geht nur die Anfrage
  mit der Adresse des Anschlusses an GitHub, keine Daten des Geräts.
- **Standardmäßig aus:** Das Gerät prüft nur, wenn man es im **Einrichtungsassistenten** ausdrücklich wünscht (Haken, standardmäßig nicht
  gesetzt), später den Schalter unter „Updates“ einschaltet oder angemeldet auf „Jetzt prüfen“ klickt. Rhythmus (täglich oder wöchentlich),
  Wochentag und Stunde sind einstellbar; cron ruft das Skript stündlich auf, es prüft nur zur gewählten Stunde und nur bei bestätigter
  Uhr, außerdem einmal nach dem Start, wenn noch kein Ergebnis vorliegt.
- Die Datei wird streng geprüft (Schema, Geräte-ID `xiaomi-r4a`, Version `x.y.z`, Datum, Hinweistext ohne Steuerzeichen, höchstens
  300 Zeichen). Der Link muss mit `https://github.com/Snippe187/TPPeak` beginnen, sonst wird die Datei verworfen; die Oberfläche
  prüft ihn nochmals, bevor sie ihn anzeigt.
- **Es wird nichts installiert.** Eine Installation bräuchte eine Signaturprüfung mit einem Schlüssel außerhalb des Repos
  und veröffentlichte, geprüfte Images; beides gibt es noch nicht. Ein übernommenes Repo könnte mit dieser Datei höchstens einen
  falschen Hinweis auslösen, der auf das Repo selbst zeigt.

## System
- **Werkseinstellung** (`tppeak.system factory_reset`) verlangt zusätzlich zur Anmeldung das **Admin-Passwort** (Prüfung über die
  rpcd-Anmeldung, nicht über einen eigenen Vergleich) und eine Bestätigung in der Oberfläche. Danach: `firstboot -y`, Neustart,
  Einrichtungsassistent. Im Backend-Test wird nur der abgelehnte Weg geprüft (leeres und falsches Passwort), nie der erfolgreiche.
- **Hostname:** streng geprüft (Buchstaben, Ziffern, Bindestrich, 1–32 Zeichen); kein Punkt, kein Leerzeichen.
- **Systemprotokoll:** die letzten 100 Zeilen, höchstens 20 000 Zeichen, nur mit Anmeldung. Es kann Adressen und Gerätenamen
  aus dem Netz enthalten; die Oberfläche zeigt es als reinen Text.
