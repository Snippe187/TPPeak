#!/bin/sh
# Läuft im OpenWrt-19.07-Container (rootfs): führt die rpcd-Plugins wirklich mit uci/jshn aus.
# Aufruf: docker run --rm -v "$PWD/tp-link-wa850re:/src:ro" openwrt/rootfs:x86-64-19.07.10 /bin/sh /src/tests/openwrt-smoke.sh
# Prüft keine Funk- und Netzfunktionen, nur Logik, uci-Ergebnis und Antworten.
set -u
fail=0
check() { # Beschreibung, Bedingung (Befehl)
	if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; fail=$((fail + 1)); fi
}
cp -R /src/files/. /
mkdir -p /usr/share/tppeak; cp /src/VERSION /usr/share/tppeak/VERSION
chmod 755 /usr/libexec/rpcd/tppeak*
mkdir -p /etc/config; : > /etc/config/wireless; : > /etc/config/network; : > /etc/config/dhcp; : > /etc/config/system
uci -q batch <<'EOT'
set wireless.radio0=wifi-device
set wireless.default_radio0=wifi-iface
set network.lan=interface
set dhcp.lan=dhcp
add system system
EOT
uci commit
# rpcd prüft das alte Passwort (Anmeldung), daher ubusd und rpcd starten
mkdir -p /var/run
ubusd >/tmp/ubusd.log 2>&1 &
sleep 1
rpcd >/tmp/rpcd.log 2>&1 &
sleep 1
echo "Diagnose: $(command -v ubusd rpcd | tr '
' ' ')"; ubus list session 2>&1 | head -3; cat /tmp/ubusd.log /tmp/rpcd.log 2>/dev/null | head -5
call() { printf '%s' "$2" | /usr/libexec/rpcd/"$1" call "$3"; }

check "info: Gerät und Version" 'call tppeak "{}" info | grep -q "\"device\": \"tl-wa850re\"" && call tppeak "{}" info | grep -q "\"configured\": false"'
check "status: Laufzeit und RAM" 'call tppeak.status "{}" get | grep -q "\"uptime\"" && call tppeak.status "{}" get | grep -q "\"available\""'
check "scan ohne WLAN-Funk: Fehler, kein Absturz" 'call tppeak.upstream "{}" scan | grep -q "no_interface"'
check "setup_apply: ungültige Betriebsart" 'call tppeak "{\"mode\":\"router\"}" setup_apply | grep -q invalid'
check "setup_apply: Repeater ohne Haupt-WLAN" 'call tppeak "{\"mode\":\"repeater\",\"hostname\":\"tppeak\",\"country\":\"DE\",\"zone\":\"Europe/Berlin\",\"ssid\":\"Heim\",\"wifi_key\":\"geheim123\",\"admin_password\":\"0123456789\"}" setup_apply | grep -q invalid'
check "set_mode vor der Einrichtung abgelehnt" 'call tppeak "{\"mode\":\"ap\"}" set_mode | grep -q invalid'

RES=$(call tppeak "{\"mode\":\"repeater\",\"hostname\":\"tppeak-r\",\"country\":\"DE\",\"zone\":\"Europe/Berlin\",\"ssid\":\"Heim\",\"wifi_key\":\"geheim123\",\"upstream_ssid\":\"Haupt WLAN\",\"upstream_key\":\"haupt-key-1\",\"admin_password\":\"0123456789\"}" setup_apply)
check "setup_apply Repeater: ok" 'echo "$RES" | grep -q "\"ok\": true"'
check "uci: Station auf gewähltes Haupt-WLAN" '[ "$(uci get wireless.tppeak_sta.ssid)" = "Haupt WLAN" ] && [ "$(uci get wireless.tppeak_sta.mode)" = sta ]'
check "uci: eigenes WLAN, Relay, Hostname, Zeitzone" '[ "$(uci get wireless.tppeak_ap.ssid)" = Heim ] && [ "$(uci get network.stabridge.proto)" = relay ] && [ "$(uci get system.@system[0].hostname)" = tppeak-r ] && [ "$(uci get system.@system[0].timezone)" = "CET-1CEST,M3.5.0,M10.5.0/3" ]'
check "info: eingerichtet, Repeater" 'call tppeak "{}" info | grep -q "\"configured\": true" && call tppeak "{}" info | grep -q "\"mode\": \"repeater\""'
check "zweites setup_apply abgelehnt" 'call tppeak "{\"mode\":\"ap\"}" setup_apply | grep -q invalid'
check "scan nach der Einrichtung ohne Anmeldung abgelehnt" 'call tppeak.upstream "{}" scan | grep -q configured'

RES=$(call tppeak "{\"mode\":\"ap\"}" set_mode)
check "set_mode AP: ok, Station weg, DHCP-Client" 'echo "$RES" | grep -q "\"ok\": true" && ! uci -q get wireless.tppeak_sta && [ "$(uci get network.lan.proto)" = dhcp ]'
RES=$(call tppeak "{\"mode\":\"repeater\"}" set_mode)
check "set_mode Repeater ohne Haupt-WLAN abgelehnt" 'echo "$RES" | grep -q invalid'
RES=$(call tppeak "{\"mode\":\"repeater\",\"upstream_ssid\":\"Anderes\",\"upstream_key\":\"anderes-key\"}" set_mode)
check "set_mode Repeater mit neuem Haupt-WLAN" 'echo "$RES" | grep -q "\"ok\": true" && [ "$(uci get wireless.tppeak_sta.ssid)" = Anderes ]'

check "Passwort mit zu kurzem neuen Wert abgelehnt" 'call tppeak "{\"old\":\"0123456789\",\"new\":\"kurz\"}" set_admin_password | grep -q invalid'
check "Passwort: falsches altes abgelehnt" 'call tppeak "{\"old\":\"falsch-falsch\",\"new\":\"neues-passwort-1\"}" set_admin_password | grep -q auth'
check "Passwort: richtiges altes angenommen" 'call tppeak "{\"old\":\"0123456789\",\"new\":\"neues-passwort-1\"}" set_admin_password | grep -q "\"ok\": true"'

echo "Fehlgeschlagen: $fail"
[ "$fail" -eq 0 ]
