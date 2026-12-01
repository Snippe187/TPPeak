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
packages=$(grep -v '^#' /src/build/packages.txt | tr '\n' ' ')
echo "Kernel des Docker-Hosts: $(uname -r)"
# Nur für Hosts, auf denen HTTPS im Container scheitert (alter NAS-Kernel).
# apk prüft weiterhin die Signaturen (nie --allow-untrusted verwenden).
if [ "${TPPEAK_HTTP:-0}" = 1 ]; then
	for list in /etc/apk/repositories /etc/apk/repositories.d/*.list; do
		[ -f "$list" ] && sed -i 's#https://#http://#g' "$list"
	done
fi
apk update && apk add $packages || { echo "FEHL  Paketinstallation"; echo "ERGEBNIS: abgebrochen"; exit 1; }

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
cat > /etc/config/wireless <<'EOF'
config wifi-device 'radio0'
	option band '2g'
config wifi-device 'radio1'
	option band '5g'
EOF
printf "config system\n\toption hostname 'OpenWrt'\n" > /etc/config/system
printf "config dnsmasq\nconfig dhcp 'lan'\n\toption interface 'lan'\n" > /etc/config/dhcp
echo '4102444800 00:00:5e:00:53:01 192.168.1.10 beispiel-laptop *' > /tmp/dhcp.leases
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
setup_args() { printf '{"mode":"%s","hostname":"tppeak","country":"DE","ssid":"Beispielnetz","wifi_key":"%s","admin_password":"%s"}\n' "$1" "$WIFI" "$2"; }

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
expect "noch nichts gespeichert" "$(uci -q get tppeak.main.configured)" '0'
expect "Einrichtung (Access Point)" "$(rpc tppeak setup_apply "$(setup_args ap $ADMIN1)")" '"ok":true'
expect "Betriebsart gespeichert" "$(uci -q get tppeak.main.mode)" 'ap'
expect "WAN-Port in der Bridge" "$(uci -q get network.@device[0].ports)" 'wan'
expect "LAN per DHCP" "$(uci -q get network.lan.proto)" 'dhcp'
expect "WLAN-Name gesetzt (Radio 2)" "$(uci -q get wireless.default_radio1.ssid)" 'Beispielnetz'
expect "zweite Einrichtung abgelehnt" "$(rpc tppeak setup_apply "$(setup_args ap $ADMIN1)")" 'configured'

if login ''; then fail "leeres Passwort danach gesperrt" "Anmeldung gelang"; else pass "leeres Passwort danach gesperrt"; fi
if login 'ganz-falsches-passwort'; then fail "falsches Passwort gesperrt" "Anmeldung gelang"; else pass "falsches Passwort gesperrt"; fi
if login "$ADMIN1"; then pass "Anmeldung mit Admin-Passwort"; else fail "Anmeldung mit Admin-Passwort" "keine Sitzung"; fi

expect "Geräteliste" "$(rpc tppeak.devices list '{}')" 'beispiel-laptop'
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

echo
if [ "$FAILED" -eq 0 ]; then echo "ERGEBNIS: alle Prüfungen bestanden"; exit 0; fi
echo "== Dienstprotokolle"; cat /tmp/*.service.log; logread 2>/dev/null | tail -n 40
echo "ERGEBNIS: $FAILED Prüfung(en) fehlgeschlagen"
exit 1
