# Architektur

## Entscheidung: eigene Web-UI statt LuCI-App (2026-12-01)

| | Eigene Web-UI (gewählt) | LuCI-App |
|---|---|---|
| Design wie PeakTV | frei | LuCI-Theme plus Eingriffe in dessen Seitenaufbau |
| Sprache DE/EN | umschaltbar ohne Neuladen, Texte je Modul | LuCI-Übersetzungssystem mit Sprachpaketen |
| Flash | nur eigene Dateien | LuCI-Basis zusätzlich (Größe nicht gemessen) |
| Fertige Funktionen | selbst bauen | viele vorhanden (Netzwerk, WireGuard, SQM …) |
| Wartung | Sitzungen, Prüfungen, uci-Logik selbst verantworten | von OpenWrt gepflegt |

Gewählt, weil ein komplett neues Erscheinungsbild, ein eigener Assistent und ein Baukasten
gefordert sind. Der Preis: mehr eigener Code mit Root-Rechten. LuCI ist nicht im Image
vorgesehen, lässt sich für die Fehlersuche aber nachinstallieren, wenn der Platz reicht.
Dann `uhttpd.main.home` beachten: TPPeak setzt es auf `/www/tppeak`.

## Aufbau
```
Browser (ES-Module, kein Framework, kein Build-Schritt)
   |  JSON-RPC  POST /ubus
uhttpd + uhttpd-mod-ubus
   |
rpcd: Anmeldung, Sitzungen, ACL
   |
rpcd-mod-ucode:  /usr/share/rpcd/ucode/*.uc   (ein ubus-Objekt je Datei)
   |  uci, ubus, /proc, /tmp
OpenWrt
```

| Pfad unter `files/` | Inhalt |
|---|---|
| `www/tppeak/js/core/` | DOM, i18n, API, Prüfungen, Baustein für geplante Module |
| `www/tppeak/js/setup/` | Einrichtungsassistent |
| `www/tppeak/js/modules/<id>/` | ein Ordner je Funktionsblock |
| `usr/share/rpcd/ucode/` | ubus-Methoden |
| `usr/share/ucode/tppeak/` | gemeinsame ucode-Bausteine dieses Geräts |
| `usr/share/rpcd/acl.d/` | Rechte |
| `etc/config/tppeak` | Einstellungen und Geräte-Metadaten |

ucode statt Shell-Skripten: JSON und uci sind direkt nutzbar, Eingaben laufen nicht durch eine Shell.

## Betriebsarten
- **Router:** OpenWrt-Standard. LAN `192.168.1.1`, WAN per DHCP.
- **Access Point:** `wan`-Port kommt in `br-lan`, LAN bezieht die Adresse per DHCP, `dnsmasq`,
  `odhcpd` und `firewall` sind deaktiviert.

Offene Punkte im AP-Modus: Erreichbarkeit nur über die vergebene Adresse oder den Namen
(mDNS mit `umdns` nachrüsten), keine DHCP-Leases (Gerätenamen fehlen), Werbeblocker,
Kindersicherung, QoS und feste IPs greifen dort nicht ohne Weiteres, weil der vorgeschaltete
Router DHCP, DNS und Routing macht. Jedes dieser Module muss die Betriebsart berücksichtigen.

Es gibt noch **kein automatisches Zurückrollen**, wenn das Gerät nach dem Umschalten nicht
erreichbar ist. Dann hilft nur Failsafe-Modus oder Werksreset.

## Persistenz
Häufig Wechselndes (Verläufe, Zähler, Blocklisten) gehört nach `/tmp` (RAM). Nur Einstellungen
und verdichtete Verläufe in den Flash.

## WLAN-Zeitplan
- Fenster, in denen das Band aus ist, je Funkmodul in `config schedule 'sched_<radio>'` (höchstens 4).
- cron ruft jede Minute `tppeak.radios tick` auf; geschrieben wird nur bei einem Wechsel.
- Der Plan schaltet nur wieder ein, was er selbst abgeschaltet hat (`holding`).
- Geschaltet wird erst, nachdem `/etc/hotplug.d/ntp/90-tppeak` die Uhrzeit bestätigt hat. Ohne
  Internet bleibt alles, wie es ist, auch ein vom Plan abgeschaltetes Band nach einem Neustart.
- Zeitzone: feste Auswahl auf der Seite „WLAN-Bänder“ (OpenWrt-Standard ist UTC). Der
  Einrichtungsassistent setzt sie noch nicht.
- Am Gerät zu prüfen: NTP-Hotplug-Ereignis, cron, `wifi reload`, Sommerzeitwechsel.

## Feste IP-Adressen
`config host 'tppeak_lease_<mac>'` in `/etc/config/dhcp` (nur diese Einträge verwaltet TPPeak, fremde
bleiben unberührt und unsichtbar). Nur im Router-Modus. Geprüft werden Adressformat, Zugehörigkeit zum
LAN-Netz, Netz-, Rundruf- und Geräteadresse sowie Doppelvergabe. Die Liste ist ab Werk leer. Die Adresse
wird bei der nächsten Erneuerung der Verbindung des Geräts wirksam. Ob das Gerät sie bekommt, solange es
verbunden ist, hängt vom Gerät ab.

## Netzwerkkarte
Reines SVG, kein Diagrammpaket. Die Anordnung (`js/core/netmap.js`) ist von der Darstellung getrennt und
getestet: oben Internet bzw. Router, in der Mitte TPPeak, darunter Gruppen Kabel / 2,4 GHz / 5 GHz / Gäste.
Daten: `tppeak.devices list` (Verbindungsart aus hostapd, „Gast“ an der Adresse `192.168.3.x`) und
`tppeak.status` für die Datenrate am WAN-Port. Als Alternative zur Grafik gibt es dieselben Daten als Liste.
Grenzen: Kabelgeräte erscheinen nur, wenn sie mit dem Gerät sprechen; ohne Funkangabe gilt „Kabel“;
je Gruppe werden höchstens 8 Geräte gezeichnet, der Rest erscheint als „+ n weitere“ (und in der Liste).
