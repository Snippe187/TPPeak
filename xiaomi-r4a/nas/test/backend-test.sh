#!/bin/sh
# Testet rpcd, ACL und ucode-Backend in einem Wegwerf-Container (OpenWrt x86_64).
# NUR im Container ausführen: überschreibt Netzwerk-/WLAN-Konfiguration und das root-Passwort.
# Nicht abgedeckt: echtes WLAN, Ports, Neustart, uci-defaults.
[ -f /.dockerenv ] && [ -d /src/files ] || { echo "Abbruch: nur im Test-Container ausführen."; exit 1; }

FAILED=0
# Testwerte, nur für diesen Container
ADMIN1='container-test-admin-1'
ADMIN2='container-test-admin-2'
WIFI='container-test-wifi'

pass() { echo "OK    $1"; }
fail() { echo "FEHL  $1"; echo "      Antwort: $2"; FAILED=$((FAILED + 1)); }
expect() { case "$2" in *"$3"*) pass "$1" ;; *) fail "$1" "$2" ;; esac; }

echo "== Pakete installieren"
mkdir -p /var/lock /var/run/ubus /tmp
packages=$(grep -v '^#' /src/build/packages.txt | grep -v '^-' | tr '\n' ' ')
removed=$(grep '^-' /src/build/packages.txt | tr -d '-' | tr '\n' ' ')
echo "Kernel des Docker-Hosts: $(uname -r)"
# Nur für Hosts, auf denen HTTPS im Container scheitert (alter NAS-Kernel).
# apk prüft weiterhin die Signaturen (nie --allow-untrusted verwenden).
if [ "${TPPEAK_HTTP:-0}" = 1 ]; then
	for list in /etc/apk/repositories /etc/apk/repositories.d/*.list; do
		[ -f "$list" ] && sed -i 's#https://#http://#g' "$list"
	done
fi
apk update && { [ -z "$removed" ] || apk del $removed >/dev/null 2>&1 || true; } && apk add $packages || { echo "FEHL  Paketinstallation"; echo "ERGEBNIS: abgebrochen"; exit 1; }

echo "== TPPeak-Dateien und Beispielkonfiguration"
cp -R /src/files/. /
mkdir -p /usr/share/tppeak && cp /src/VERSION /usr/share/tppeak/VERSION
# Neustart im Container unterbinden
rm -f /sbin/reboot && printf '#!/bin/sh\nexit 0\n' > /sbin/reboot && chmod 755 /sbin/reboot
cat > /etc/config/network <<'EOF'
config device
	option name 'br-lan'
	option type 'bridge'
	list ports 'lan1'
	list ports 'lan2'
config interface 'lan'
	option device 'br-lan'
	option proto 'static'
	option ipaddr '192.168.1.1'
	option netmask '255.255.255.0'
config interface 'wan'
	option device 'wan'
	option proto 'dhcp'
EOF
cat > /etc/config/firewall <<'EOF'
config defaults
	option input 'REJECT'
	option output 'ACCEPT'
	option forward 'REJECT'
	option flow_offloading '1'
config zone
	option name 'lan'
	option input 'ACCEPT'
	list network 'lan'
config zone
	option name 'wan'
	list network 'wan'
EOF
cat > /etc/config/wireless <<'EOF'
config wifi-device 'radio0'
	option band '2g'
config wifi-device 'radio1'
	option band '5g'
EOF
printf "config system\n\toption hostname 'OpenWrt'\n" > /etc/config/system
printf "config dnsmasq\nconfig dhcp 'lan'\n\toption interface 'lan'\n" > /etc/config/dhcp
printf '4102444800 00:00:5e:00:53:01 192.168.1.10 beispiel-laptop *\n4102444800 00:00:5e:00:53:31 192.168.3.101 gast-handy *\n' > /tmp/dhcp.leases
passwd -d root >/dev/null 2>&1

echo "== Dienste starten"
# Wartet bis zu 60 s; bricht mit Diagnose ab, statt lauter Folgefehler zu melden.
wait_for() { # beschreibung befehl
	n=0
	until eval "$2" >/dev/null 2>&1; do
		n=$((n + 1))
		if [ "$n" -ge 60 ]; then
			echo "FEHL  $1 nicht bereit"; ps; ls -l /var/run/ubus; cat /tmp/*.service.log
			echo "ERGEBNIS: abgebrochen"; exit 1
		fi
		sleep 1
	done
}
ubusd >/tmp/ubusd.service.log 2>&1 &
wait_for "ubusd" "ubus list"
rpcd >/tmp/rpcd.service.log 2>&1 &
wait_for "rpcd" "ubus list session"
uhttpd -f -p 127.0.0.1:8080 -h /www/tppeak -u /ubus >/tmp/uhttpd.service.log 2>&1 &
wait_for "uhttpd" "uclient-fetch -q -O /dev/null http://127.0.0.1:8080/index.html"

NONE=00000000000000000000000000000000
SID=$NONE
rpc() { # objekt methode json-argumente
	uclient-fetch -q -T 20 -O - --post-data \
		"{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"call\",\"params\":[\"$SID\",\"$1\",\"$2\",$3]}" \
		http://127.0.0.1:8080/ubus 2>&1
}
login() { SID=$NONE; r=$(rpc session login "{\"username\":\"root\",\"password\":\"$1\"}"); SID=$(echo "$r" | jsonfilter -e '@.result[1].ubus_rpc_session' 2>/dev/null); [ -n "$SID" ] || { SID=$NONE; return 1; }; }
# printf statt echo: JSON-Escapes wie \n müssen unverändert beim Backend ankommen
setup_args() { printf '{"mode":"%s","hostname":"tppeak","country":"DE","zone":"Europe/London","ssid":"Beispielnetz","wifi_key":"%s","admin_password":"%s"}\n' "$1" "$WIFI" "$2"; }

echo "== Prüfungen"
expect "ubus-Objekte registriert" "$(ubus list 2>&1)" "tppeak.devices"
expect "info ohne Anmeldung" "$(rpc tppeak info '{}')" '"configured":false'
expect "Geräteliste ohne Anmeldung gesperrt" "$(rpc tppeak.devices list '{}')" '-32002'
expect "Einrichtung ohne Anmeldung gesperrt" "$(rpc tppeak setup_apply "$(setup_args ap $ADMIN1)")" '-32002'

if login ''; then pass "Anmeldung vor der Einrichtung"; else fail "Anmeldung vor der Einrichtung" "keine Sitzung"; fi
expect "gleiches Admin- und WLAN-Passwort abgelehnt" "$(rpc tppeak setup_apply "$(setup_args ap $WIFI)")" 'invalid'
expect "ungültiger Modus abgelehnt" "$(rpc tppeak setup_apply "$(setup_args x $ADMIN1)")" 'invalid'
expect "Zeilenumbruch im Passwort abgelehnt" "$(rpc tppeak setup_apply "$(setup_args ap 'abcdefghij\nklmnop')")" 'invalid'
# Annahme: ubus schneidet am Nullbyte ab. Geprüft wird dann der Rest "abc", der zu kurz ist.
# Käme der ganze Text an und rutschte durch, schlüge diese Prüfung fehl.
expect "am Nullbyte gekürztes Passwort abgelehnt" "$(rpc tppeak setup_apply "$(setup_args ap 'abc\u0000defghijklmnop')")" 'invalid'
expect "fremde Zeitzone im Assistenten abgelehnt" "$(rpc tppeak setup_apply "$(setup_args ap $ADMIN1 | sed 's#Europe/London#Mars/Base#')")" 'invalid'
expect "noch nichts gespeichert" "$(uci -q get tppeak.main.configured)" '0'
expect "Einrichtung (Access Point)" "$(rpc tppeak setup_apply "$(setup_args ap $ADMIN1)")" '"ok":true'
expect "Betriebsart gespeichert" "$(uci -q get tppeak.main.mode)" 'ap'
expect "Assistent ohne Zustimmung: Prüfung aus" "$(uci -q get tppeak.update.auto)" '0'
expect "Zeitzone aus dem Assistenten gespeichert" "$(uci -q get system.@system[0].zonename)" 'Europe/London'
expect "Zeitzone als Regel gespeichert" "$(uci -q get system.@system[0].timezone)" 'GMT0BST'
expect "WAN-Port in der Bridge" "$(uci -q get network.@device[0].ports)" 'wan'
expect "LAN per DHCP" "$(uci -q get network.lan.proto)" 'dhcp'
expect "WLAN-Name gesetzt (Radio 2)" "$(uci -q get wireless.default_radio1.ssid)" 'Beispielnetz'
expect "zweite Einrichtung abgelehnt" "$(rpc tppeak setup_apply "$(setup_args ap $ADMIN1)")" 'configured'

if login ''; then fail "leeres Passwort danach gesperrt" "Anmeldung gelang"; else pass "leeres Passwort danach gesperrt"; fi
if login 'ganz-falsches-passwort'; then fail "falsches Passwort gesperrt" "Anmeldung gelang"; else pass "falsches Passwort gesperrt"; fi
if login "$ADMIN1"; then pass "Anmeldung mit Admin-Passwort"; else fail "Anmeldung mit Admin-Passwort" "keine Sitzung"; fi

expect "Geräteliste" "$(rpc tppeak.devices list '{}')" 'beispiel-laptop'
expect "Gastgerät wird erkannt" "$(rpc tppeak.devices list '{}' | jsonfilter -e '@.result[1].devices[@.mac="00:00:5e:00:53:31"].guest')" 'true'
expect "normales Gerät ist kein Gast" "$(rpc tppeak.devices list '{}' | jsonfilter -e '@.result[1].devices[@.mac="00:00:5e:00:53:01"].guest')" 'false'
expect "Gerät speichern" "$(rpc tppeak.devices set '{"mac":"00:00:5e:00:53:01","alias":"Beispiel","category":"computer","policy":"allow"}')" '"ok":true'
expect "Name bleibt erhalten" "$(rpc tppeak.devices list '{}')" '"alias":"Beispiel"'
expect "Name mit Umlaut" "$(rpc tppeak.devices set '{"mac":"00:00:5e:00:53:01","alias":"Büro","category":"computer","policy":"allow"}')" '"ok":true'
expect "Steuerzeichen im Namen abgelehnt" "$(rpc tppeak.devices set '{"mac":"00:00:5e:00:53:01","alias":"a\tb","category":"none","policy":"none"}')" 'invalid'
expect "ungültige MAC abgelehnt" "$(rpc tppeak.devices set '{"mac":"x","alias":"","category":"none","policy":"none"}')" 'invalid'

expect "Passwortwechsel: falsches altes" "$(rpc tppeak set_admin_password '{"old":"falsch-falsch","new":"container-test-admin-9"}')" 'auth'
expect "Passwortwechsel" "$(rpc tppeak set_admin_password "{\"old\":\"$ADMIN1\",\"new\":\"$ADMIN2\"}")" '"ok":true'
if login "$ADMIN2"; then pass "Anmeldung mit neuem Passwort"; else fail "Anmeldung mit neuem Passwort" "keine Sitzung"; fi

expect "Umschalten auf Router" "$(rpc tppeak set_mode '{"mode":"router"}')" '"ok":true'
expect "LAN wieder fest" "$(uci -q get network.lan.proto)" 'static'
case " $(uci -q get network.@device[0].ports) " in *" wan "*) fail "WAN-Port aus der Bridge" "noch enthalten" ;; *) pass "WAN-Port aus der Bridge" ;; esac

echo "== WLAN-Bänder"
expect "beide Bänder gemeldet" "$(rpc tppeak.radios get '{}')" '"band":"5g"'
expect "5 GHz ausschalten" "$(rpc tppeak.radios set '{"radio":"radio1","enabled":false}')" '"ok":true'
expect "5 GHz gespeichert als aus" "$(uci -q get wireless.radio1.disabled)" '1'
expect "2,4 GHz unverändert" "$(uci -q get wireless.radio0.disabled)" '0'
expect "5 GHz einschalten" "$(rpc tppeak.radios set '{"radio":"radio1","enabled":true}')" '"ok":true'
expect "5 GHz gespeichert als an" "$(uci -q get wireless.radio1.disabled)" '0'
expect "fremder Abschnitt abgelehnt" "$(rpc tppeak.radios set '{"radio":"default_radio0","enabled":false}')" 'invalid'

echo "== WLAN-Zeitplan"
sched() { printf '{"radio":"%s","enabled":%s,"windows":[%s]}\n' "$1" "$2" "$3"; }
rm -f /tmp/tppeak/time-ok
expect "ungültiges Fenster abgelehnt" "$(rpc tppeak.radios set_schedule "$(sched radio1 true '"8 23:00-06:00"')")" 'invalid'
expect "gleiche Uhrzeiten abgelehnt" "$(rpc tppeak.radios set_schedule "$(sched radio1 true '"1 06:00-06:00"')")" 'invalid'
expect "Plan ohne Fenster abgelehnt" "$(rpc tppeak.radios set_schedule "$(sched radio1 true '')")" 'invalid'
expect "unbekanntes Funkmodul abgelehnt" "$(rpc tppeak.radios set_schedule "$(sched radio9 true '"1 01:00-02:00"')")" 'invalid'
expect "Plan speichern" "$(rpc tppeak.radios set_schedule "$(sched radio1 true '"1234567 23:00-06:00"')")" '"ok":true'
expect "Übersicht nennt den WLAN-Plan" "$(rpc tppeak.schedules get '{}' | tr -d ' ')" '"kind":"radio"'
expect "Übersicht nennt das Zeitfenster" "$(rpc tppeak.schedules get '{}')" '1234567 23:00-06:00'
expect "Fenster gespeichert" "$(uci -q get tppeak.sched_radio1.window)" '23:00-06:00'
expect "ohne bestätigte Uhrzeit schaltet nichts" "$(rpc tppeak.radios tick '{}')" '"changed":false'
expect "Kanäle werden angeboten (2,4 GHz)" "$(rpc tppeak.radios get '{}' | tr -d ' \n\t')" '"channels":["1","2"'
expect "Kanal 6 auf radio0 setzen" "$(rpc tppeak.radios set_channel '{"radio":"radio0","channel":"6"}')" '"ok":true'
expect "Kanal gespeichert" "$(uci -q get wireless.radio0.channel)" '6'
expect "Kanal wird gemeldet" "$(rpc tppeak.radios get '{}' | tr -d ' \n\t')" '"channel":"6"'
expect "5-GHz-Kanal auf dem 2,4-GHz-Band abgelehnt" "$(rpc tppeak.radios set_channel '{"radio":"radio0","channel":"36"}')" 'invalid'
expect "2,4-GHz-Kanal auf dem 5-GHz-Band abgelehnt" "$(rpc tppeak.radios set_channel '{"radio":"radio1","channel":"6"}')" 'invalid'
expect "DFS-Kanal abgelehnt" "$(rpc tppeak.radios set_channel '{"radio":"radio1","channel":"100"}')" 'invalid'
expect "Kanal 0 abgelehnt" "$(rpc tppeak.radios set_channel '{"radio":"radio0","channel":"0"}')" 'invalid'
expect "Kanal mit Text abgelehnt" "$(rpc tppeak.radios set_channel '{"radio":"radio0","channel":"6; reboot"}')" 'invalid'
expect "unbekanntes Funkmodul beim Kanal abgelehnt" "$(rpc tppeak.radios set_channel '{"radio":"radio9","channel":"6"}')" 'invalid'
expect "abgelehnte Kanäle ändern nichts" "$(uci -q get wireless.radio0.channel)" '6'
expect "5-GHz-Kanal 44 setzen" "$(rpc tppeak.radios set_channel '{"radio":"radio1","channel":"44"}')" '"ok":true'
expect "automatisch wählen" "$(rpc tppeak.radios set_channel '{"radio":"radio0","channel":"auto"}')" '"ok":true'
expect "automatisch gespeichert" "$(uci -q get wireless.radio0.channel)" 'auto'
cat > /tmp/chanscan-test.uc <<'EOS'
import * as s from 'tppeak.chanscan';
let results = [
	{ ssid: 'a', bssid: '00:00:5e:00:53:a1', channel: 1, signal: -40 }, { ssid: 'b', bssid: '00:00:5e:00:53:a2', channel: 1, signal: -70 },
	{ ssid: 'c', bssid: '00:00:5e:00:53:a3', channel: 6, signal: -50 }, { ssid: 'eigenes', bssid: '00:00:5E:00:53:FF', channel: 11, signal: -30 },
	{ ssid: 'kaputt', channel: 'x', signal: -50 }
];
let sum = s.summarize(results, [ '00:00:5e:00:53:ff' ], '2g');
let five = s.summarize([ { bssid: '00:00:5e:00:53:b1', channel: 36, signal: -30 }, { bssid: '00:00:5e:00:53:b2', channel: 44, signal: -60 } ], [], '5g');
printf('%J', [
	sum.total, sum.channels['1'].count, sum.channels['1'].strongest, s.recommend(sum.aps, [ '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11' ], '2g').channel,
	s.recommend(five.aps, [ '36', '40', '44', '48' ], '5g').channel, s.recommend([], [ '1', '6', '11' ], '2g').channel,
	s.overlap('2g', 1, 3), s.overlap('2g', 1, 6), s.overlap('5g', 36, 40), s.overlap('5g', 36, 36), s.weight(-50), s.weight(-10), s.weight(-120), s.weight('x')
]);
EOS
expect "Kanal-Auswertung (Zählung, eigenes Netz ausgenommen, Empfehlung, Überlappung)" "$(ucode /tmp/chanscan-test.uc | tr -d ' \n\t')" '[3,2,-40,"11","40","1",60,0,0,100,50,80,0,0]'
expect "Scan ohne Anmeldung gesperrt" "$(keep=$SID; SID=$NONE; rpc tppeak.radios scan '{"radio":"radio0"}'; SID=$keep)" '-32002'
expect "Scan: unbekanntes Funkmodul abgelehnt" "$(rpc tppeak.radios scan '{"radio":"radio9"}')" 'invalid'
expect "Scan: Funkmodul mit Befehlszeichen abgelehnt" "$(rpc tppeak.radios scan '{"radio":"radio0; reboot"}')" 'invalid'
expect "Scan starten" "$(rpc tppeak.radios scan '{"radio":"radio0"}')" '"ok":true'
i=0; sleep 1; while [ -e /tmp/tppeak/chanscan.running ] && [ "$i" -lt 60 ]; do sleep 1; i=$((i + 1)); done
expect "Scan läuft danach nicht mehr" "$(rpc tppeak.radios scan_get '{"radio":"radio0"}' | tr -d ' \n\t')" '"running":false'
if rpc tppeak.radios scan_get '{"radio":"radio0"}' | tr -d ' \n\t' | grep -q '"error":"[a-z_]*"'; then pass "ohne Funkgerät meldet der Scan einen Fehler (kein Absturz)"; else fail "ohne Funkgerät meldet der Scan einen Fehler (kein Absturz)" "$(rpc tppeak.radios scan_get '{"radio":"radio0"}')"; fi
expect "Zeitzone setzen" "$(rpc tppeak.radios set_timezone '{"zone":"Europe/Berlin"}')" '"ok":true'
expect "Zeitzone gespeichert" "$(uci -q get system.@system[0].timezone)" 'CET-1CEST'
expect "fremde Zeitzone abgelehnt" "$(rpc tppeak.radios set_timezone '{"zone":"x"}')" 'invalid'
expect "Gerätezeit wird gemeldet" "$(rpc tppeak.radios get '{}' | grep -cE '"time":"[0-2][0-9]:[0-5][0-9]"')" '1'

cat > /tmp/window-test.uc <<'EOF'
import * as w from 'tppeak.timewindow';
let night = [ '5 23:00-06:00' ], day = [ '1 08:00-09:30' ];
printf("%J", [
	w.active(night, 5, 22 * 60 + 59), w.active(night, 5, 23 * 60), w.active(night, 6, 5 * 60 + 59), w.active(night, 6, 6 * 60),
	w.active(night, 6, 23 * 60), w.active(day, 1, 8 * 60 + 8), w.active(day, 1, 9 * 60 + 30), w.active(day, 2, 9 * 60),
	w.active([ '7 23:00-01:00' ], 1, 30), !!w.parse('1 08:09-09:08'), !!w.parse('21 01:00-02:00')
]);
EOF
expect "Fenster inklusive Tageswechsel und führender Nullen" "$(ucode /tmp/window-test.uc | tr -d ' ')" '[false,true,true,false,false,true,false,false,true,true,false]'

cat > /tmp/step-test.uc <<'EOF'
import { cursor } from 'uci';
import * as s from 'tppeak.radioschedule';
// Änderungen bleiben unbestätigt im Cursor und werden nicht gespeichert
let uci = cursor(), out = [];
function state() { push(out, [ uci.get('wireless', 'radio1', 'disabled'), uci.get('tppeak', 'sched_radio1', 'holding') ?? '0' ]); }
uci.set('wireless', 'radio1', 'disabled', '0');
s.step(uci, 1, 23 * 60); state();       // Fenster beginnt: aus
s.step(uci, 2, 7 * 60); state();        // Fenster endet: an
uci.set('wireless', 'radio1', 'disabled', '1');
s.step(uci, 2, 23 * 60); s.step(uci, 3, 7 * 60); state();   // von Hand aus bleibt aus
printf("%J", out);
EOF
expect "Zeitplan schaltet nur selbst Abgeschaltetes wieder ein" "$(ucode /tmp/step-test.uc | tr -d ' ')" '[["1","1"],["0","0"],["1","0"]]'
expect "Plan abschalten" "$(rpc tppeak.radios set_schedule "$(sched radio1 false '')")" '"ok":true'

echo "== Speedtest"
keep=$SID; SID=$NONE
expect "Speedtest ohne Anmeldung gesperrt" "$(rpc tppeak.speedtest get '{}')" '-32002'
expect "Speedtest starten ohne Anmeldung gesperrt" "$(rpc tppeak.speedtest start '{}')" '-32002'
SID=$keep
expect "Speedtest: anfangs ohne Ergebnisse" "$(rpc tppeak.speedtest get '{}' | tr -d ' \n\t')" '"results":[]'
expect "Speedtest: feste Gegenstelle" "$(rpc tppeak.speedtest get '{}')" '"server":"speed.cloudflare.com"'
expect "uclient-fetch kann Dateien senden" "$(uclient-fetch --help 2>&1)" 'post-file'
expect "ping steht zur Verfügung" "$(ping -c 1 -W 1 127.0.0.1 2>&1)" 'min/avg/max'
cat > /tmp/speedtest-test.uc <<'EOS'
import * as st from 'tppeak.speedtest';
let c = clock(true);
let out = [
	st.parse_ping('5 packets transmitted, round-trip min/avg/max = 10.2/12.34/15.9 ms'),
	st.parse_ping('nichts'),
	st.rate(12500000, 1), st.rate(1000, 0), st.rate(null, 1),
	st.pick_size(2000000, 1, 8, 100000000), st.pick_size(2000000, 0.001, 8, 100000000), st.pick_size(2000000, 100, 8, 100000000),
	length(st.history_add([1,2,3,4,5,6,7,8,9,10], 11)), st.history_add([1,2,3,4,5,6,7,8,9,10], 11)[0],
	type(c) == 'array' && length(c) == 2
];
print(sprintf('%J', out));
EOS
expect "Speedtest-Rechnung stimmt (Ping, Rate, Größe, Verlauf, Uhr)" "$(ucode /tmp/speedtest-test.uc | tr -d ' \n\t')" '[12.3,null,100000,null,null,16000000,100000000,2000000,10,2,true]'
expect "Speedtest startet" "$(rpc tppeak.speedtest start '{}')" '"ok":true'
i=0; sleep 1; while [ -e /tmp/tppeak/speedtest.running ] && [ "$i" -lt 120 ]; do sleep 1; i=$((i + 1)); done
expect "Speedtest endet und trägt ein Ergebnis ein" "$(rpc tppeak.speedtest get '{}' | tr -d ' \n\t')" '"results":[{"time":'
expect "Speedtest läuft danach nicht mehr" "$(rpc tppeak.speedtest get '{}' | tr -d ' \n\t')" '"running":false'
expect "Upload-Datei aufgeräumt" "$(ls /tmp/tppeak/speedtest.upload 2>&1)" 'No such file'

echo "== TPPeak-Geräte im Netzwerk"
keep=$SID; SID=$NONE
expect "Geräteliste ohne Anmeldung gesperrt" "$(rpc tppeak.peers get '{}')" '-32002'
expect "Suche ohne Anmeldung gesperrt" "$(rpc tppeak.peers scan '{}')" '-32002'
SID=$keep
expect "umdns ist installiert" "$(ls /usr/sbin/umdns 2>&1)" '/usr/sbin/umdns'
expect "Ankündigung anfangs an" "$(rpc tppeak.peers get '{}' | tr -d ' \n\t')" '"announce":true'
expect "Dienstdatei steht nach dem Abruf" "$(cat /etc/umdns/tppeak.json 2>&1)" '"service": "_tppeak._tcp.local"'
expect "Dienstdatei nennt das Modell" "$(cat /etc/umdns/tppeak.json)" 'device=xiaomi-r4a'
expect "Dienstdatei nennt die Version" "$(cat /etc/umdns/tppeak.json)" 'version='
expect "Dienstdatei nennt den Hostnamen" "$(cat /etc/umdns/tppeak.json)" "\"instance\": \"$(uci -q get system.@system[0].hostname)\""
expect "Ankündigung ausschalten" "$(rpc tppeak.peers set '{"announce":false}')" '"ok":true'
expect "Dienstdatei entfernt" "$(ls /etc/umdns/tppeak.json 2>&1)" 'No such file'
expect "Ankündigung eingeschaltet" "$(rpc tppeak.peers set '{"announce":true}')" '"ok":true'
expect "Dienstdatei wieder da" "$(cat /etc/umdns/tppeak.json 2>&1)" '_tppeak._tcp.local'
expect "falscher Typ abgelehnt" "$(rpc tppeak.peers set '{"announce":"ja"}')" '"result":[2]'
cat > /tmp/peers-test.uc <<'EOS'
import * as p from 'tppeak.peers';
let browse = { '_tppeak._tcp': {
	wohnzimmer: { iface: 'br-lan', port: 80, ipv4: '192.168.1.21' }, buero: { ipv4: [ '192.168.1.22' ] },
	boese: { ipv4: '8.8.8.8' }, doppelt: { ipv4: '192.168.1.21' } }, '_ssh._tcp': { x: { ipv4: '192.168.1.30' } } };
let info = '{"jsonrpc":"2.0","id":1,"result":[0,{"product":"TPPeak","device":"xiaomi-r4a","version":"0.1.0","configured":true,"mode":"ap"}]}';
printf('%J', [
	p.valid_ip('192.168.1.5'), p.valid_ip('10.0.0.1'), p.valid_ip('172.16.0.1'), p.valid_ip('172.32.0.1'), p.valid_ip('8.8.8.8'),
	p.valid_ip('127.0.0.1'), p.valid_ip('192.168.001.5'), p.valid_ip('192.168.1.256'), p.valid_ip('169.254.1.1'), p.valid_ip(null),
	p.parse_browse(browse), p.clean_name('a<b'),
	p.parse_info(info), p.parse_info(replace(info, 'TPPeak', 'Anderes')), p.parse_info(replace(info, '0.1.0', '0 1')), p.parse_info(replace(info, '"ap"', '"x"'))
]);
EOS
expect "Peer-Prüfungen (Adressen, Browse-Auswertung, Info-Antwort)" "$(ucode /tmp/peers-test.uc | tr -d ' \n\t')" '[true,true,true,false,false,false,false,false,true,false,[{"name":"wohnzimmer","ip":"192.168.1.21"},{"name":"buero","ip":"192.168.1.22"}],"?",{"device":"xiaomi-r4a","version":"0.1.0","mode":"ap","configured":true},null,null,null]'
expect "Suche starten" "$(rpc tppeak.peers scan '{}')" '"ok":true'
i=0; sleep 1; while [ -e /tmp/tppeak/peers.running ] && [ "$i" -lt 60 ]; do sleep 1; i=$((i + 1)); done
expect "Suche endet ohne Fehler im Dienst (ohne laufenden umdns: Hinweis, keine Geräte)" "$(rpc tppeak.peers get '{}' | tr -d ' \n\t')" '"peers":[]'
expect "Suche läuft danach nicht mehr" "$(rpc tppeak.peers get '{}' | tr -d ' \n\t')" '"running":false'

echo "== Updates"
keep=$SID; SID=$NONE
expect "Updates ohne Anmeldung gesperrt" "$(rpc tppeak.update get '{}')" '-32002'
expect "Prüfung ohne Anmeldung gesperrt" "$(rpc tppeak.update check '{}')" '-32002'
expect "Einstellung ohne Anmeldung gesperrt" "$(rpc tppeak.update set '{"auto":true}')" '-32002'
SID=$keep
expect "automatische Prüfung anfangs aus" "$(rpc tppeak.update get '{}' | tr -d ' \n\t')" '"auto":false'
expect "Quelle ist das TPPeak-Repo" "$(rpc tppeak.update get '{}')" 'https://raw.githubusercontent.com/Snippe187/TPPeak/main/xiaomi-r4a/update.json'
expect "eigene Version wird gemeldet" "$(rpc tppeak.update get '{}' | tr -d ' \n\t')" '"current":"'
expect "automatische Prüfung einschalten" "$(rpc tppeak.update set '{"auto":true}')" '"ok":true'
expect "Schalter gespeichert" "$(uci -q get tppeak.update.auto)" '1'
expect "falscher Typ abgelehnt" "$(rpc tppeak.update set '{"auto":"ja"}')" '"result":[2]'
expect "Standard: täglich" "$(rpc tppeak.update get '{}' | tr -d ' \n\t')" '"freq":"daily"'
expect "Standard: 4 Uhr" "$(rpc tppeak.update get '{}' | tr -d ' \n\t')" '"hour":4'
expect "Rhythmus wöchentlich, Mittwoch, 22 Uhr" "$(rpc tppeak.update set '{"auto":true,"freq":"weekly","day":3,"hour":22}')" '"ok":true'
expect "Rhythmus gespeichert" "$(uci -q get tppeak.update.freq)" 'weekly'
expect "Wochentag gespeichert" "$(uci -q get tppeak.update.day)" '3'
expect "Stunde gespeichert" "$(uci -q get tppeak.update.hour)" '22'
expect "Einstellungen werden gemeldet" "$(rpc tppeak.update get '{}' | tr -d ' \n\t')" '"freq":"weekly","day":3,"hour":22'
expect "unbekannter Rhythmus abgelehnt" "$(rpc tppeak.update set '{"auto":true,"freq":"monatlich","day":3,"hour":22}')" 'invalid'
expect "Wochentag 8 abgelehnt" "$(rpc tppeak.update set '{"auto":true,"freq":"weekly","day":8,"hour":22}')" 'invalid'
expect "Stunde 24 abgelehnt" "$(rpc tppeak.update set '{"auto":true,"freq":"weekly","day":3,"hour":24}')" 'invalid'
expect "Stunde als Text abgelehnt" "$(rpc tppeak.update set '{"auto":true,"freq":"weekly","day":3,"hour":"x"}')" '"result":[2]'
expect "abgelehnte Werte ändern nichts" "$(uci -q get tppeak.update.hour)" '22'
expect "nur Schalter senden behält Rhythmus und Zeit" "$(rpc tppeak.update set '{"auto":true}')" '"ok":true'
expect "Zeit blieb erhalten" "$(uci -q get tppeak.update.hour)" '22'
expect "Wochentag blieb erhalten" "$(uci -q get tppeak.update.day)" '3'
cat > /tmp/update-due-test.uc <<'EOS'
import * as u from 'tppeak.update';
let daily = { auto: true, freq: 'daily', day: 1, hour: 4 };
printf('%J', [
	u.due(daily, 3, 285), u.due(daily, 3, 345), u.due({ ...daily, freq: 'weekly', day: 1 }, 3, 285), u.due({ ...daily, freq: 'weekly', day: 3 }, 3, 285),
	u.due({ ...daily, auto: false }, 3, 285), u.due(daily, 3, '285'), u.due({ ...daily, hour: 0 }, 1, 45), u.due({ ...daily, hour: 23 }, 1, 1425)
]);
EOS
expect "Zeitpunkt der Prüfung (täglich, wöchentlich, Grenzen, aus)" "$(ucode /tmp/update-due-test.uc | tr -d ' \n\t')" '[true,false,false,true,false,false,true,true]'
expect "automatische Prüfung ausschalten" "$(rpc tppeak.update set '{"auto":false}')" '"ok":true'
expect "Cron-Zeile für die Update-Prüfung (uci-defaults)" "$(grep -c 'update-check.uc scheduled' /src/files/etc/uci-defaults/90-tppeak)" '1'
expect "Update-Datei im Repo ist gültig" "$(ucode -e 'import * as u from "tppeak.update"; import { readfile } from "fs"; let r = u.check_manifest(readfile(ARGV[0]), "0.0.1"); printf("%s", r?.state);' -- /src/update.json)" 'available'
cat > /tmp/update-test.uc <<'EOS'
import * as u from 'tppeak.update';
let base = { schema: 1, device: 'xiaomi-r4a', version: '0.2.0', released: '2026-12-15', url: 'https://github.com/Snippe187/TPPeak/releases', notes: 'Hinweis' };
function rep(n) { let s = ''; for (let i = 0; i < n; i++) s += 'x'; return s; }
function m(over) { let d = { ...base }; for (let k in keys(over)) d[k] = over[k]; return sprintf('%J', d); }
printf('%J', [
	u.check_manifest(m({}), '0.1.0')?.state, u.check_manifest(m({}), '0.2.0')?.state, u.check_manifest(m({}), '0.3.1')?.state, u.check_manifest(m({}), 'dev')?.state,
	u.check_manifest(m({ device: 'anderes' }), '0.1.0'), u.check_manifest(m({ schema: 2 }), '0.1.0'), u.check_manifest(m({ version: '1.2' }), '0.1.0'),
	u.check_manifest(m({ url: 'https://github.com/Anderer/TPPeak' }), '0.1.0'), u.check_manifest(m({ url: 'https://github.com.evil.example/Snippe187/TPPeak' }), '0.1.0'),
	u.check_manifest(m({ url: 'javascript:alert(1)' }), '0.1.0'), u.check_manifest(m({ notes: 'a' + chr(10) + 'b' }), '0.1.0'),
	u.check_manifest(m({ notes: rep(301) }), '0.1.0'), u.check_manifest('kein json', '0.1.0'),
	u.check_manifest(m({ pad: rep(5000) }), '0.1.0'),
	u.compare([ 0, 2, 0 ], [ 0, 1, 0 ]), u.compare([ 1, 0, 0 ], [ 0, 9, 9 ]), u.compare([ 0, 1, 0 ], [ 0, 1, 0 ]), u.compare([ 0, 1, 9 ], [ 0, 2, 0 ]),
	u.parse_version('01.2.3'), u.parse_version('1.2.3.4')
]);
EOS
expect "Update-Prüfung der Beschreibungsdatei (Versionen, Gerät, Link, Größe)" "$(ucode /tmp/update-test.uc | tr -d ' \n\t')" '["available","current","current","unknown",null,null,null,null,null,null,null,null,null,null,1,1,0,-1,null,null]'
expect "Prüfung starten" "$(rpc tppeak.update check '{}')" '"ok":true'
i=0; sleep 1; while [ -e /tmp/tppeak/update.running ] && [ "$i" -lt 60 ]; do sleep 1; i=$((i + 1)); done
expect "Prüfung läuft danach nicht mehr" "$(rpc tppeak.update get '{}' | tr -d ' \n\t')" '"running":false'
if rpc tppeak.update get '{}' | tr -d ' \n\t' | grep -q '"checked":0,'; then fail "Prüfung trägt einen Zeitpunkt ein" "checked ist 0"; else pass "Prüfung trägt einen Zeitpunkt ein"; fi

echo "== System"
keep=$SID; SID=$NONE
expect "Systeminfo ohne Anmeldung gesperrt" "$(rpc tppeak.system get '{}')" '-32002'
expect "Protokoll ohne Anmeldung gesperrt" "$(rpc tppeak.system log '{}')" '-32002'
expect "Hostname ohne Anmeldung gesperrt" "$(rpc tppeak.system set_hostname '{"hostname":"x"}')" '-32002'
expect "Neustart ohne Anmeldung gesperrt" "$(rpc tppeak.system reboot '{}')" '-32002'
expect "Werkseinstellung ohne Anmeldung gesperrt" "$(rpc tppeak.system factory_reset '{"password":"x"}')" '-32002'
SID=$keep
HOSTBEFORE=$(uci -q get system.@system[0].hostname)
expect "Systeminfo nennt den Hostnamen" "$(rpc tppeak.system get '{}' | tr -d ' \n\t')" "\"hostname\":\"$HOSTBEFORE\""
expect "Systeminfo nennt die Version" "$(rpc tppeak.system get '{}' | tr -d ' \n\t')" '"version":"'
expect "Hostname mit Leerzeichen abgelehnt" "$(rpc tppeak.system set_hostname '{"hostname":"a b"}')" 'invalid'
expect "Hostname mit führendem Strich abgelehnt" "$(rpc tppeak.system set_hostname '{"hostname":"-a"}')" 'invalid'
expect "Hostname mit Punkt abgelehnt" "$(rpc tppeak.system set_hostname '{"hostname":"a.b"}')" 'invalid'
expect "zu langer Hostname abgelehnt" "$(rpc tppeak.system set_hostname '{"hostname":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"}')" 'invalid'
expect "leerer Hostname abgelehnt" "$(rpc tppeak.system set_hostname '{"hostname":""}')" 'invalid'
expect "abgelehnte Namen ändern nichts" "$(uci -q get system.@system[0].hostname)" "$HOSTBEFORE"
expect "Hostname ändern" "$(rpc tppeak.system set_hostname '{"hostname":"tppeak-test"}')" '"ok":true'
expect "Hostname gespeichert" "$(uci -q get system.@system[0].hostname)" 'tppeak-test'
expect "neuer Hostname wird gemeldet" "$(rpc tppeak.system get '{}' | tr -d ' \n\t')" '"hostname":"tppeak-test"'
expect "Hostname zurücksetzen" "$(rpc tppeak.system set_hostname "{\"hostname\":\"$HOSTBEFORE\"}")" '"ok":true'
expect "Protokoll als Liste" "$(rpc tppeak.system log '{}' | tr -d ' \n\t')" '"lines":['
expect "Werkseinstellung ohne Passwort abgelehnt" "$(rpc tppeak.system factory_reset '{"password":""}')" 'invalid'
expect "Werkseinstellung mit falschem Passwort abgelehnt" "$(rpc tppeak.system factory_reset '{"password":"falsches-passwort-123"}')" '"error":"auth"'
expect "nach der abgelehnten Werkseinstellung ist alles noch da" "$(uci -q get tppeak.main.configured)" '1'

echo "== Gastnetz"
guest() { printf '{"enabled":%s,"ssid":"%s","key":"%s"}\n' "$1" "$2" "$3"; }
GKEY='container-test-gast'
expect "anfangs aus" "$(rpc tppeak.guest get '{}')" '"enabled":false'
expect "ohne Schlüssel abgelehnt" "$(rpc tppeak.guest set "$(guest true Gast '')")" 'invalid'
expect "kurzer Schlüssel abgelehnt" "$(rpc tppeak.guest set "$(guest true Gast kurz)")" 'invalid'
expect "WLAN-Passwort des Hauptnetzes abgelehnt" "$(rpc tppeak.guest set "$(guest true Gast "$WIFI")")" 'invalid'
expect "Name des Hauptnetzes abgelehnt" "$(rpc tppeak.guest set "$(guest true Beispielnetz "$GKEY")")" 'invalid'
expect "Admin-Passwort als Gast-Schlüssel abgelehnt" "$(rpc tppeak.guest set "$(guest true Gast "$ADMIN2")")" 'invalid'
expect "bis hier nichts angelegt" "$(uci -q get network.guest || echo fehlt)" 'fehlt'
expect "Gastnetz einschalten" "$(rpc tppeak.guest set "$(guest true Gast "$GKEY")")" '"ok":true'
expect "eigene Bridge" "$(uci -q get network.guest.device)" 'br-guest'
expect "eigenes DHCP" "$(uci -q get dhcp.guest.interface)" 'guest'
expect "Zone sperrt Zugriff auf den Router" "$(uci -q get firewall.tppeak_guest_zone.input)" 'REJECT'
expect "Zone sperrt Weiterleitung" "$(uci -q get firewall.tppeak_guest_zone.forward)" 'REJECT'
expect "genau eine Weiterleitung aus dem Gastnetz" "$(uci show firewall | grep -c '=forwarding')" '1'
expect "diese führt ins WAN" "$(uci -q get firewall.tppeak_guest_wan.dest)" 'wan'
expect "private Netze gesperrt" "$(uci -q get firewall.tppeak_guest_private.dest_ip)" '192.168.0.0/16'
expect "WLAN auf Band 1" "$(uci -q get wireless.guest_radio0.network)" 'guest'
expect "WLAN auf Band 2 mit Isolation" "$(uci -q get wireless.guest_radio1.isolate)" '1'
expect "Hauptnetz unverändert" "$(uci -q get wireless.default_radio0.ssid)" 'Beispielnetz'
answer=$(rpc tppeak.guest get '{}')
case "$answer" in *"$GKEY"*) fail "Schlüssel wird nicht ausgegeben" "enthalten" ;; *'"enabled":true'*) pass "Schlüssel wird nicht ausgegeben" ;; *) fail "Schlüssel wird nicht ausgegeben" "$answer" ;; esac
# Prüft nur, ob fw4 die Regel in den Regelsatz übernimmt, nicht den echten Datenverkehr
# Ohne netifd kennt fw4 keine Geräte. Nur für diese Prüfung vorgeben und danach verwerfen.
uci set firewall.tppeak_guest_zone.device='br-guest'
uci set firewall.@zone[1].device='wan'
ruleset=$(fw4 print 2>/dev/null)
uci revert firewall
expect "fw4 übernimmt die Sperrregel" "$ruleset" 'TPPeak-Guest-no-private'
echo "$ruleset" | grep 'TPPeak-Guest' | sed 's/^[[:space:]]*/      Regel: /'
expect "Gastnetz ausschalten" "$(rpc tppeak.guest set "$(guest false '' '')")" '"ok":true'
expect "Gast-WLAN aus" "$(uci -q get wireless.guest_radio0.disabled)" '1'
expect "wieder ein mit gespeichertem Schlüssel" "$(rpc tppeak.guest set "$(guest true Gast '')")" '"ok":true'
expect "Schlüssel erhalten" "$(uci -q get wireless.guest_radio1.key)" "$GKEY"
expect "Wechsel zu Access Point" "$(rpc tppeak set_mode '{"mode":"ap"}')" '"ok":true'
expect "Gast-WLAN dabei abgeschaltet (Band 1)" "$(uci -q get wireless.guest_radio0.disabled)" '1'
expect "Gast-WLAN dabei abgeschaltet (Band 2)" "$(uci -q get wireless.guest_radio1.disabled)" '1'

echo "== Gastnetz im Access-Point-Modus"
service_enabled() { ls /etc/rc.d/S*"$1" >/dev/null 2>&1 && echo an || echo aus; }
lan_option() { uci -q get "firewall.@zone[0].$1" || echo fehlt; }
expect "Router-Modus: kein NAT zum LAN" "$(lan_option masq_src)" 'fehlt'
expect "AP ohne Gastnetz: Firewall aus" "$(service_enabled firewall)" 'aus'
expect "Einschalten im AP-Modus" "$(rpc tppeak.guest set "$(guest true Gast '')")" '"ok":true'
expect "Modus wird gemeldet" "$(rpc tppeak.guest get '{}')" '"mode":"ap"'
expect "Gäste gehen über die LAN-Zone hinaus" "$(uci -q get firewall.tppeak_guest_wan.dest)" 'lan'
expect "Sperre privater Netze Richtung LAN" "$(uci -q get firewall.tppeak_guest_private.dest)" 'lan'
expect "Heimnetz-Bereich gesperrt" "$(uci -q get firewall.tppeak_guest_private.dest_ip)" '192.168.0.0/16'
expect "Gast-Zone sperrt weiter den Zugriff aufs Gerät" "$(uci -q get firewall.tppeak_guest_zone.input)" 'REJECT'
expect "NAT eingeschaltet" "$(lan_option masq)" '1'
expect "NAT nur für das Gast-Subnetz" "$(lan_option masq_src)" '192.168.3.0/24'
expect "LAN-Zone bleibt erreichbar" "$(lan_option input)" 'ACCEPT'
expect "kein DHCP ins Heimnetz" "$(uci -q get dhcp.lan.ignore)" '1'
expect "Firewall aktiviert" "$(service_enabled firewall)" 'an'
expect "dnsmasq aktiviert" "$(service_enabled dnsmasq)" 'an'
expect "odhcpd bleibt aus" "$(service_enabled odhcpd)" 'aus'
uci set firewall.tppeak_guest_zone.device='br-guest'
uci set firewall.@zone[0].device='br-lan'
ruleset=$(fw4 print 2>/dev/null)
uci revert firewall
expect "fw4: Sperrregel im AP-Modus" "$ruleset" 'TPPeak-Guest-no-private'
expect "fw4: Maskierung nur für Gäste" "$(echo "$ruleset" | grep masquerade)" '192.168.3.0/24'
echo "$ruleset" | grep -E 'TPPeak-Guest-no-private|masquerade' | sed 's/^[[:space:]]*/      Regel: /'
expect "Ausschalten im AP-Modus" "$(rpc tppeak.guest set "$(guest false '' '')")" '"ok":true'
expect "NAT wieder entfernt" "$(lan_option masq_src)" 'fehlt'
expect "NAT-Schalter wieder entfernt" "$(lan_option masq)" 'fehlt'
expect "Firewall wieder aus" "$(service_enabled firewall)" 'aus'
expect "dnsmasq wieder aus" "$(service_enabled dnsmasq)" 'aus'
rpc tppeak.guest set "$(guest true Gast '')" >/dev/null
expect "Wechsel auf Router schaltet Gäste ab" "$(rpc tppeak set_mode '{"mode":"router"}'; uci -q get wireless.guest_radio0.disabled)" '1'
expect "und entfernt das NAT zum LAN" "$(lan_option masq_src)" 'fehlt'
rpc tppeak set_mode '{"mode":"ap"}' >/dev/null

echo "== Blacklist, Whitelist, Verlauf"
M1='00:00:5e:00:53:01'; M2='00:00:5e:00:53:02'
device() { printf '{"mac":"%s","alias":"","category":"none","policy":"%s"}\n' "$1" "$2"; }
allowlist() { printf '{"enabled":%s}\n' "$1"; }
expect "auf Router für Firewall-Regeln" "$(rpc tppeak set_mode '{"mode":"router"}')" '"ok":true'
expect "Gerät sperren" "$(rpc tppeak.devices set "$(device $M2 block)")" '"ok":true'
expect "WLAN-Sperrliste (Haupt-WLAN)" "$(uci -q get wireless.default_radio0.macfilter)" 'deny'
expect "WLAN-Sperrliste (Gast-WLAN)" "$(uci -q get wireless.guest_radio1.maclist)" "$M2"
expect "Firewall-Sperre im Router-Modus" "$(uci -q get firewall.tppeak_block_00005e005302.src_mac)" "$M2"
expect "Sperre lehnt ab" "$(uci -q get firewall.tppeak_block_00005e005302.target)" 'REJECT'
# Frühere Schritte haben M1 auf die Whitelist gesetzt: zuerst leeren und das nachweisen
expect "früheren Whitelist-Eintrag entfernen" "$(rpc tppeak.devices set "$(device $M1 none)")" '"ok":true'
expect "Whitelist ist leer" "$(uci show tppeak | grep -c "policy='allow'")" '0'
expect "Whitelist-Zwang ohne Einträge abgelehnt""$(rpc tppeak.devices set_allowlist "$(allowlist true)")" 'allow_empty'
expect "Gerät auf die Whitelist" "$(rpc tppeak.devices set "$(device $M1 allow)")" '"ok":true'
expect "Whitelist-Zwang einschalten" "$(rpc tppeak.devices set_allowlist "$(allowlist true)")" '"ok":true'
expect "Haupt-WLAN nur Whitelist" "$(uci -q get wireless.default_radio0.macfilter)" 'allow'
expect "erlaubt ist das Whitelist-Gerät" "$(uci -q get wireless.default_radio0.maclist)" "$M1"
expect "Gast-WLAN weiter mit Sperrliste" "$(uci -q get wireless.guest_radio0.macfilter)" 'deny'
expect "letzten Whitelist-Eintrag entfernen abgelehnt" "$(rpc tppeak.devices set "$(device $M1 none)")" 'last_allowed'
expect "Eintrag blieb erhalten" "$(uci -q get tppeak.dev_00005e005301.policy)" 'allow'
expect "Whitelist-Zwang ausschalten" "$(rpc tppeak.devices set_allowlist "$(allowlist false)")" '"ok":true'
expect "zurück zur Sperrliste" "$(uci -q get wireless.default_radio0.macfilter)" 'deny'
expect "AP-Modus entfernt Firewall-Sperre" "$(rpc tppeak set_mode '{"mode":"ap"}'; uci -q get firewall.tppeak_block_00005e005302 || echo entfernt)" 'entfernt'
expect "AP-Modus behält WLAN-Sperre" "$(uci -q get wireless.default_radio0.maclist)" "$M2"
expect "Sperre aufheben" "$(rpc tppeak.devices set "$(device $M2 none)")" '"ok":true'
expect "kein WLAN-Filter mehr" "$(uci -q get wireless.default_radio0.macfilter || echo keiner)" 'keiner'
expect "Anwesenheit erfassen" "$(rpc tppeak.devices sample '{}')" '"ok":true'
printf '{"%s":{"first":1,"periods":[[1,2]]}}' "$M1" > /tmp/tppeak/history.json
rpc tppeak.devices history "{\"mac\":\"$M1\"}" > /tmp/history.json
expect "Verlauf abrufbar" "$(cat /tmp/history.json)" '"periods":[[1,2]]'
expect "Verlauf: ungültige MAC abgelehnt" "$(rpc tppeak.devices history '{"mac":"x"}')" 'invalid'
# Erfassung mit dem Beispiel-Lease reicht nicht für "online": ARP ist im Container nicht gesteuert
ucode -e 'import * as history from "tppeak.history"; let d = [ { mac: "00:00:5e:00:53:09", online: true } ]; history.record(d, 1000); history.record(d, 1300); history.record(d, 5000); printf("%J", history.load()["00:00:5e:00:53:09"].periods);' > /tmp/periods
expect "nahe Erfassungen werden ein Zeitraum, späte ein neuer" "$(cat /tmp/periods | tr -d ' \n')" '[[1000,1300],[5000,5000]]'

echo "== Feste IP-Adressen"
lease() { printf '{"mac":"%s","ip":"%s","name":"%s"}\n' "$1" "$2" "$3"; }
L1='00:00:5e:00:53:21'; L2='00:00:5e:00:53:22'
expect "im AP-Modus nicht verfügbar" "$(rpc tppeak.leases set "$(lease $L1 192.168.1.50 test)")" 'router_only'
expect "Liste im AP-Modus meldet den Modus" "$(rpc tppeak.leases list '{}')" '"mode":"ap"'
rpc tppeak set_mode '{"mode":"router"}' >/dev/null
expect "Liste startet leer" "$(rpc tppeak.leases list '{}')" '"leases":[]'
expect "Zuweisung anlegen" "$(rpc tppeak.leases set "$(lease $L1 192.168.1.50 drucker)")" '"ok":true'
expect "als DHCP-Host gespeichert" "$(uci -q get dhcp.tppeak_lease_00005e005321.ip)" '192.168.1.50'
expect "Name gespeichert" "$(uci -q get dhcp.tppeak_lease_00005e005321.name)" 'drucker'
expect "Liste zeigt die Zuweisung" "$(rpc tppeak.leases list '{}')" '"ip":"192.168.1.50"'
expect "Adresse doppelt abgelehnt" "$(rpc tppeak.leases set "$(lease $L2 192.168.1.50 zweiter)")" 'ip_taken'
expect "Adresse außerhalb abgelehnt" "$(rpc tppeak.leases set "$(lease $L2 192.168.7.5 x)")" 'ip_outside'
expect "Adresse des Geräts abgelehnt" "$(rpc tppeak.leases set "$(lease $L2 192.168.1.1 x)")" 'ip_reserved'
expect "Netzadresse abgelehnt" "$(rpc tppeak.leases set "$(lease $L2 192.168.1.0 x)")" 'ip_reserved'
expect "Rundrufadresse abgelehnt" "$(rpc tppeak.leases set "$(lease $L2 192.168.1.255 x)")" 'ip_reserved'
expect "ungültige Adresse abgelehnt" "$(rpc tppeak.leases set "$(lease $L2 192.168.01.5 x)")" 'invalid'
expect "ungültige MAC abgelehnt" "$(rpc tppeak.leases set "$(lease zz 192.168.1.60 x)")" 'invalid'
expect "ungültiger Name abgelehnt" "$(rpc tppeak.leases set "$(lease $L2 192.168.1.60 'a b')")" 'invalid'
expect "bis hier nur eine Zuweisung" "$(uci show dhcp | grep -c '=host')" '1'
expect "Zuweisung ändern" "$(rpc tppeak.leases set "$(lease $L1 192.168.1.51 drucker)")" '"ok":true'
expect "Änderung gespeichert (kein zweiter Eintrag)" "$(uci -q get dhcp.tppeak_lease_00005e005321.ip; uci show dhcp | grep -c '=host')" '1'
expect "zweite Zuweisung ohne Name" "$(rpc tppeak.leases set "$(lease $L2 192.168.1.60 '')")" '"ok":true'
expect "Zuweisung löschen" "$(rpc tppeak.leases delete "{\"mac\":\"$L1\"}")" '"ok":true'
expect "gelöscht" "$(uci -q get dhcp.tppeak_lease_00005e005321 || echo weg)" 'weg'
expect "andere bleibt" "$(uci -q get dhcp.tppeak_lease_00005e005322.ip)" '192.168.1.60'
rpc tppeak.leases delete "{\"mac\":\"$L2\"}" >/dev/null
expect "Liste wieder leer" "$(rpc tppeak.leases list '{}')" '"leases":[]'
rpc tppeak set_mode '{"mode":"ap"}' >/dev/null
cat > /tmp/ip-test.uc <<'EOF'
import * as v from 'tppeak.validate';
printf("%J", [ v.ipv4('192.168.1.10'), v.ipv4('0.0.0.0'), v.ipv4('255.255.255.255'), v.ipv4('256.1.1.1'), v.ipv4('01.2.3.4'), v.ipv4('1.2.3'), v.ipv4('1.2.3.4\n'), v.ipv4(5) ]);
EOF
expect "IP-Prüfung inklusive Grenzfälle" "$(ucode /tmp/ip-test.uc | tr -d ' ')" '[3232235786,0,4294967295,null,null,null,null,null]'

echo "== Mesh und Roaming"
roam() { printf '{"r":%s,"k":%s,"v":%s,"domain":"%s"}\n' "$1" "$2" "$3" "$4"; }
expect "Mesh-Zustand ohne Roaming" "$(rpc tppeak.mesh get '{}')" '"r":false'
expect "ungültige Gruppenkennung abgelehnt" "$(rpc tppeak.mesh set_roaming "$(roam true false false zzzz)")" 'invalid'
expect "zu kurze Gruppenkennung abgelehnt" "$(rpc tppeak.mesh set_roaming "$(roam true false false ab1)")" 'invalid'
expect "Roaming einschalten" "$(rpc tppeak.mesh set_roaming "$(roam true true true a1b2)")" '"ok":true'
expect "802.11r gesetzt" "$(uci -q get wireless.default_radio0.ieee80211r)" '1'
expect "Gruppenkennung gesetzt" "$(uci -q get wireless.default_radio1.mobility_domain)" 'a1b2'
expect "Schlüssel lokal abgeleitet" "$(uci -q get wireless.default_radio0.ft_psk_generate_local)" '1'
expect "802.11k gesetzt" "$(uci -q get wireless.default_radio0.ieee80211k)" '1'
expect "802.11v gesetzt" "$(uci -q get wireless.default_radio0.bss_transition)" '1'
expect "Gastnetz bleibt unberührt" "$(uci -q get wireless.guest_radio0.ieee80211r || echo unberuehrt)" 'unberuehrt'
expect "Zustand wird gemeldet" "$(rpc tppeak.mesh get '{}')" '"domain":"a1b2"'
expect "nur 802.11k" "$(rpc tppeak.mesh set_roaming "$(roam false true false '')")" '"ok":true'
expect "802.11r wieder entfernt" "$(uci -q get wireless.default_radio0.ieee80211r || echo weg)" 'weg'
expect "Gruppenkennung wieder entfernt" "$(uci -q get wireless.default_radio0.mobility_domain || echo weg)" 'weg'
expect "802.11v wieder entfernt" "$(uci -q get wireless.default_radio0.bss_transition || echo weg)" 'weg'

echo "      usteer-Dateien: $(apk info -L usteer 2>/dev/null | grep -E 'bin/|init.d' | tr '\n' ' ')"
expect "usteer ist installiert" "$(rpc tppeak.mesh get '{}')" '"installed":true'
expect "usteer: ungültiger Wert abgelehnt" "$(rpc tppeak.mesh set_usteer '{"enabled":true,"min_snr":99}')" 'invalid'
expect "usteer einschalten" "$(rpc tppeak.mesh set_usteer '{"enabled":true,"min_snr":0}')" '"ok":true'
expect "usteer auf dem LAN" "$(uci -q get usteer.@usteer[0].network)" 'lan'
expect "usteer als eingeschaltet vermerkt" "$(rpc tppeak.mesh get '{}')" '"enabled":true'
expect "usteer ausschalten" "$(rpc tppeak.mesh set_usteer '{"enabled":false,"min_snr":0}')" '"ok":true'
expect "usteer als ausgeschaltet vermerkt" "$(rpc tppeak.mesh get '{}')" '"enabled":false'

rpc tppeak.mesh set_roaming "$(roam true false false c3d4)" >/dev/null
rpc tppeak.mesh export_group '{}' | jsonfilter -e '@.result[1].content' > /tmp/mesh.json
expect "Gruppendatei erstellt" "$(jsonfilter -i /tmp/mesh.json -e '@.format')" 'tppeak-mesh'
expect "Gruppendatei enthält den WLAN-Namen" "$(jsonfilter -i /tmp/mesh.json -e '@.ssid')" 'Beispielnetz'
expect "Gruppendatei enthält die Kennung" "$(jsonfilter -i /tmp/mesh.json -e '@.roaming.domain')" 'c3d4'
if grep -qF "$ADMIN2" /tmp/mesh.json || grep -q 'root:' /tmp/mesh.json; then fail "kein Admin-Passwort in der Gruppendatei" "gefunden"; else pass "kein Admin-Passwort in der Gruppendatei"; fi
mesh_import() { ucode -e 'import { readfile } from "fs"; printf("%J", { content: readfile(ARGV[0]) });' -- "$1"; }
sed 's/Beispielnetz/Mesh-Gruppe/; s/"c3d4"/"e5f6"/; s/"country": *"DE"/"country":"AT"/' /tmp/mesh.json > /tmp/mesh2.json
expect "Gruppendatei einlesen" "$(rpc tppeak.mesh import_group "$(mesh_import /tmp/mesh2.json)")" '"ok":true'
expect "WLAN-Name übernommen" "$(uci -q get wireless.default_radio1.ssid)" 'Mesh-Gruppe'
expect "Land übernommen" "$(uci -q get wireless.radio0.country)" 'AT'
expect "Gruppenkennung übernommen" "$(uci -q get wireless.default_radio0.mobility_domain)" 'e5f6'
expect "Gast-WLAN unverändert" "$(uci -q get wireless.guest_radio0.ssid)" 'Gast'
echo 'kein json' > /tmp/mesh3.json
expect "Unsinn abgelehnt" "$(rpc tppeak.mesh import_group "$(mesh_import /tmp/mesh3.json)")" 'invalid'
sed 's/tppeak-mesh/anderes/' /tmp/mesh.json > /tmp/mesh3.json
expect "falsches Format abgelehnt" "$(rpc tppeak.mesh import_group "$(mesh_import /tmp/mesh3.json)")" 'invalid'
sed 's/"c3d4"/"zzzz"/' /tmp/mesh.json > /tmp/mesh3.json
expect "ungültige Gruppenkennung abgelehnt" "$(rpc tppeak.mesh import_group "$(mesh_import /tmp/mesh3.json)")" 'invalid'
ucode -e 'import { readfile } from "fs"; let d = json(readfile("/tmp/mesh.json")); d.key = ARGV[0]; printf("%J", d);' -- "$ADMIN2" > /tmp/mesh3.json
expect "Admin-Passwort als WLAN-Schlüssel abgelehnt" "$(rpc tppeak.mesh import_group "$(mesh_import /tmp/mesh3.json)")" 'invalid'
ucode -e 'import { readfile } from "fs"; let d = json(readfile("/tmp/mesh.json")); d.ssid = "Gast"; printf("%J", d);' > /tmp/mesh3.json
expect "Name des Gastnetzes abgelehnt" "$(rpc tppeak.mesh import_group "$(mesh_import /tmp/mesh3.json)")" 'invalid'
expect "abgelehnte Dateien ändern nichts" "$(uci -q get wireless.default_radio1.ssid)" 'Mesh-Gruppe'
expect "ursprüngliche Gruppe wieder einlesen" "$(rpc tppeak.mesh import_group "$(mesh_import /tmp/mesh.json)")" '"ok":true'
expect "WLAN-Name wieder zurück" "$(uci -q get wireless.default_radio1.ssid)" 'Beispielnetz'
expect "Land wieder zurück" "$(uci -q get wireless.radio0.country)" 'DE'
keep=$SID; SID=$NONE
expect "Export ohne Anmeldung gesperrt" "$(rpc tppeak.mesh export_group '{}')" '-32002'
expect "Import ohne Anmeldung gesperrt" "$(rpc tppeak.mesh import_group '{"content":"x"}')" '-32002'
SID=$keep

echo "== Priorisierung"
qosset() { printf '{"enabled":%s,"down":%s,"up":%s}\n' "$1" "$2" "$3"; }
prio() { printf '{"mac":"%s","priority":"%s"}\n' "$1" "$2"; }
Q1='00:00:5e:00:53:41'; Q2='00:00:5e:00:53:42'
expect "AP-Modus: Einschalten nicht möglich" "$(rpc tppeak.qos set "$(qosset true 90 30)")" 'router_only'
expect "AP-Modus wird gemeldet" "$(rpc tppeak.qos get '{}')" '"mode":"ap"'
rpc tppeak set_mode '{"mode":"router"}' >/dev/null
expect "sqm-scripts installiert" "$(rpc tppeak.qos get '{}')" '"installed":true'
expect "ungültige Rate abgelehnt (0)" "$(rpc tppeak.qos set "$(qosset true 0 30)")" 'invalid'
expect "ungültige Rate abgelehnt (zu hoch)" "$(rpc tppeak.qos set "$(qosset true 20000 30)")" 'invalid'
expect "ungültige Rate abgelehnt (Text)" "$(rpc tppeak.qos set '{"enabled":true,"down":"viel","up":30}')" '"result":[2]'
expect "Flow-Offloading vorher an" "$(uci -q get firewall.@defaults[0].flow_offloading)" '1'
expect "Priorisierung einschalten" "$(rpc tppeak.qos set "$(qosset true 90 30)")" '"ok":true'
expect "sqm aktiviert" "$(uci -q get sqm.tppeak.enabled)" '1'
expect "Download in kbit" "$(uci -q get sqm.tppeak.download)" '90000'
expect "Upload in kbit" "$(uci -q get sqm.tppeak.upload)" '30000'
expect "am WAN-Port" "$(uci -q get sqm.tppeak.interface)" 'wan'
expect "cake mit Diffserv-Skript" "$(uci -q get sqm.tppeak.script)" 'layer_cake.qos'
expect "Verteilung je Gerät (Upload)" "$(uci -q get sqm.tppeak.eqdisc_opts)" 'dual-srchost'
expect "Verteilung je Gerät (Download)" "$(uci -q get sqm.tppeak.iqdisc_opts)" 'dual-dsthost'
expect "ankommende Markierungen werden ignoriert" "$(uci -q get sqm.tppeak.squash_ingress)" '1'
expect "Flow-Offloading ausgeschaltet" "$(uci -q get firewall.@defaults[0].flow_offloading)" '0'
expect "Gerät bevorzugen" "$(rpc tppeak.qos set_priority "$(prio $Q1 high)")" '"ok":true'
expect "Gerät zurückstellen" "$(rpc tppeak.qos set_priority "$(prio $Q2 low)")" '"ok":true'
expect "Markierung Hoch" "$(uci -q get firewall.tppeak_qos_00005e005341.set_dscp)" 'EF'
expect "Markierung Niedrig" "$(uci -q get firewall.tppeak_qos_00005e005342.set_dscp)" 'CS1'
expect "Markierung gilt für das Gerät" "$(uci -q get firewall.tppeak_qos_00005e005341.src_mac)" "$Q1"
expect "ungültiger Vorrang abgelehnt" "$(rpc tppeak.qos set_priority "$(prio $Q1 sehr)")" 'invalid'
expect "ungültige MAC abgelehnt" "$(rpc tppeak.qos set_priority "$(prio zz high)")" 'invalid'
expect "Vorränge werden gemeldet" "$(rpc tppeak.qos get '{}')" '"priority":"low"'
expect "drei Anwendungsprofile werden angeboten" "$(rpc tppeak.qos get '{}' | tr -d ' \n\t' | grep -o '"id":"[a-z]*","proto"' | wc -l)" '3'
expect "Anwendungen anfangs aus" "$(uci -q get tppeak.qos.app_calls || echo aus)" 'aus'
expect "unbekannte Anwendung abgelehnt" "$(rpc tppeak.qos set_app '{"app":"erfunden","priority":"high"}')" 'invalid'
expect "ungültiger Vorrang für Anwendung abgelehnt" "$(rpc tppeak.qos set_app '{"app":"calls","priority":"sehr"}')" 'invalid'
expect "Anrufe bevorzugen" "$(rpc tppeak.qos set_app '{"app":"calls","priority":"high"}')" '"ok":true'
expect "Tauschbörsen zurückstellen" "$(rpc tppeak.qos set_app '{"app":"filesharing","priority":"low"}')" '"ok":true'
expect "Markierung Anrufe" "$(uci -q get firewall.tppeak_qos_app_calls.set_dscp)" 'EF'
expect "Markierung Tauschbörsen" "$(uci -q get firewall.tppeak_qos_app_filesharing.set_dscp)" 'CS1'
expect "Anrufe nur UDP" "$(uci -q get firewall.tppeak_qos_app_calls.proto)" 'udp'
expect "Anrufe: Ports" "$(uci -q get firewall.tppeak_qos_app_calls.dest_port)" '3478-3481'
expect "Tauschbörsen: TCP und UDP" "$(uci -q get firewall.tppeak_qos_app_filesharing.proto)" 'tcp udp'
expect "Anwendungsvorrang wird gemeldet" "$(rpc tppeak.qos get '{}' | tr -d ' \n\t')" '"priority":"high"'
expect "Geräte-Regel steht nach den Profilen" "$(uci show firewall | grep -E '^firewall[.]tppeak_qos_[a-z0-9_]+=rule$' | sed 's/=rule//;s/firewall[.]//' | xargs)" 'tppeak_qos_app_calls tppeak_qos_app_filesharing tppeak_qos_00005e005341 tppeak_qos_00005e005342'
uci set firewall.@zone[0].device='br-lan'
uci set firewall.@zone[1].device='wan'
ruleset=$(fw4 print 2>/dev/null)
uci revert firewall
expect "fw4 setzt das DSCP-Feld (Hoch, EF = 0x2e)" "$ruleset" 'dscp set 0x2e'
expect "fw4 setzt das DSCP-Feld (Niedrig, CS1 = 0x8)" "$ruleset" 'dscp set 0x8'
expect "fw4 prüft die Ports der Anrufe" "$ruleset" '3478-3481'
expect "fw4 prüft die Ports der Tauschbörsen" "$ruleset" '6881-6889'
echo "$ruleset" | grep -i 'dscp set' | sed 's/^[[:space:]]*/      Regel: /'
expect "Anwendung wieder aus" "$(rpc tppeak.qos set_app '{"app":"calls","priority":"off"}')" '"ok":true'
expect "Anwendungs-Regel entfernt" "$(uci -q get firewall.tppeak_qos_app_calls || echo weg)" 'weg'
expect "Anwendungs-Einstellung entfernt" "$(uci -q get tppeak.qos.app_calls || echo weg)" 'weg'
expect "andere Anwendung bleibt" "$(uci -q get firewall.tppeak_qos_app_filesharing.set_dscp)" 'CS1'
expect "Vorrang entfernen" "$(rpc tppeak.qos set_priority "$(prio $Q1 none)")" '"ok":true'
expect "Regel entfernt" "$(uci -q get firewall.tppeak_qos_00005e005341 || echo weg)" 'weg'
expect "andere Regel bleibt" "$(uci -q get firewall.tppeak_qos_00005e005342.set_dscp)" 'CS1'
expect "Gerätedaten bleiben bei Vorrang erhalten" "$(rpc tppeak.devices set '{"mac":"00:00:5e:00:53:42","alias":"Test","category":"none","policy":"none"}'; uci -q get tppeak.dev_00005e005342.priority)" 'low'
expect "Priorisierung ausschalten" "$(rpc tppeak.qos set "$(qosset false 90 30)")" '"ok":true'
expect "sqm deaktiviert" "$(uci -q get sqm.tppeak.enabled)" '0'
expect "Markierungen entfernt" "$(uci show firewall | grep -c tppeak_qos)" '0'
expect "Flow-Offloading wiederhergestellt" "$(uci -q get firewall.@defaults[0].flow_offloading)" '1'
rpc tppeak.qos set "$(qosset true 50 10)" >/dev/null
expect "Wechsel auf AP schaltet ab" "$(rpc tppeak set_mode '{"mode":"ap"}'; uci -q get sqm.tppeak.enabled)" '0'
expect "Einstellungen bleiben gespeichert" "$(rpc tppeak.qos get '{}')" '"down":50'
expect "Markierungen im AP-Modus entfernt" "$(uci show firewall | grep -c tppeak_qos)" '0'
rpc tppeak.qos set_priority "$(prio $Q2 none)" >/dev/null
rpc tppeak.qos set "$(qosset false 50 10)" >/dev/null

echo "== WireGuard"
wgset() { printf '{"enabled":%s,"port":%s,"endpoint":"%s","mgmt":%s}\n' "$1" "$2" "$3" "$4"; }
keep=$SID; SID=$NONE
expect "WireGuard ohne Anmeldung gesperrt" "$(rpc tppeak.wireguard get '{}')" '-32002'
SID=$keep
expect "AP-Modus: Einschalten nicht möglich" "$(rpc tppeak.wireguard set "$(wgset true 51820 vpn.example.org false)")" 'router_only'
expect "AP-Modus wird gemeldet" "$(rpc tppeak.wireguard get '{}')" '"mode":"ap"'
rpc tppeak set_mode '{"mode":"router"}' >/dev/null
expect "wireguard-tools installiert" "$(rpc tppeak.wireguard get '{}')" '"installed":true'
expect "ungültiger Port abgelehnt (0)" "$(rpc tppeak.wireguard set "$(wgset true 0 vpn.example.org false)")" 'invalid'
expect "ungültiger Port abgelehnt (zu hoch)" "$(rpc tppeak.wireguard set "$(wgset true 70000 vpn.example.org false)")" 'invalid'
expect "Adresse mit Leerzeichen abgelehnt" "$(rpc tppeak.wireguard set "$(wgset true 51820 'a b.example' false)")" 'invalid'
expect "Adresse mit Sonderzeichen abgelehnt" "$(rpc tppeak.wireguard set "$(wgset true 51820 'a;reboot' false)")" 'invalid'
expect "ohne Adresse abgelehnt" "$(rpc tppeak.wireguard set "$(wgset true 51820 '' false)")" 'invalid'
expect "nichts gespeichert" "$(uci -q get tppeak.wireguard.enabled || echo leer)" 'leer'
expect "Fernzugriff einschalten" "$(rpc tppeak.wireguard set "$(wgset true 51820 vpn.example.org false)")" '"ok":true'
expect "Server-Schlüssel erzeugt" "$(uci -q get tppeak.wireguard.private_key | grep -cE '^[A-Za-z0-9+/]{43}=$')" '1'
expect "Schnittstelle als WireGuard" "$(uci -q get network.wg_tppeak.proto)" 'wireguard'
expect "Port der Schnittstelle" "$(uci -q get network.wg_tppeak.listen_port)" '51820'
expect "VPN-Adresse" "$(uci -q get network.wg_tppeak.addresses)" '10.200.200.1/24'
expect "Zone vpn" "$(uci -q get firewall.tppeak_wg_zone.name)" 'vpn'
expect "ohne Verwaltung: Zugriff aufs Gerät gesperrt" "$(uci -q get firewall.tppeak_wg_zone.input)" 'REJECT'
expect "DNS bleibt erlaubt" "$(uci -q get firewall.tppeak_wg_dns.dest_port)" '53'
expect "Port von außen offen (UDP)" "$(uci -q get firewall.tppeak_wg_port.dest_port; uci -q get firewall.tppeak_wg_port.proto)" 'udp'
expect "VPN darf ins Heimnetz" "$(uci -q get firewall.tppeak_wg_to_lan.dest)" 'lan'
expect "kein Weg ins Internet ohne Client dafür" "$(uci -q get firewall.tppeak_wg_to_wan || echo keiner)" 'keiner'
get_wg="$(rpc tppeak.wireguard get '{}')"
expect "öffentlicher Schlüssel wird gemeldet" "$(echo "$get_wg" | jsonfilter -e '@.result[1].public_key' | grep -cE '^[A-Za-z0-9+/]{43}=$')" '1'
case "$get_wg" in *"$(uci -q get tppeak.wireguard.private_key)"*) fail "privater Schlüssel nicht in der Antwort" "enthalten" ;; *) pass "privater Schlüssel nicht in der Antwort" ;; esac
expect "öffentlicher Schlüssel passt zum privaten" "$(uci -q get tppeak.wireguard.private_key | wg pubkey)" "$(echo "$get_wg" | jsonfilter -e '@.result[1].public_key')"

expect "leerer Client-Name abgelehnt" "$(rpc tppeak.wireguard add_peer '{"name":"","full":false}')" 'invalid'
rpc tppeak.wireguard add_peer '{"name":"Handy","full":false}' > /tmp/peer1.json
expect "Client erstellt" "$(jsonfilter -i /tmp/peer1.json -e '@.result[1].id')" 'peer_1'
jsonfilter -i /tmp/peer1.json -e '@.result[1].config' > /tmp/client1.conf
expect "Konfiguration: Adresse" "$(cat /tmp/client1.conf)" 'Address = 10.200.200.2/32'
expect "Konfiguration: Gegenstelle mit Port" "$(cat /tmp/client1.conf)" 'Endpoint = vpn.example.org:51820'
expect "Konfiguration: nur Heimnetz und VPN" "$(cat /tmp/client1.conf)" 'AllowedIPs = 192.168.1.0/24, 10.200.200.0/24'
expect "Konfiguration: DNS ist das Gerät" "$(cat /tmp/client1.conf)" 'DNS = 192.168.1.1'
CPRIV=$(sed -n 's/^PrivateKey = //p' /tmp/client1.conf)
expect "Client-Schlüssel gültig" "$(echo "$CPRIV" | grep -cE '^[A-Za-z0-9+/]{43}=$')" '1'
expect "Server kennt den öffentlichen Client-Schlüssel" "$(uci -q get network.tppeak_wg_peer_1.public_key)" "$(echo "$CPRIV" | wg pubkey)"
expect "Server und Client teilen den PSK" "$(uci -q get network.tppeak_wg_peer_1.preshared_key)" "$(sed -n 's/^PresharedKey = //p' /tmp/client1.conf)"
expect "Server-Schlüssel in der Konfiguration" "$(sed -n 's/^PublicKey = //p' /tmp/client1.conf)" "$(uci -q get tppeak.wireguard.private_key | wg pubkey)"
expect "Gegenstelle erlaubt nur ihre Adresse" "$(uci -q get network.tppeak_wg_peer_1.allowed_ips)" '10.200.200.2/32'
expect "privater Client-Schlüssel wird nicht gespeichert" "$(uci show tppeak network firewall | grep -cF "$CPRIV")" '0'
rpc tppeak.wireguard add_peer '{"name":"Laptop","full":true}' > /tmp/peer2.json
expect "zweiter Client bekommt die nächste Adresse" "$(jsonfilter -i /tmp/peer2.json -e '@.result[1].config')" 'Address = 10.200.200.3/32'
expect "Vollständiger Tunnel in der Konfiguration" "$(jsonfilter -i /tmp/peer2.json -e '@.result[1].config')" 'AllowedIPs = 0.0.0.0/0, ::/0'
expect "Weg ins Internet erlaubt" "$(uci -q get firewall.tppeak_wg_to_wan.dest)" 'wan'
expect "zwei Clients gemeldet" "$(rpc tppeak.wireguard get '{}' | grep -o '"name"' | wc -l)" '2'
uci set firewall.@zone[0].device='br-lan'
uci set firewall.@zone[1].device='wan'
uci set firewall.tppeak_wg_zone.device='wg_tppeak'
ruleset=$(fw4 print 2>/dev/null)
uci revert firewall
expect "fw4: Port von außen" "$ruleset" 'TPPeak-WireGuard'
expect "fw4: UDP-Port" "$ruleset" 'udp dport 51820'
echo "$ruleset" | grep -E 'TPPeak-WireGuard' | head -3 | sed 's/^[[:space:]]*/      Regel: /'
expect "unbekannten Client löschen abgelehnt" "$(rpc tppeak.wireguard remove_peer '{"id":"peer_9"}')" 'invalid'
expect "fremden Abschnitt löschen abgelehnt" "$(rpc tppeak.wireguard remove_peer '{"id":"main"}')" 'invalid'
expect "Client löschen" "$(rpc tppeak.wireguard remove_peer '{"id":"peer_2"}')" '"ok":true'
expect "Gegenstelle entfernt" "$(uci -q get network.tppeak_wg_peer_2 || echo weg)" 'weg'
expect "Weg ins Internet wieder zu" "$(uci -q get firewall.tppeak_wg_to_wan || echo keiner)" 'keiner'
expect "freie Adresse wird wiederverwendet" "$(rpc tppeak.wireguard add_peer '{"name":"Tablet","full":false}' | jsonfilter -e '@.result[1].config')" 'Address = 10.200.200.3/32'
expect "Verwaltung über VPN erlauben" "$(rpc tppeak.wireguard set "$(wgset true 51821 vpn.example.org true)")" '"ok":true'
expect "Zone akzeptiert Zugriff aufs Gerät" "$(uci -q get firewall.tppeak_wg_zone.input)" 'ACCEPT'
expect "neuer Port" "$(uci -q get network.wg_tppeak.listen_port)" '51821'
expect "dann ist die DNS-Sonderregel überflüssig" "$(uci -q get firewall.tppeak_wg_dns || echo keine)" 'keine'
KEY1=$(uci -q get tppeak.wireguard.private_key)
expect "Ausschalten" "$(rpc tppeak.wireguard set "$(wgset false 51821 vpn.example.org false)")" '"ok":true'
expect "Schnittstelle entfernt" "$(uci -q get network.wg_tppeak || echo weg)" 'weg'
expect "Gegenstellen aus dem Netzwerk entfernt" "$(uci show network | grep -c tppeak_wg_)" '0'
expect "Firewall-Teile entfernt" "$(uci show firewall | grep -c tppeak_wg_)" '0'
expect "Clients bleiben gespeichert" "$(uci show tppeak | grep -c '=wgpeer')" '2'
expect "Server-Schlüssel bleibt gleich" "$(uci -q get tppeak.wireguard.private_key)" "$KEY1"
rpc tppeak.wireguard set "$(wgset true 51820 vpn.example.org false)" >/dev/null
expect "Wiedereinschalten stellt die Clients wieder her" "$(uci show network | grep -c 'wireguard_wg_tppeak')" '2'
expect "Wechsel auf AP entfernt das VPN" "$(rpc tppeak set_mode '{"mode":"ap"}'; uci show network | grep -c tppeak_wg_)" '0'
expect "Einstellungen bleiben dabei erhalten" "$(uci -q get tppeak.wireguard.enabled)" '1'
rpc tppeak.wireguard remove_peer '{"id":"peer_1"}' >/dev/null
rpc tppeak.wireguard remove_peer '{"id":"peer_2"}' >/dev/null
rpc tppeak set_mode '{"mode":"router"}' >/dev/null
rpc tppeak.wireguard set "$(wgset false 51820 vpn.example.org false)" >/dev/null
rpc tppeak set_mode '{"mode":"ap"}' >/dev/null

echo "== Kindersicherung"
prof() { printf '{"id":"%s","name":"%s","enabled":%s,"macs":[%s],"categories":[%s],"domains":[%s],"pause":[%s]}\n' "$1" "$2" "$3" "$4" "$5" "$6" "$7"; }
K1='00:00:5e:00:53:61'; K2='00:00:5e:00:53:62'
keep=$SID; SID=$NONE
expect "Zeitpläne ohne Anmeldung gesperrt" "$(rpc tppeak.schedules get '{}')" '-32002'
expect "Kindersicherung ohne Anmeldung gesperrt" "$(rpc tppeak.parental get '{}')" '-32002'
SID=$keep
expect "AP-Modus: Profil nicht möglich" "$(rpc tppeak.parental set_profile "$(prof '' Kind true "\"$K1\"" '' '' '')")" 'router_only'
expect "AP-Modus wird gemeldet" "$(rpc tppeak.parental get '{}')" '"mode":"ap"'
rpc tppeak set_mode '{"mode":"router"}' >/dev/null
expect "Webseiten-Sperren verfügbar (dnsmasq-full)" "$(rpc tppeak.parental get '{}')" '"sites_supported":true'
expect "keine Profile am Anfang" "$(rpc tppeak.parental get '{}')" '"profiles":[]'
expect "leerer Name abgelehnt" "$(rpc tppeak.parental set_profile "$(prof '' '' true "\"$K1\"" '' '' '')")" 'invalid'
expect "ungültige MAC abgelehnt" "$(rpc tppeak.parental set_profile "$(prof '' Kind true '"zz"' '' '' '')")" 'invalid'
expect "unbekannte Kategorie abgelehnt" "$(rpc tppeak.parental set_profile "$(prof '' Kind true "\"$K1\"" '"erfunden"' '' '')")" 'invalid'
expect "ungültige Domain abgelehnt" "$(rpc tppeak.parental set_profile "$(prof '' Kind true "\"$K1\"" '' '"kein domain"' '')")" 'invalid'
expect "ungültiges Zeitfenster abgelehnt" "$(rpc tppeak.parental set_profile "$(prof '' Kind true "\"$K1\"" '' '' '"9 21:00-07:00"')")" 'invalid'
expect "unbekanntes Profil abgelehnt" "$(rpc tppeak.parental set_profile "$(prof profile_9 Kind true "\"$K1\"" '' '' '')")" 'invalid'
expect "bis hier nichts gespeichert" "$(uci show tppeak | grep -c '=profile')" '0'
expect "Profil anlegen" "$(rpc tppeak.parental set_profile "$(prof '' Kind true "\"$K1\"" '"social"' '"spielseite.example"' '"12345 21:00-07:00"')")" '"id":"profile_1"'
expect "Gerät gespeichert" "$(uci -q get tppeak.profile_1.mac)" "$K1"
expect "Kategorie gespeichert" "$(uci -q get tppeak.profile_1.category)" 'social'
expect "Zeitfenster gespeichert" "$(uci -q get tppeak.profile_1.pause)" '21:00-07:00'
expect "Menge für IPv4" "$(uci -q get firewall.tppeak_kids_p1_4_set.family)" 'ipv4'
expect "Menge für IPv6" "$(uci -q get firewall.tppeak_kids_p1_6_set.family)" 'ipv6'
expect "Menge vergleicht die Zieladresse" "$(uci -q get firewall.tppeak_kids_p1_4_set.match)" 'dest_ip'
expect "Einträge verfallen" "$(uci -q get firewall.tppeak_kids_p1_4_set.timeout)" '21600'
expect "Sperrregel nur für das Gerät" "$(uci -q get firewall.tppeak_kids_p1_4_rule.src_mac)" "$K1"
expect "Sperrregel nutzt die Menge" "$(uci -q get firewall.tppeak_kids_p1_4_rule.ipset)" 'tppeak_kids_p1_4 dest'
expect "Sperrregel lehnt ab" "$(uci -q get firewall.tppeak_kids_p1_4_rule.target)" 'REJECT'
expect "dnsmasq trägt Adressen ein (Kategorie)" "$(uci -q get dhcp.tppeak_kids_p1_4_dns.domain)" 'facebook.com'
expect "dnsmasq trägt Adressen ein (eigene Domain)" "$(uci -q get dhcp.tppeak_kids_p1_6_dns.domain)" 'spielseite.example'
expect "dnsmasq-Abschnitt nennt die Menge" "$(uci -q get dhcp.tppeak_kids_p1_6_dns.name)" 'tppeak_kids_p1_6'
expect "noch keine Pause aktiv" "$(uci -q get firewall.tppeak_kids_p1_pause || echo keine)" 'keine'
uci set firewall.@zone[0].device='br-lan'
uci set firewall.@zone[1].device='wan'
ruleset=$(fw4 print 2>/dev/null)
uci revert firewall
expect "fw4 kennt die IPv4-Menge" "$ruleset" 'set tppeak_kids_p1_4'
expect "fw4 kennt die IPv6-Menge" "$ruleset" 'set tppeak_kids_p1_6'
expect "fw4 prüft die Menge" "$ruleset" '@tppeak_kids_p1_4'
expect "fw4 prüft das Gerät" "$ruleset" "$K1"
echo "$ruleset" | grep -E 'tppeak_kids_p1_4|TPPeak-Kids' | head -6 | sed 's/^[[:space:]]*/      Regel: /'
expect "von Hand pausieren" "$(rpc tppeak.parental set_pause '{"id":"profile_1","paused":true}')" '"ok":true'
expect "Übersicht nennt die Kindersicherung als aktiv" "$(rpc tppeak.schedules get '{}' | tr -d ' ')" '"kind":"parental"'
expect "Übersicht zeigt die Pause als aktiv" "$(rpc tppeak.schedules get '{}' | tr -d ' ')" '"active":true'
expect "Pause-Regel vorhanden" "$(uci -q get firewall.tppeak_kids_p1_pause.src_mac)" "$K1"
expect "Pause sperrt Richtung Internet" "$(uci -q get firewall.tppeak_kids_p1_pause.dest)" 'wan'
uci set firewall.@zone[0].device='br-lan'
uci set firewall.@zone[1].device='wan'
expect "fw4 enthält die Pause-Regel" "$(fw4 print 2>/dev/null)" 'TPPeak-Kids-Pause'
uci revert firewall
expect "Pause beenden" "$(rpc tppeak.parental set_pause '{"id":"profile_1","paused":false}')" '"ok":true'
expect "Pause-Regel entfernt" "$(uci -q get firewall.tppeak_kids_p1_pause || echo keine)" 'keine'
expect "Gerät nur in einem Profil" "$(rpc tppeak.parental set_profile "$(prof '' Zweit true "\"$K1\"" '' '' '')")" 'mac_taken'
expect "zweites Profil ohne Sperren" "$(rpc tppeak.parental set_profile "$(prof '' Zweit true "\"$K2\"" '' '' '"6 10:00-12:00"')")" '"id":"profile_2"'
expect "unbekannter Erwachsenenfilter abgelehnt" "$(rpc tppeak.parental set_profile "$(prof profile_2 Zweit true "\"$K2\"" '' '' '' | sed 's/"enabled":true,/"enabled":true,"adult":"erfunden",/')")" 'invalid'
expect "Erwachsenenfilter einschalten (Cloudflare)" "$(rpc tppeak.parental set_profile "$(prof profile_2 Zweit true "\"$K2\"" '' '' '"6 10:00-12:00"' | sed 's/"enabled":true,/"enabled":true,"adult":"cloudflare",/')")" '"ok":true'
expect "Filter gespeichert" "$(uci -q get tppeak.profile_2.adult)" 'cloudflare'
expect "IPv4-DNS wird umgeleitet" "$(uci -q get firewall.tppeak_kids_p2_dnsv4.dest_ip)" '1.1.1.3'
expect "IPv6-DNS wird umgeleitet" "$(uci -q get firewall.tppeak_kids_p2_dnsv6.dest_ip)" '2606:4700:4700::1113'
expect "nur Anfragen an Port 53" "$(uci -q get firewall.tppeak_kids_p2_dnsv4.src_dport)" '53'
expect "Umleitung nur für das Gerät" "$(uci -q get firewall.tppeak_kids_p2_dnsv4.src_mac)" "$K2"
expect "Umleitung per DNAT" "$(uci -q get firewall.tppeak_kids_p2_dnsv4.target)" 'DNAT'
expect "verschlüsseltes DNS gesperrt" "$(uci -q get firewall.tppeak_kids_p2_dot.dest_port)" '853'
expect "ohne Webseiten-Sperren keine Menge" "$(uci -q get firewall.tppeak_kids_p2_4_set || echo keine)" 'keine'
uci set firewall.@zone[0].device='br-lan'
uci set firewall.@zone[1].device='wan'
ruleset=$(fw4 print 2>/dev/null)
uci revert firewall
expect "fw4: Umleitung auf den Familien-DNS (IPv4)" "$ruleset" '1.1.1.3'
expect "fw4: Umleitung auf den Familien-DNS (IPv6)" "$ruleset" '2606:4700:4700::1113'
expect "fw4: Sperre für DNS-over-TLS" "$ruleset" 'TPPeak-Kids-DoT'
echo "$ruleset" | grep -E '1\.1\.1\.3|1113|TPPeak-Kids-DoT' | head -5 | sed 's/^[[:space:]]*/      Regel: /'
expect "Anbieter wechseln (CleanBrowsing)" "$(rpc tppeak.parental set_profile "$(prof profile_2 Zweit true "\"$K2\"" '' '' '"6 10:00-12:00"' | sed 's/"enabled":true,/"enabled":true,"adult":"cleanbrowsing",/')")" '"ok":true'
expect "neue IPv4-Adresse" "$(uci -q get firewall.tppeak_kids_p2_dnsv4.dest_ip)" '185.228.168.10'
expect "neue IPv6-Adresse" "$(uci -q get firewall.tppeak_kids_p2_dnsv6.dest_ip)" '2a0d:2a00:1::1'
expect "Filter ausschalten" "$(rpc tppeak.parental set_profile "$(prof profile_2 Zweit true "\"$K2\"" '' '' '"6 10:00-12:00"')")" '"ok":true'
expect "Umleitung entfernt" "$(uci show firewall | grep -c 'tppeak_kids_p2_dns')" '0'
expect "Filter-Einstellung entfernt" "$(uci -q get tppeak.profile_2.adult || echo keiner)" 'keiner'
expect "ohne Sperren keine Menge" "$(uci -q get firewall.tppeak_kids_p2_4_set || echo keine)" 'keine'
expect "ohne bestätigte Uhrzeit schaltet nichts" "$(rm -f /tmp/tppeak/time-ok; rpc tppeak.parental tick '{}')" '"changed":false'

cat > /tmp/parental-test.uc <<'EOF'
import { cursor } from 'uci';
import * as p from 'tppeak.parental';
let uci = cursor(), out = [];
function state(id) { return uci.get('tppeak', id, 'paused') ?? '0'; }
// Änderungen bleiben unbestätigt im Cursor
p.step(uci, 1, 20 * 60 + 59); push(out, state('profile_1'));   // vor dem Fenster
p.step(uci, 1, 21 * 60);      push(out, state('profile_1'));   // Fenster beginnt (Montag 21:00)
p.step(uci, 2, 6 * 60 + 59);  push(out, state('profile_1'));   // noch im Fenster (über Mitternacht)
p.step(uci, 2, 7 * 60);       push(out, state('profile_1'));   // Fenster endet
p.step(uci, 6, 23 * 60);      push(out, state('profile_1'));   // Samstag: Fenster gilt nur Mo-Fr
p.step(uci, 6, 10 * 60 + 30); push(out, state('profile_2'));   // zweites Profil: Samstag 10:30
printf("%J", out);
EOF
expect "Pausen folgen dem Zeitplan (auch über Mitternacht, nur an den Tagen)" "$(ucode /tmp/parental-test.uc | tr -d ' \n')" '["0","1","1","0","0","1"]'

expect "Profil ausschalten" "$(rpc tppeak.parental set_profile "$(prof profile_1 Kind false "\"$K1\"" '"social"' '"spielseite.example"' '"12345 21:00-07:00"')")" '"ok":true'
expect "ausgeschaltet: keine Sperren" "$(uci show firewall | grep -c 'tppeak_kids_p1')" '0'
expect "ausgeschaltet: keine dnsmasq-Einträge" "$(uci show dhcp | grep -c 'tppeak_kids_p1')" '0'
expect "Profil bleibt gespeichert" "$(uci -q get tppeak.profile_1.name)" 'Kind'
rpc tppeak.parental set_profile "$(prof profile_1 Kind true "\"$K1\"" '"social"' '' '')" >/dev/null
expect "Wechsel auf AP entfernt alle Sperren" "$(rpc tppeak set_mode '{"mode":"ap"}'; uci show firewall | grep -c tppeak_kids)" '0'
expect "Profile bleiben dabei erhalten" "$(uci show tppeak | grep -c '=profile')" '2'
rpc tppeak set_mode '{"mode":"router"}' >/dev/null
expect "Profil löschen" "$(rpc tppeak.parental delete_profile '{"id":"profile_1"}')" '"ok":true'
expect "Profil gelöscht" "$(uci -q get tppeak.profile_1 || echo weg)" 'weg'
rpc tppeak.parental delete_profile '{"id":"profile_2"}' >/dev/null
expect "alles aufgeräumt" "$(uci show tppeak | grep -c '=profile')" '0'
rpc tppeak set_mode '{"mode":"ap"}' >/dev/null

echo "== Sicherheit"
secset() { printf '{"enabled":%s,"threshold":%s}\n' "$1" "$2"; }
lease_line() { printf '4102444800 %s %s %s *\n' "$1" "$2" "$3" >> /tmp/dhcp.leases; }
N1='00:00:5e:00:53:51'; N2='00:00:5e:00:53:52'; N3='00:00:5e:00:53:53'; N4='00:00:5e:00:53:54'
keep=$SID; SID=$NONE
expect "Sicherheit ohne Anmeldung gesperrt" "$(rpc tppeak.security get '{}')" '-32002'
SID=$keep
expect "anfangs ausgeschaltet, nichts gemeldet" "$(rpc tppeak.security get '{}')" '"enabled":false'
expect "ungültige Schwelle abgelehnt (0)" "$(rpc tppeak.security set "$(secset true 0)")" 'invalid'
expect "ungültige Schwelle abgelehnt (zu hoch)" "$(rpc tppeak.security set "$(secset true 500)")" 'invalid'
expect "Hinweise einschalten" "$(rpc tppeak.security set "$(secset true 3)")" '"ok":true'
expect "vorhandene Geräte gelten als bekannt" "$(rpc tppeak.security get '{}' | jsonfilter -e '@.result[1].unknown[*]' | wc -l)" '0'
expect "kein Alarm ohne Anlass" "$(rpc tppeak.security get '{}')" '"alert":false'
lease_line $N1 192.168.1.77 neues-geraet
expect "neues Gerät wird gemeldet" "$(rpc tppeak.security get '{}')" "$N1"
expect "Alarm bei neuem Gerät" "$(rpc tppeak.security get '{}')" '"alert":true'
lease_line $N2 192.168.3.150 gast-neu
expect "Gastgeräte zählen nicht als unbekannt" "$(rpc tppeak.security get '{}')" '"alert":true'
case "$(rpc tppeak.security get '{}')" in *"$N2"*) fail "Gastgerät nicht in der Liste" "enthalten" ;; *) pass "Gastgerät nicht in der Liste" ;; esac
expect "ungültige MAC abgelehnt" "$(rpc tppeak.security acknowledge '{"mac":"x"}')" 'invalid'
expect "Gerät bestätigen" "$(rpc tppeak.security acknowledge "{\"mac\":\"$N1\"}")" '"ok":true'
expect "als bekannt gespeichert" "$(uci -q get tppeak.security.known | grep -c "$N1")" '1'
expect "kein Alarm mehr" "$(rpc tppeak.security get '{}')" '"alert":false'
expect "doppeltes Bestätigen ändert nichts" "$(rpc tppeak.security acknowledge "{\"mac\":\"$N1\"}" >/dev/null; uci show tppeak.security.known | grep -o "$N1" | wc -l)" '1'
lease_line $N3 192.168.1.78 neu-drei
lease_line $N4 192.168.1.79 neu-vier
expect "zwei neue Geräte" "$(rpc tppeak.security get '{}' | grep -o 'neu-[dv]' | sort -u | wc -l)" '2'
expect "Bearbeiten in der Geräteliste macht ein Gerät bekannt" "$(rpc tppeak.devices set "{\"mac\":\"$N3\",\"alias\":\"Drei\",\"category\":\"none\",\"policy\":\"none\"}"; rpc tppeak.security get '{}' | grep -c 'neu-drei')" '0'
expect "Alle bestätigen" "$(rpc tppeak.security acknowledge_all '{}')" '"ok":true'
expect "danach nichts unbekannt" "$(rpc tppeak.security get '{}')" '"alert":false'
expect "ohne Fehl-Anmeldungen: keine Einträge" "$(rpc tppeak.security get '{}')" '"recent":[]'

cat > /sbin/logread <<'EOF'
#!/bin/sh
printf '%s\n' \
 "Tue Dec  1 10:12:41 2026 auth.warn dropbear[1234]: Bad password attempt for 'root' from 192.0.2.44:51234" \
 "Tue Dec  1 10:12:43 2026 auth.warn dropbear[1235]: Bad password attempt for 'root' from 192.0.2.44:51236" \
 "Tue Dec  1 10:13:01 2026 auth.warn dropbear[1236]: Login attempt for nonexistent user from 198.51.100.7:4444" \
 "Tue Dec  1 10:14:00 2026 daemon.info something[1]: nicht relevant from 1.2.3.4:5"
EOF
chmod 755 /sbin/logread
expect "Fehl-Anmeldungen gezählt" "$(rpc tppeak.security get '{}')" '"count":3'
expect "Adresse des Angreifers erfasst" "$(rpc tppeak.security get '{}')" '"ip":"198.51.100.7"'
expect "Alarm ab der Schwelle" "$(rpc tppeak.security get '{}')" '"alert":true'
expect "Schwelle höher: kein Alarm" "$(rpc tppeak.security set "$(secset true 10)" >/dev/null; rpc tppeak.security get '{}')" '"alert":false'
expect "ausschalten" "$(rpc tppeak.security set "$(secset false 10)")" '"ok":true'
expect "ausgeschaltet: kein Alarm trotz Anlass" "$(rpc tppeak.security get '{}')" '"alert":false'
rm -f /sbin/logread

echo "== Werbeblocker"
# Wartet, bis die Aktualisierung im Hintergrund fertig ist (höchstens 60 s)
ad_wait() { i=0; sleep 1; while [ -e /tmp/tppeak/adblock.running ] && [ "$i" -lt 60 ]; do sleep 1; i=$((i + 1)); done; }
adset() { printf '{"enabled":%s,"sources":[%s],"own":[%s],"allow":[%s]}\n' "$1" "$2" "$3" "$4"; }
SRC='"https://example.invalid/hosts"'
keep=$SID; SID=$NONE
expect "Werbeblocker ohne Anmeldung gesperrt" "$(rpc tppeak.adblock get '{}')" '-32002'
SID=$keep
expect "anfangs aus" "$(rpc tppeak.adblock get '{}')" '"enabled":false'
expect "Adresse ohne https abgelehnt" "$(rpc tppeak.adblock set "$(adset true '"http://example.org/hosts"' '' '')")" 'invalid'
expect "IP-Adresse als Quelle abgelehnt" "$(rpc tppeak.adblock set "$(adset true '"https://192.168.1.1/hosts"' '' '')")" 'invalid'
expect "Zugangsdaten in der Adresse abgelehnt" "$(rpc tppeak.adblock set "$(adset true '"https://user:pw@example.org/hosts"' '' '')")" 'invalid'
expect "Port in der Adresse abgelehnt" "$(rpc tppeak.adblock set "$(adset true '"https://example.org:8443/hosts"' '' '')")" 'invalid'
expect "localhost abgelehnt" "$(rpc tppeak.adblock set "$(adset true '"https://localhost/hosts"' '' '')")" 'invalid'
expect "Shell-Zeichen in der Adresse abgelehnt" "$(rpc tppeak.adblock set "$(adset true '"https://example.org/a;reboot"' '' '')")" 'invalid'
expect "ungültige Domain abgelehnt" "$(rpc tppeak.adblock set "$(adset true $SRC '"ungueltig"' '')")" 'invalid'
expect "Domain mit Sonderzeichen abgelehnt" "$(rpc tppeak.adblock set "$(adset true $SRC '"a b.example"' '')")" 'invalid'
expect "ohne Quelle und ohne eigene Domains abgelehnt" "$(rpc tppeak.adblock set "$(adset true '' '' '')")" 'invalid'
expect "zu viele Quellen abgelehnt" "$(rpc tppeak.adblock set "$(adset true '"https://a.example/x","https://b.example/x","https://c.example/x","https://d.example/x"' '' '')")" 'invalid'
expect "nichts gespeichert" "$(uci -q get tppeak.adblock.enabled || echo leer)" 'leer'
expect "Einschalten (eigene Domain)" "$(rpc tppeak.adblock set "$(adset true '' '"werbung.example","tracker.example"' '"erlaubt.example"')")" '"ok":true'
ad_wait
expect "dnsmasq liest die Liste" "$(uci -q get dhcp.@dnsmasq[0].addnhosts)" '/tmp/tppeak/adblock.hosts'
expect "Liste wurde gebaut" "$(cat /tmp/tppeak/adblock.hosts)" '0.0.0.0 werbung.example'
expect "zwei Einträge gemeldet" "$(rpc tppeak.adblock get '{}')" '"count":2'
expect "kein Fehler" "$(rpc tppeak.adblock get '{}')" '"error":null'
expect "Quelle ohne Erreichbarkeit: Einschalten" "$(rpc tppeak.adblock set "$(adset true $SRC '"werbung.example"' '')")" '"ok":true'
ad_wait
expect "Ladefehler gemeldet" "$(rpc tppeak.adblock get '{}')" '"error":"download"'
expect "bisherige Liste bleibt bei Ladefehler" "$(cat /tmp/tppeak/adblock.hosts)" '0.0.0.0 werbung.example'

cat > /tmp/adblock-test.uc <<'EOF'
import * as a from 'tppeak.adblock';
let text = join('\n', [
	'# Kommentar', '', '127.0.0.1 localhost', '::1 localhost', '0.0.0.0 0.0.0.0', '0.0.0.0 broadcasthost',
	'0.0.0.0 Werbung.Example', '0.0.0.0 werbung.example', '127.0.0.1   tracker.example  # Anmerkung',
	'0.0.0.0 shop.erlaubt.example', '0.0.0.0 erlaubt.example', '0.0.0.0 ungueltig_domain', '0.0.0.0 -falsch.example',
	'1.2.3.4 fremd.example', '0.0.0.0 ok-name.example', '0.0.0.0 keinpunkt', '0.0.0.0 a..b.example'
]);
let r = a.build(text, [ 'eigen.example', 'erlaubt.example', 'tracker.example' ], [ 'erlaubt.example' ]);
printf("%J", [ r.count, split(trim(r.content), '\n') ]);
printf("\n%J", [ a.valid_url('https://example.org/hosts'), a.valid_url('http://example.org/hosts'), a.valid_url('https://1.2.3.4/x'), a.valid_url('https://exa mple.org/'), a.valid_url('https://example.org/x?y=1'), a.valid_domain('a.b'), a.valid_domain('ab'), a.valid_domain('A.B') ]);
EOF
ucode /tmp/adblock-test.uc > /tmp/adblock-out
expect "Hosts-Format: Auswahl und Zähler" "$(head -1 /tmp/adblock-out | tr -d ' \n')" '[4,["0.0.0.0werbung.example","0.0.0.0tracker.example","0.0.0.0ok-name.example","0.0.0.0eigen.example"]]'
expect "Prüfungen für Adressen und Domains" "$(tail -1 /tmp/adblock-out | tr -d ' \n')" '[true,false,false,false,true,true,false,false]'

expect "Ausschalten" "$(rpc tppeak.adblock set "$(adset false '' '"werbung.example"' '')")" '"ok":true'
expect "dnsmasq liest die Liste nicht mehr" "$(uci -q get dhcp.@dnsmasq[0].addnhosts || echo keine)" 'keine'
expect "Liste geleert" "$(wc -c < /tmp/tppeak/adblock.hosts | tr -d ' ')" '0'

echo "== Startseite"
keep=$SID; SID=$NONE
expect "Status ohne Anmeldung gesperrt" "$(rpc tppeak.status get '{}')" '-32002'
SID=$keep
rpc tppeak.status get '{}' > /tmp/status.json
status() { jsonfilter -i /tmp/status.json -e "@.result[1].$1"; }
positive() { if [ "${2%%.*}" -gt 0 ] 2>/dev/null; then pass "$1"; else fail "$1" "$(cat /tmp/status.json)"; fi; }
positive "Laufzeit gemeldet" "$(status uptime)"
positive "CPU-Zähler gemeldet" "$(status cpu.total)"
positive "Arbeitsspeicher gemeldet" "$(status memory.total)"
positive "freier Speicher gemeldet" "$(status memory.available)"
expect "drei Lastwerte" "$(status 'load[*]' | wc -l)" '3'
# Der Container hat keinen "wan"-Port: dann muss das Feld leer sein statt falscher Werte
expect "fehlender WAN-Port wird als leer gemeldet" "$(cat /tmp/status.json)" '"net":null'

echo "== Sicherung"
CONFIGS='system network wireless dhcp firewall tppeak'
fingerprint() { for c in $CONFIGS; do md5sum "/etc/config/$c"; done; }
restore_args() { # datei admin-passwort
	ucode -e 'import { readfile } from "fs"; printf("%J", { content: readfile(ARGV[0]), admin_password: ARGV[1] });' -- "$1" "$2"
}
restore() { rpc tppeak.backup restore "$(restore_args "$1" "$2")"; }

keep=$SID; SID=$NONE
expect "Sicherung ohne Anmeldung gesperrt" "$(rpc tppeak.backup create '{}')" '-32002'
expect "Einspielen ohne Anmeldung gesperrt" "$(rpc tppeak.backup restore '{"content":"x","admin_password":""}')" '-32002'
SID=$keep

rpc tppeak.backup create '{}' | jsonfilter -e '@.result[1].content' > /tmp/backup.json
echo "      Größe der Sicherung: $(wc -c < /tmp/backup.json) Bytes (Beispielkonfiguration)"
expect "Sicherung erstellt" "$(jsonfilter -i /tmp/backup.json -e '@.format')" 'tppeak-backup'
expect "alle sechs Konfigurationen enthalten" "$(for c in $CONFIGS; do jsonfilter -i /tmp/backup.json -e "@.files.$c" | grep -q config && echo -n x; done)" 'xxxxxx'
if grep -qF "$ADMIN2" /tmp/backup.json || grep -q 'root:' /tmp/backup.json; then fail "kein Admin-Passwort in der Sicherung" "gefunden"; else pass "kein Admin-Passwort in der Sicherung"; fi

before=$(fingerprint)
echo 'kein json' > /tmp/bad.json
expect "Unsinn abgelehnt" "$(restore /tmp/bad.json '')" 'invalid'
sed 's/xiaomi-r4a/anderes-geraet/' /tmp/backup.json > /tmp/bad.json
expect "fremdes Gerät abgelehnt" "$(restore /tmp/bad.json '')" 'invalid'
ucode -e 'import { readfile } from "fs"; let d = json(readfile("/tmp/backup.json")); d.files.shadow = "root::0:0"; printf("%J", d);' > /tmp/bad.json
expect "zusätzliche Datei abgelehnt" "$(restore /tmp/bad.json '')" 'invalid'
# chr(39) = einfaches Anführungszeichen: ergibt eine nicht geschlossene Zeichenkette
ucode -e 'import { readfile } from "fs"; let d = json(readfile("/tmp/backup.json")); d.files.dhcp = "config dhcp " + chr(39) + "offen"; printf("%J", d);' > /tmp/bad.json
expect "kaputte Konfiguration abgelehnt" "$(restore /tmp/bad.json '')" 'invalid'
sed "s/$GKEY/$ADMIN2/g" /tmp/backup.json > /tmp/bad.json
expect "WLAN-Schlüssel gleich Admin-Passwort abgelehnt" "$(restore /tmp/bad.json '')" 'invalid'
expect "abgelehnte Dateien ändern nichts" "$(fingerprint)" "$before"

uci set wireless.default_radio0.ssid='Veraendert'; uci commit wireless
expect "Sicherung einspielen" "$(restore /tmp/backup.json '')" '"ok":true'
expect "alle Konfigurationen wiederhergestellt" "$(fingerprint)" "$before"
expect "WLAN-Datei nur für root lesbar" "$(ls -l /etc/config/wireless)" '-rw-------'
if login "$ADMIN2"; then pass "Admin-Passwort unverändert"; else fail "Admin-Passwort unverändert" "keine Sitzung"; fi

echo "== Sicherung: Verschlüsselung"
ENCPW='Beispiel-Passwort-1'
restore_enc() { # datei dateipasswort
	rpc tppeak.backup restore "$(ucode -e 'import { readfile } from "fs"; printf("%J", { content: readfile(ARGV[0]), admin_password: "", file_password: ARGV[1] });' -- "$1" "$2")"
}
expect "zu kurzes Passwort abgelehnt" "$(rpc tppeak.backup create '{"password":"kurz"}')" 'invalid'
expect "Passwort mit Zeilenumbruch abgelehnt" "$(rpc tppeak.backup create '{"password":"zwei\nzeilen-passwort"}')" 'invalid'
rpc tppeak.backup create "{\"password\":\"$ENCPW\"}" | jsonfilter -e '@.result[1].content' > /tmp/backup.enc.json
expect "verschlüsselte Hülle erzeugt" "$(jsonfilter -i /tmp/backup.enc.json -e '@.format')" 'tppeak-backup-encrypted'
expect "Hülle nennt das Verfahren" "$(jsonfilter -i /tmp/backup.enc.json -e '@.kdf')" 'pbkdf2-sha256'
if grep -q 'Beispielnetz' /tmp/backup.enc.json || grep -qF "$GKEY" /tmp/backup.enc.json || grep -q 'tppeak-backup"' /tmp/backup.enc.json; then fail "verschlüsselte Datei enthält keinen Klartext" "gefunden"; else pass "verschlüsselte Datei enthält keinen Klartext"; fi
echo "      Größe der verschlüsselten Sicherung: $(wc -c < /tmp/backup.enc.json) Bytes"
before=$(fingerprint)
expect "falsches Passwort abgelehnt" "$(restore_enc /tmp/backup.enc.json 'falsches-passwort')" '"error":"password"'
expect "fehlendes Passwort abgelehnt" "$(restore_enc /tmp/backup.enc.json '')" '"error":"password"'
sed 's/"data": "./"data": "A/' /tmp/backup.enc.json > /tmp/bad.json
expect "beschädigte verschlüsselte Datei abgelehnt" "$(restore_enc /tmp/bad.json "$ENCPW")" '"error":"password"'
sed 's/"iter": 200000/"iter": 1/' /tmp/backup.enc.json > /tmp/bad.json
expect "geänderte Rechenschritte abgelehnt" "$(restore_enc /tmp/bad.json "$ENCPW")" '"error":"password"'
expect "abgelehnte verschlüsselte Dateien ändern nichts" "$(fingerprint)" "$before"
uci set wireless.default_radio0.ssid='Veraendert2'; uci commit wireless
expect "verschlüsselte Sicherung einspielen" "$(restore_enc /tmp/backup.enc.json "$ENCPW")" '"ok":true'
expect "WLAN-Name aus der verschlüsselten Sicherung" "$(uci -q get wireless.default_radio0.ssid)" 'Beispielnetz'
expect "Passwort-Prüfung (Länge, Zeilenumbruch)" "$(ucode -e 'import * as c from "tppeak.backupcrypt"; printf("%J", [ c.valid_password("1234567"), c.valid_password("12345678"), c.valid_password("zwei\nzeilen-passwort"), c.valid_password(null) ]);' | tr -d ' \n\t')" '[false,true,false,false]'
if login "$ADMIN2"; then pass "Admin-Passwort nach verschlüsselter Wiederherstellung unverändert"; else fail "Admin-Passwort nach verschlüsselter Wiederherstellung unverändert" "keine Sitzung"; fi

echo "== Sicherung: Netzwerkziel (SMB) und wöchentlich"
keep=$SID; SID=$NONE
expect "Ziel lesen ohne Anmeldung gesperrt" "$(rpc tppeak.backup get '{}')" '-32002'
expect "Ziel ändern ohne Anmeldung gesperrt" "$(rpc tppeak.backup set '{"weekly":false,"host":"x"}')" '-32002'
expect "Sichern ohne Anmeldung gesperrt" "$(rpc tppeak.backup run '{}')" '-32002'
SID=$keep
bset() { # wöchentlich server freigabe ordner benutzer version aufbewahren verschlüsseln smb-passwort schlüssel
	printf '{"weekly":%s,"host":"%s","share":"%s","dir":"%s","user":"%s","vers":"%s","keep":%s,"encrypt":%s,"smb_password":"%s","key":"%s"}\n' "$1" "$2" "$3" "$4" "$5" "$6" "$7" "$8" "$9" "${10}"
}
SMBPW='geheimes-smb-passwort'; KEYPW='Schluessel-Passwort-2'
expect "anfangs ohne Zugangsdaten" "$(rpc tppeak.backup get '{}' | tr -d ' \n\t')" '"has_smb_password":false'
expect "ohne Passwort der Freigabe abgelehnt" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 sicherung '' nutzer 3.0 8 false '' '')")" 'invalid'
expect "Server mit führendem Strich abgelehnt" "$(rpc tppeak.backup set "$(bset false -oevil sicherung '' nutzer 3.0 8 false "$SMBPW" '')")" 'invalid'
expect "Server mit Leerzeichen abgelehnt" "$(rpc tppeak.backup set "$(bset false 'a b' sicherung '' nutzer 3.0 8 false "$SMBPW" '')")" 'invalid'
expect "Freigabe mit Schrägstrich abgelehnt" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 'a/b' '' nutzer 3.0 8 false "$SMBPW" '')")" 'invalid'
expect "Unterordner mit .. abgelehnt" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 sicherung '../x' nutzer 3.0 8 false "$SMBPW" '')")" 'invalid'
expect "Benutzer mit Leerzeichen abgelehnt" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 sicherung '' 'a b' 3.0 8 false "$SMBPW" '')")" 'invalid'
expect "unbekannte SMB-Version abgelehnt" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 sicherung '' nutzer 9.9 8 false "$SMBPW" '')")" 'invalid'
expect "zu hohe Aufbewahrung abgelehnt" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 sicherung '' nutzer 3.0 99 false "$SMBPW" '')")" 'invalid'
expect "Verschlüsseln ohne Passwort abgelehnt" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 sicherung '' nutzer 3.0 8 true "$SMBPW" '')")" 'invalid'
expect "kurzes Passwort für verschlüsselte Sicherungen abgelehnt" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 sicherung '' nutzer 3.0 8 true "$SMBPW" 'kurz')")" 'invalid'
expect "Wöchentlich ohne Ziel abgelehnt" "$(rpc tppeak.backup set "$(bset true '' '' '' '' 3.0 8 false '' '')")" 'invalid'
expect "ungültige Eingaben ändern nichts" "$(uci -q get tppeak.backup.host || echo keiner)" 'keiner'
expect "Ziel speichern" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 sicherung ordner nutzer 3.0 3 false "$SMBPW" '')")" '"ok":true'
expect "Zugangsdatei nur für root lesbar" "$(ls -l /etc/tppeak-smb.cred)" '-rw-------'
expect "Zugangsdatei im mount.cifs-Format" "$(cat /etc/tppeak-smb.cred)" "username=nutzer"
expect "Passwort steht in der Zugangsdatei" "$(cat /etc/tppeak-smb.cred)" "password=$SMBPW"
if grep -rqF "$SMBPW" /etc/config/; then fail "Passwort der Freigabe nicht in der uci-Konfiguration" "gefunden"; else pass "Passwort der Freigabe nicht in der uci-Konfiguration"; fi
GETOUT=$(rpc tppeak.backup get '{}')
if echo "$GETOUT" | grep -qF "$SMBPW"; then fail "Passwort wird nicht ausgegeben" "gefunden"; else pass "Passwort wird nicht ausgegeben"; fi
expect "Server wird gemeldet" "$(echo "$GETOUT" | tr -d ' \n\t')" '"host":"192.0.2.10"'
expect "gespeichertes Passwort wird gemeldet" "$(echo "$GETOUT" | tr -d ' \n\t')" '"has_smb_password":true'
expect "Passwort behalten bei leerer Eingabe" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 sicherung ordner nutzer 3.0 3 false '' '')")" '"ok":true'
expect "Passwort unverändert" "$(cat /etc/tppeak-smb.cred)" "password=$SMBPW"
expect "Benutzer ändern, Passwort behalten" "$(rpc tppeak.backup set "$(bset false 192.0.2.10 sicherung ordner anderer 3.0 3 false '' '')")" '"ok":true'
expect "neuer Benutzer in der Zugangsdatei" "$(cat /etc/tppeak-smb.cred)" "username=anderer"
expect "Passwort nach Benutzerwechsel erhalten" "$(cat /etc/tppeak-smb.cred)" "password=$SMBPW"
expect "Verschlüsseln mit Passwort speichern" "$(rpc tppeak.backup set "$(bset true 192.0.2.10 sicherung ordner anderer 3.0 3 true '' "$KEYPW")")" '"ok":true'
expect "Schlüsseldatei nur für root lesbar" "$(ls -l /etc/tppeak-backup.key)" '-rw-------'
expect "wöchentlich eingeschaltet" "$(uci -q get tppeak.backup.weekly)" '1'
expect "Verschlüsselung eingeschaltet" "$(uci -q get tppeak.backup.encrypt)" '1'
if grep -rqF "$KEYPW" /etc/config/; then fail "Passwort der Sicherungen nicht in der uci-Konfiguration" "gefunden"; else pass "Passwort der Sicherungen nicht in der uci-Konfiguration"; fi
rpc tppeak.backup create '{}' > /tmp/backup-with-target.txt
if grep -qF "$SMBPW" /tmp/backup-with-target.txt || grep -qF "$KEYPW" /tmp/backup-with-target.txt; then fail "Sicherung enthält keine Zugangsdaten des Ziels" "gefunden"; else pass "Sicherung enthält keine Zugangsdaten des Ziels"; fi
expect "Ziel steht in der Sicherung (ohne Passwörter)" "$(cat /tmp/backup-with-target.txt)" 'ordner'
cat > /tmp/backupjob-test.uc <<'EOS'
import * as j from 'tppeak.backupjob';
let ours = [ 'tppeak-backup-20260101-0000.json', 'tppeak-backup-20260201-0000.enc.json', 'tppeak-backup-20260301-0000.json' ];
printf('%J', [
	j.valid_host('nas.local'), j.valid_host('-x'), j.valid_host('a..b'), j.valid_share('Backup$'), j.valid_share('a/b'),
	j.valid_dir(''), j.valid_dir('../x'), j.valid_user('user@dom'), j.valid_user('a b'),
	j.file_name({ year: 2026, mon: 12, mday: 1, hour: 3, min: 15 }, false), j.file_name({ year: 2026, mon: 1, mday: 2, hour: 3, min: 5 }, true),
	j.is_ours('tppeak-backup-20261201-0315.json'), j.is_ours('tppeak-backup-20261201-0315.enc.json'), j.is_ours('wichtig.json'), j.is_ours('tppeak-backup-20261201-0315.json.bak'),
	j.expired([ ...ours, 'wichtig.json' ], 2), j.expired(ours, 0), j.expired(ours, 5)
]);
EOS
expect "Ziel-Prüfungen, Dateinamen und Aufräumregel stimmen" "$(ucode /tmp/backupjob-test.uc | tr -d ' \n\t')" '[true,false,false,true,false,true,false,true,false,"tppeak-backup-20261201-0315.json","tppeak-backup-20260102-0305.enc.json",true,true,false,false,["tppeak-backup-20260101-0000.json"],[],[]]'
expect "Sichern starten" "$(rpc tppeak.backup run '{}')" '"ok":true'
i=0; sleep 1; while [ -e /tmp/tppeak/backup.running ] && [ "$i" -lt 120 ]; do sleep 1; i=$((i + 1)); done
expect "ohne Verbindung zur Freigabe: Fehler wird gemeldet" "$(rpc tppeak.backup get '{}' | tr -d ' \n\t')" '"error":"mount"'
expect "danach läuft keine Sicherung mehr" "$(rpc tppeak.backup get '{}' | tr -d ' \n\t')" '"running":false'
expect "Einhängeordner aufgeräumt" "$(ls -d /tmp/tppeak/smb 2>&1)" 'No such file'
expect "Cron-Zeile für die wöchentliche Sicherung (uci-defaults)" "$(grep -c 'backup-run.uc scheduled' /src/files/etc/uci-defaults/90-tppeak)" '1'
expect "Ziel entfernen" "$(rpc tppeak.backup set "$(bset false '' '' '' '' 3.0 3 false '' '')")" '"ok":true'
expect "Zugangsdatei entfernt" "$(ls /etc/tppeak-smb.cred 2>&1)" 'No such file'
expect "Schlüsseldatei entfernt" "$(ls /etc/tppeak-backup.key 2>&1)" 'No such file'
expect "wöchentlich nach dem Entfernen aus" "$(uci -q get tppeak.backup.weekly)" '0'
expect "Sichern ohne Ziel abgelehnt" "$(rpc tppeak.backup run '{}')" 'invalid'

echo "== Wiederherstellung auf frischem Gerät"
uci set tppeak.main.configured='0'; uci set wireless.default_radio0.ssid='Frisch'; uci commit
passwd -d root >/dev/null 2>&1
if login ''; then pass "Anmeldung auf frischem Gerät"; else fail "Anmeldung auf frischem Gerät" "keine Sitzung"; fi
expect "ohne Admin-Passwort abgelehnt" "$(restore /tmp/backup.json '')" 'invalid'
expect "WLAN-Passwort als Admin-Passwort abgelehnt" "$(restore /tmp/backup.json "$WIFI")" 'invalid'
expect "Wiederherstellung im Assistenten" "$(restore /tmp/backup.json "$ADMIN1")" '"ok":true'
expect "wieder eingerichtet" "$(uci -q get tppeak.main.configured)" '1'
expect "WLAN-Name aus der Sicherung" "$(uci -q get wireless.default_radio0.ssid)" 'Beispielnetz'
if login ''; then fail "leeres Passwort nach Wiederherstellung gesperrt" "Anmeldung gelang"; else pass "leeres Passwort nach Wiederherstellung gesperrt"; fi
if login "$ADMIN1"; then pass "neues Admin-Passwort gilt"; else fail "neues Admin-Passwort gilt" "keine Sitzung"; fi

echo
if [ "$FAILED" -eq 0 ]; then echo "ERGEBNIS: alle Prüfungen bestanden"; exit 0; fi
echo "== Dienstprotokolle"; cat /tmp/*.service.log; logread 2>/dev/null | tail -n 40
echo "ERGEBNIS: $FAILED Prüfung(en) fehlgeschlagen"
exit 1
