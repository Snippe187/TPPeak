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

## Mesh und Roaming (Roaming-Gruppe)
Recherchiert gegen OpenWrt 25.12.6: `wpad-basic-mbedtls` enthält 802.11r und 802.11w, aber **nicht 802.11v**
(`CONFIG_WNM` ist dort ausgeschaltet); 802.11v steckt in `wpad-mbedtls` (voll). Deshalb ersetzt die volle
Variante die Basisvariante im Image, dazu kommt `usteer`.
- **Konzept:** mehrere Geräte per Kabel im selben Netz (außer dem Router im Access-Point-Modus), gleicher
  WLAN-Name und -Schlüssel, 802.11r mit lokal abgeleiteten Schlüsseln (`ft_psk_generate_local`), optional
  802.11k/v und usteer. **Kein Funk-Backhaul:** 802.11s bräuchte `wpad-mesh-mbedtls` (756 KiB).
- **Kopplung:** Gruppendatei (JSON) wird auf einem Gerät exportiert und auf dem anderen eingelesen,
  vergleichbar mit der Sicherung. Kein Netzwerkprotokoll, kein Austausch von Schlüsseln über das LAN.
  Sie enthält den WLAN-Schlüssel (nicht das Admin-Passwort), unverschlüsselt.
- Roaming-Optionen gelten nur für das Haupt-WLAN, nicht für das Gastnetz.
- **Am Gerät zu prüfen:** ob die Optionsnamen (`ieee80211r`, `mobility_domain`, `ft_psk_generate_local`,
  `ieee80211k`, `bss_transition`) so von netifd/hostapd verstanden werden, ob der Wechsel mit echten
  Geräten klappt, usteer-Verhalten, Funkkanäle (noch nicht über die Oberfläche einstellbar).

## Priorisierung (QoS)
Nur im Router-Modus. `sqm-scripts` (Skript `layer_cake.qos`, cake) am WAN-Port begrenzt Download und Upload
und verteilt gleichmäßig je Gerät (`dual-srchost` / `dual-dsthost`). Je Gerät lässt sich der **Upload** bevorzugen
(DSCP EF → Klasse Voice) oder zurückstellen (CS1 → Bulk): fw4 setzt das DSCP-Feld der Pakete des Geräts
(Regel `tppeak_qos_<mac>`, Ziel `DSCP`). Der **Download** lässt sich nicht je Gerät priorisieren: ankommende
Markierungen werden ignoriert (`squash_ingress`), und die Pakete sind vor einer eigenen Markierung schon durch.
- Einstellungen stehen in `tppeak.qos`; der sqm-Abschnitt wird daraus erzeugt (er gehört nicht zur Sicherung
  und wird beim Einspielen neu erzeugt). Offloading der Firewall wird beim Einschalten abgeschaltet und beim
  Ausschalten wiederhergestellt, weil es die Warteschlange umgeht.
- Im Access-Point-Modus wird alles abgeschaltet: dort ist das Gerät nicht das Gateway.
- **Am Gerät zu prüfen:** Optionsnamen von sqm (`qdisc_really_really_advanced`, `iqdisc_opts`, `eqdisc_opts`),
  ob der Dienst startet, ob die Markierung in cake ankommt, höchste mögliche Rate auf dem MT7621 (nicht
  gemessen), Zusammenspiel mit Hardware-Offloading.

## Sicherheits-Hinweise
`tppeak.security` meldet (1) Geräte, die weder beim Einschalten da waren noch bestätigt oder in der Geräteliste
bearbeitet wurden (Liste `known` in `tppeak.security`, Gastgeräte zählen nicht) und (2) fehlgeschlagene
SSH-Anmeldungen aus dem Systemprotokoll (`logread`, dropbear). Die Oberfläche fragt einmal pro Minute und zeigt
bei einem Hinweis ein gelbes Symbol in der Kopfzeile. Die Geräteerkennung liegt gemeinsam in `tppeak.devicescan`.
Grenzen: Fehl-Anmeldungen an der Weboberfläche protokolliert rpcd nicht (kein Schutz vor Raten dort); das
Systemprotokoll ist klein und nach einem Neustart leer; wechselnde MAC-Adressen erscheinen als neue Geräte.

## Werbeblocker
Eigene Umsetzung statt `adblock`/`adblock-lean`: dnsmasq liest die Blockliste als `addnhosts`-Datei
(`0.0.0.0 domain`) aus dem RAM (`/tmp/tppeak/adblock.hosts`). Ein eigener Prozess
(`/usr/libexec/tppeak/adblock-update.uc`, gestartet von cron täglich 04:30, nach einem Neustart über
`/etc/hotplug.d/iface/90-tppeak` und beim Speichern der Einstellungen) lädt die Listen und baut die Datei. Er läuft
**außerhalb von rpcd**, damit das Laden die Oberfläche nicht blockiert. Bei einem Ladefehler bleibt die bisherige
Liste aktiv.
- Quellen nur per https, ohne Port, Zugangsdaten und IP-Adressen, höchstens 3; Ladegröße höchstens 8 MB, höchstens
  300 000 Einträge. Aufruf von `uclient-fetch` ohne Shell.
- Eigene Domains und Ausnahmen (Ausnahmen gelten auch für Unterdomains), höchstens je 200.
- Grenzen: nur Geräte mit diesem Gerät als DNS-Server (Router-Modus alle, AP-Modus nur Gäste); eigenes DNS und
  DNS-over-HTTPS umgehen den Blocker; keine Statistik über Blockierungen; Liste nach Neustart zunächst leer.
- **Am Gerät zu prüfen:** `addnhosts` mit fehlender Datei beim Start, Speicherbedarf und Ladezeit auf dem MT7621,
  ob `ucode` als eigenständiges Programm die Module findet.

## Kindersicherung
Profile (`config profile 'profile_<n>'`, höchstens 4) mit Geräten (MAC), Kategorien, eigenen Domains und
Pausen-Zeitfenstern. Nur im Router-Modus.
- **Internet-Pause:** fw4-Regel `TPPeak-Kids-Pause` (Quelle lan, Ziel wan) für die Geräte des Profils; aktiv
  im Zeitfenster (cron-Prüfung jede Minute über `tppeak.parental tick`, erst nach NTP-Abgleich) oder von Hand.
- **Webseiten/Kategorien:** `dnsmasq-full` trägt die Adressen gesperrter Domains (mit Unterdomains) in nft-Mengen
  der Firewall ein (`config ipset` in `dhcp` und `firewall`, je Profil und Adressfamilie); eine Regel lehnt
  Verbindungen der Geräte zu diesen Adressen ab. Mengen laufen nach 6 Stunden ab und werden bei der nächsten
  Namensauflösung neu gefüllt.
- Die Kategorien (Soziale Netzwerke, Video, Spiele, Chat) sind kleine Beispiellisten im Code.
- **Erwachsenenfilter (Pornografie):** eine Liste mit tausenden Domains passt nicht in die Firewall-Mengen. Stattdessen
  werden DNS-Anfragen (Port 53, IPv4 und IPv6) der Geräte im Profil per DNAT an einen Familien-DNS umgeleitet
  (`config redirect`, `src_mac`), und DNS-over-TLS (Port 853) wird für diese Geräte gesperrt. Wählbar:
  Cloudflare 1.1.1.3 / 2606:4700:4700::1113 (Schadsoftware und Erwachseneninhalte) und CleanBrowsing Adult Filter
  185.228.168.10 / 2a0d:2a00:1::1 (Adressen aus den Anleitungen der Anbieter, 2026-12-01 gelesen). Nur die jeweils
  erste Adresse wird benutzt; fällt der Anbieter aus, haben die Geräte kein DNS.
  Folgen: Die Namensanfragen dieser Geräte gehen an den Anbieter; Namen aus dem eigenen Netz lösen sie nicht mehr
  auf. VPNs, Proxys und DNS-over-HTTPS umgehen den Filter; CleanBrowsing sperrt laut Anbieter keine Proxys/VPNs.
- Die Zeitfenster-Bausteine (`timewindow.uc`, `clock.uc`, `core/windows.js`) teilen sich WLAN-Bänder und
  Kindersicherung.
- **Grenzen:** gesperrt werden Adressen, nicht Webseiten (gemeinsam genutzte Adressen werden mitgesperrt, Anbieter
  ändern Domains); eigenes DNS, DNS-over-HTTPS, VPN und wechselnde MAC-Adressen umgehen die Sperre.
- **Am Gerät zu prüfen:** ob dnsmasq die Mengen füllt (Name, Familie, Reihenfolge beim Start), ob die Regeln
  greifen, Verhalten beim Neuladen der Firewall, Sommerzeit-Wechsel.

## Fernzugriff (WireGuard)
Das Gerät ist VPN-Server (nur Router-Modus). Schnittstelle `wg_tppeak` (`10.200.200.1/24`), Gegenstellen als
`wireguard_wg_tppeak`-Abschnitte, Firewall-Zone `vpn` mit Freigabe ins LAN und einer Regel für den UDP-Port aus dem WAN.
Alles wird aus den Einstellungen in `tppeak.wireguard` und `tppeak.peer_<n>` erzeugt (`wireguard.uc`, `apply`).
- **Schlüssel entstehen auf dem Gerät** (`wg genkey`, `wg genpsk`; der öffentliche Schlüssel über eine nur für root
  lesbare Datei, nie über die Kommandozeile). Der private Schlüssel eines Clients steht nur einmal in der angezeigten
  Konfiguration und wird **nicht gespeichert**. Gespeichert sind der private Schlüssel des Servers sowie je Client
  öffentlicher Schlüssel und PSK; sie sind Teil einer Sicherung.
- Standard: Clients erreichen das Heimnetz und per DNS das Gerät, **nicht** dessen Verwaltung (Schalter „Verwaltung
  über VPN“). Ein Weg ins Internet über das Heimnetz (`vpn → wan`) besteht nur, wenn ein Client mit vollständigem
  Tunnel (`0.0.0.0/0, ::/0`) existiert.
- Der Client wird auf `Adresse/32` begrenzt; höchstens 10 Clients. Das VPN-Netz `10.200.200.0/24` darf nicht mit dem
  LAN kollidieren.
- **Voraussetzungen von außen:** erreichbarer UDP-Port (hinter einem weiteren Router Portweiterleitung dorthin),
  feste Adresse oder DynDNS-Name.
- **QR-Code:** entsteht im Browser (`js/core/qr.js`) mit der eingebundenen, unveränderten Bibliothek
  `qrcode-generator` 1.4.4 (MIT, 56 694 Bytes, Prüfsumme in `js/vendor/qrcode-generator/NOTICE.md`; ein Test
  schlägt an, wenn die Datei verändert wird). Sie wird erst auf der WireGuard-Seite nachgeladen und liefert nur das
  Punktmuster; gezeichnet wird als SVG. Stufe M, sonst L; passt der Text nicht, bleibt Datei/Text. Der Code enthält den
  privaten Client-Schlüssel und wird wie die Konfiguration nur einmal angezeigt. Die Struktur ist getestet
  (Suchmuster, Zeitmuster, Größe), **ein Scan mit einem echten Gerät steht noch aus.**
- **Am Gerät zu prüfen:** ob die Schnittstelle startet und Clients sich verbinden (Kernelmodul), Routing und
  Firewall-Zone, DNS für VPN-Clients, Verhalten hinter einem zweiten Router (doppeltes NAT).


## Speedtest

Ein Knopfdruck startet `/usr/libexec/tppeak/speedtest.uc` als eigenen Hintergrundprozess (nicht in rpcd, der Test dauert
etwa eine halbe Minute). Ablauf: Antwortzeit per `ping` zu 1.1.1.1, dann Download und Upload je mit einer kleinen Probe
(2 MB / 1 MB) und einer Hauptmessung, die auf etwa 8 Sekunden ausgelegt ist (höchstens 100 MB Download, 20 MB Upload).
Gegenstelle ist fest `speed.cloudflare.com` (nicht einstellbar, so gelangt keine freie Eingabe in den Aufruf); der Test
startet nie von selbst. Ergebnisse (die letzten 10) liegen nur in `/tmp/tppeak/speedtest.json`, also im Arbeitsspeicher
und nicht im Flash; sie gehen beim Neustart verloren. Die Upload-Datei entsteht in `/tmp` und wird danach gelöscht.
Die Rechnung (Rate, Größenwahl, Ping-Auswertung, Verlauf) ist im Backend-Test geprüft, die Messung selbst nur am Router.

## Sicherung (Verschlüsselung, Netzwerkziel, wöchentlich)
`tppeak.backup` kennt `create` (mit optionalem Passwort: verschlüsselte Hülle statt Klartext), `restore` (mit `file_password`
für verschlüsselte Dateien; falsches Passwort = Fehler `password`), `get`/`set` (Netzwerkziel) und `run` (sofort sichern).
Das Sichern auf die Freigabe läuft als eigener Prozess (`/usr/libexec/tppeak/backup-run.uc now|scheduled`), nicht in rpcd:
Sicherung erstellen, optional verschlüsseln, Freigabe einhängen, Datei schreiben, alte Dateien aufräumen, aushängen. Der Stand
(`/tmp/tppeak/backup-status.json`) liegt im Arbeitsspeicher. Einstellungen stehen im uci-Abschnitt `tppeak.backup`
(Server, Freigabe, Ordner, Benutzer, Version, Aufbewahrung, Schalter); die Passwörter liegen in zwei Dateien außerhalb von uci
(siehe SICHERHEIT.md). Im Browser erkennt `core/backupfile.js` die verschlüsselte Hülle und fragt das Passwort ab, auch im
Einrichtungsassistenten. Im Image: `openssl-util`, `kmod-fs-cifs`, `cifsmount`.

## TPPeak-Geräte im Netzwerk
Ankündigung: `tppeak.peers` schreibt `/etc/umdns/tppeak.json` (Dienst `_tppeak._tcp.local`, Instanz = Hostname, Port 80,
TXT: Produkt, Modell, Version) und lässt umdns neu laden; geschrieben wird nur bei einer Änderung (Hostname, Version,
Schalter `tppeak.peers.announce`). Suche: `/usr/libexec/tppeak/peers-scan.uc` als eigener Prozess: `umdns update`, drei
Sekunden warten, `umdns browse`, eigene Adresse aussortieren, jedes Gerät per `tppeak.info` prüfen. Ergebnis in
`/tmp/tppeak/peers.json` (Arbeitsspeicher). Gleiche Hostnamen können dazu führen, dass ein Gerät in der Liste fehlt (umdns
führt Einträge nach Instanzname). Im Image: `umdns`.

## Updates
`tppeak.update` (`get`, `set`, `check`) vergleicht die eigene Version (`/usr/share/tppeak/VERSION`, aus `xiaomi-r4a/VERSION` beim
Bauen) mit `xiaomi-r4a/update.json` im Repo. Die Abfrage läuft als eigener Prozess (`/usr/libexec/tppeak/update-check.uc
now|scheduled|boot`), die automatischen Modi nur bei eingeschaltetem Schalter `tppeak.update.auto` (Standard aus, im Assistenten wählbar):
„scheduled“ stündlich von cron (`45 * * * *`), prüft aber nur zur eingestellten Stunde (`freq` täglich/wöchentlich, `day`, `hour`, Ortszeit, nur bei bestätigter Uhr); „boot“ per Hotplug nach dem Start, wenn noch kein Ergebnis im RAM liegt. Ergebnis in `/tmp/tppeak/update.json`. Die Oberfläche fragt in
`app.js` nur dieses Ergebnis ab (alle 60 s mit dem Sicherheitshinweis) und zeigt bei einer neueren Version ein Symbol in der
Kopfzeile. Beim Veröffentlichen einer neuen Version: `VERSION` und `update.json` gemeinsam anheben. Installation: nicht gebaut.

## System
`tppeak.system`: `get` (Hostname, Modell/Kernel/Release aus `ubus call system board`, Version, Betriebsart, freier Flash aus
`df -k /overlay`), `set_hostname`, `reboot`, `factory_reset` (Passwort, asynchrone rpcd-Anmeldung, dann `firstboot -y` und
Neustart), `log` (`logread -l 100`). Admin-Passwort und Betriebsart bleiben in `tppeak` (`set_admin_password`, `set_mode`).
Die Zeitzone steht weiterhin bei den WLAN-Bändern (`tppeak.radios set_timezone`).

## Zeitzone und Funkkanäle
- **Zeitzone:** Auswahl im Einrichtungsassistenten (`setup_apply` mit `zone`, optional; leer = unverändert) und bei den WLAN-Bändern.
  Die feste Liste steht in `usr/share/ucode/tppeak/zones.uc` und `js/core/zones.js`; ein Test vergleicht beide.
- **Funkkanäle:** `tppeak.radios set_channel` (`auto` oder ein Kanal aus einer festen Liste je Band: 2,4 GHz Kanal 1–11, 5 GHz
  Kanal 36–48). DFS-Kanäle (Radarpause) und Kanäle mit Länderbeschränkung werden bewusst nicht angeboten. Beim Wechsel wird das
  WLAN neu geladen. Bei Mesh und Roaming sollten alle Geräte denselben Kanal nutzen.

### Anwendungsprofile (QoS)
Drei feste Profile (Anrufe und Videokonferenzen, Online-Spiele, Tauschbörsen), je auf Aus, Hoch oder Niedrig stellbar
(`tppeak.qos set_app`, uci-Option `tppeak.qos.app_<id>`). Umsetzung wie beim Geräte-Vorrang: fw4-Regel mit Ziel `DSCP` (EF bzw. CS1)
für `lan -> wan`, erkannt **nur über Protokoll und Zielport** (Listen in `qos.uc`, `APPS`). Das ist eine grobe Näherung: Viele Programme
nutzen wechselnde oder verschlüsselte Ports und werden nicht erfasst; Verkehr beim Herunterladen lässt sich nicht je Anwendung
priorisieren. Reihenfolge der Regeln: erst Profile, dann Geräte-Vorrang (die spätere Markierung gewinnt, ein Geräte-Vorrang gilt also
vor allen Profilen). Die Portlisten sind aus allgemeinem Wissen zusammengestellt und nicht gegen die Hersteller geprüft.

## Handy-Nutzung (Web-App, keine native App)
Die Weboberfläche ist als Web-App vorbereitet: `manifest.json` (Name, `display: standalone`, Farben, Symbol 192 Pixel; das 512-Pixel-Symbol fehlt bewusst, es wird nur für die Installation über HTTPS gebraucht und kostet 15 KiB des Platzbudgets),
`apple-touch-icon` (180 Pixel) und `theme-color` in `index.html`. Im Handy-Browser lässt sie sich über „Zum Startbildschirm
hinzufügen“ wie eine App starten (ohne Adressleiste). Das Layout ist für schmale Bildschirme angepasst (Navigation als wischbare, mitlaufende Leiste ohne Abzeichen, kompakte Kopfzeile, Tippflächen ab 44 Pixel, weiche Seitenübergänge; alle Animationen entfallen bei „weniger Bewegung“); ein Lauf durch alle Seiten bei
375 Pixel Breite zeigte kein seitliches Überlaufen (lange Adressen brechen um).

Grenzen: Das Gerät läuft im Heimnetz über **HTTP**. Deshalb gibt es **keinen Service Worker** (braucht HTTPS), also kein Offline-Betrieb und
keine Push-Nachrichten, und manche Browser bieten die Installation nicht von sich aus an (das Hinzufügen zum Startbildschirm geht
trotzdem). Eine native Android- oder iOS-App ist damit **nicht** gebaut; sie wäre ein eigenes Vorhaben. Die Symbole sind aus dem Logo
gerendert; die Größe der Oberfläche liegt bei etwa 293 KiB von 300 KiB Budget (siehe Test), neue Bilder oder Module brauchen Platz.

### Umgebungs-Scan und Kanalempfehlung
`tppeak.radios scan` startet `/usr/libexec/tppeak/channel-scan.uc <Funkmodul>` als eigenen Prozess (das Funkmodul wird gegen die
uci-Liste geprüft, nie als freie Eingabe in einen Befehl gesetzt). Der Prozess fragt über das ubus-Objekt `iwinfo` (Paket
`rpcd-mod-iwinfo`) einen Scan über die erste Schnittstelle des Funkmoduls ab, rechnet die eigenen Netze (Adressen der eigenen
Schnittstellen) heraus und bewertet jeden wählbaren Kanal: Summe über alle fremden Netze aus Signal (dBm, -20 → 80, -100 → 0)
mal Überlappung (2,4 GHz: 100 % − 20 % je Kanalabstand, ab 5 Kanälen keine; 5 GHz: nur derselbe Kanal). Der niedrigste Wert
gewinnt; bei Gleichstand zuerst 1, 6, 11 (2,4 GHz). Gespeichert werden nur Kanal, Anzahl und stärkstes Signal je Kanal in
`/tmp/tppeak/chanscan-<Funkmodul>.json` (Arbeitsspeicher), keine Namen und keine Adressen der Nachbarn.
Grenzen: Der Scan kann das WLAN auf dem Band einige Sekunden stocken lassen (die Oberfläche fragt vorher nach). Es werden nur die
wählbaren Kanäle empfohlen (ohne DFS). Die Bewertung ist eine Näherung (keine Kanalbreiten über 20 MHz, keine Datenlast der
Nachbarn). Am Router noch nicht getestet.

Die Oberfläche zeigt das Ergebnis als **Kanalgrafik** (`js/core/chanmap.js` rechnet die Geometrie, `modules/radios` zeichnet das SVG):
ein Hügel je fremdem Netz, Höhe = Signalstärke, bei 2,4 GHz über 5 Kanäle breit (±2), bei 5 GHz nur über den eigenen Kanal;
der empfohlene Kanal ist gelb hinterlegt, der aktuelle gestrichelt. Die Werte stehen zusätzlich als Tabelle bereit (aufklappbar), und
die Grafik trägt eine Textbeschreibung. Dafür liefert der Scan je Netz nur Kanal und Signal (`aps`, höchstens 64), keine Namen.
