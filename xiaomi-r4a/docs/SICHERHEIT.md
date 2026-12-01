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
- **Unverschlüsselt**, enthält WLAN-Schlüssel und weitere in uci gespeicherte Geheimnisse.
- Das Admin-Passwort ist nicht enthalten.
- uci-Konfigurationen können selbst Skripte einbinden, und der Inhalt wird nicht inhaltlich bewertet:
  **nur eigene Sicherungen einspielen.**
- Pakete späterer Module mit eigenen Konfigurationen müssen in `backupfile.uc` ergänzt werden; ältere
  Sicherungen brauchen dann eine neue `schema`-Version.
- Höchstens 48 000 Bytes (Anfragegrenze von uhttpd). Am echten Gerät prüfen, ob die Konfiguration passt.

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
