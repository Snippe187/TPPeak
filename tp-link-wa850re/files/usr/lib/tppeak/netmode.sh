# Betriebsart Access Point / Repeater für den TL-WA850RE (OpenWrt 19.07, nur Shell + uci).
# Wird von den rpcd-Plugins eingebunden. NOCH NIE AUF EINEM GERÄT AUSGEFÜHRT; Konfiguration nur gegen eine
# nachgestellte `uci`-Ausgabe getestet (tests/backend.test.mjs).
#
# AP:        lan = DHCP-Client, ein eigenes WLAN (Gerät ist ein "dummer" Access Point), Firewall/DHCP-Server aus.
# Repeater:  Station (sta) auf das gewählte Haupt-WLAN + eigenes WLAN (ap), verbunden über relayd (Pseudo-Bridge).

TP_LAN_IP=192.168.1.250
TP_ZONES='Europe/Berlin|CET-1CEST,M3.5.0,M10.5.0/3
Europe/London|GMT0BST,M3.5.0/1,M10.5.0
Europe/Athens|EET-2EEST,M3.5.0/3,M10.5.0/4
UTC|UTC0'

# Einfache Anführungszeichen so schützen, dass uci batch den Wert unverändert liest.
tp_q() { printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"; }

tp_valid_ssid() { n=$(printf '%s' "$1" | wc -c); [ "$n" -ge 1 ] && [ "$n" -le 32 ] && ! printf '%s' "$1" | grep -q '[[:cntrl:]]'; }
tp_valid_key() { printf '%s' "$1" | grep -Eq '^[ -~]{8,63}$'; }
tp_valid_admin_pw() { n=$(printf '%s' "$1" | wc -c); [ "$n" -ge 10 ] && [ "$n" -le 128 ] && ! printf '%s' "$1" | grep -q '[[:cntrl:]]'; }
tp_valid_hostname() { printf '%s' "$1" | grep -Eq '^[A-Za-z0-9]([A-Za-z0-9-]{0,30}[A-Za-z0-9])?$'; }
tp_valid_country() { printf '%s' "$1" | grep -Eq '^[A-Z]{2}$'; }
tp_tz() { printf '%s\n' "$TP_ZONES" | awk -F'|' -v z="$1" '$1==z{print $2; f=1} END{exit !f}'; }

# tp_write_mode <ap|repeater> <ap_ssid> <ap_key> <up_ssid> <up_key> <country|leer>
# Schreibt nur uci (kein Neustart). Der Aufrufer prüft vorher alle Werte.
tp_write_mode() {
	mode=$1 ap_ssid=$2 ap_key=$3 up_ssid=$4 up_key=$5 country=$6
	{
		echo "delete wireless.default_radio0"
		echo "set wireless.radio0.disabled=0"
		[ -n "$country" ] && echo "set wireless.radio0.country=$(tp_q "$country")"
		echo "set wireless.tppeak_ap=wifi-iface"
		echo "set wireless.tppeak_ap.device=radio0"
		echo "set wireless.tppeak_ap.mode=ap"
		echo "set wireless.tppeak_ap.network=lan"
		echo "set wireless.tppeak_ap.ssid=$(tp_q "$ap_ssid")"
		echo "set wireless.tppeak_ap.encryption=psk2"
		echo "set wireless.tppeak_ap.key=$(tp_q "$ap_key")"
		echo "set dhcp.lan.ignore=1"
		echo "set tppeak.main.mode=$(tp_q "$mode")"
		if [ "$mode" = repeater ]; then
			echo "set wireless.tppeak_sta=wifi-iface"
			echo "set wireless.tppeak_sta.device=radio0"
			echo "set wireless.tppeak_sta.mode=sta"
			echo "set wireless.tppeak_sta.network=wwan"
			echo "set wireless.tppeak_sta.ssid=$(tp_q "$up_ssid")"
			echo "set wireless.tppeak_sta.encryption=psk2"
			echo "set wireless.tppeak_sta.key=$(tp_q "$up_key")"
			echo "set network.wwan=interface"
			echo "set network.wwan.proto=dhcp"
			echo "set network.stabridge=interface"
			echo "set network.stabridge.proto=relay"
			echo "delete network.stabridge.network"
			echo "add_list network.stabridge.network=lan"
			echo "add_list network.stabridge.network=wwan"
			echo "set network.lan.proto=static"
			echo "set network.lan.ipaddr=$TP_LAN_IP"
			echo "set network.lan.netmask=255.255.255.0"
		else
			echo "delete wireless.tppeak_sta"
			echo "delete network.wwan"
			echo "delete network.stabridge"
			echo "set network.lan.proto=dhcp"
			echo "delete network.lan.ipaddr"
			echo "delete network.lan.netmask"
		fi
	} | uci -q batch
}

# Netzwerk neu starten, aber erst nach der Antwort an die Oberfläche.
tp_apply_later() {
	( sleep 3; /etc/init.d/firewall stop; /etc/init.d/firewall disable; /etc/init.d/network restart ) >/dev/null 2>&1 &
}
