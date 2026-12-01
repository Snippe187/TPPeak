// Gastnetz im Router-Modus: eigene Bridge, eigenes Subnetz, eigene Firewall-Zone.
// Gäste dürfen ins Internet, aber nicht ins LAN, nicht auf den Router (außer DNS/DHCP) und nicht
// in private Netze hinter dem WAN-Port (z. B. das Heimnetz eines vorgeschalteten Routers).
// Nur IPv4: die Schnittstelle bekommt bewusst kein IPv6-Präfix.

const SUBNET_ADDRESS = '192.168.3.1';
const PRIVATE_NETS = [ '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '169.254.0.0/16', '100.64.0.0/10' ];

function section(uci, config, name, type, values) {
	uci.set(config, name, type);
	for (let key, value in values)
		uci.set(config, name, key, value);
}

function ensure_network(uci) {
	section(uci, 'network', 'tppeak_guest_dev', 'device',
		{ name: 'br-guest', type: 'bridge', bridge_empty: '1' });
	section(uci, 'network', 'guest', 'interface',
		{ device: 'br-guest', proto: 'static', ipaddr: SUBNET_ADDRESS, netmask: '255.255.255.0' });
	section(uci, 'dhcp', 'guest', 'dhcp',
		{ interface: 'guest', start: '100', limit: '150', leasetime: '2h', dhcpv6: 'disabled', ra: 'disabled' });

	section(uci, 'firewall', 'tppeak_guest_zone', 'zone',
		{ name: 'guest', network: [ 'guest' ], input: 'REJECT', output: 'ACCEPT', forward: 'REJECT' });
	section(uci, 'firewall', 'tppeak_guest_wan', 'forwarding', { src: 'guest', dest: 'wan' });
	section(uci, 'firewall', 'tppeak_guest_private', 'rule',
		{ name: 'TPPeak-Guest-no-private', src: 'guest', dest: 'wan', proto: 'all', family: 'ipv4',
		  dest_ip: PRIVATE_NETS, target: 'REJECT' });
	section(uci, 'firewall', 'tppeak_guest_dns', 'rule',
		{ name: 'TPPeak-Guest-DNS', src: 'guest', proto: [ 'tcp', 'udp' ], dest_port: '53', target: 'ACCEPT' });
	section(uci, 'firewall', 'tppeak_guest_dhcp', 'rule',
		{ name: 'TPPeak-Guest-DHCP', src: 'guest', proto: 'udp', dest_port: '67', family: 'ipv4', target: 'ACCEPT' });
}

function radio_names(uci) {
	let names = [];
	uci.foreach('wireless', 'wifi-device', (s) => { push(names, s['.name']); });
	return names;
}

export function status(uci) {
	let result = { enabled: false, ssid: '', has_key: false };
	uci.foreach('wireless', 'wifi-iface', (s) => {
		if (index(s['.name'], 'guest_') != 0)
			return;
		result.ssid = s.ssid ?? '';
		result.has_key = length(s.key ?? '') > 0;
		if (s.disabled != '1')
			result.enabled = true;
	});
	return result;
};

export function stored_key(uci) {
	let key = '';
	uci.foreach('wireless', 'wifi-iface', (s) => { if (index(s['.name'], 'guest_') == 0) key = s.key ?? ''; });
	return key;
};

// Prüft, ob Name oder Schlüssel schon vom Hauptnetz benutzt werden.
export function clashes_with_main(uci, ssid, key) {
	let clash = false;
	uci.foreach('wireless', 'wifi-iface', (s) => {
		if (index(s['.name'], 'guest_') != 0 && (s.ssid == ssid || s.key == key))
			clash = true;
	});
	return clash;
};

export function enable(uci, ssid, key) {
	let names = radio_names(uci);
	if (!length(names))
		return false;
	ensure_network(uci);
	for (let radio in names)
		section(uci, 'wireless', `guest_${radio}`, 'wifi-iface',
			{ device: radio, mode: 'ap', network: 'guest', ssid, key, encryption: 'psk2+ccmp',
			  isolate: '1', disabled: '0' });
	return true;
};

// Schaltet nur das Gast-WLAN ab; Name und Schlüssel bleiben gespeichert.
export function disable(uci) {
	let ifaces = [];
	uci.foreach('wireless', 'wifi-iface', (s) => { if (index(s['.name'], 'guest_') == 0) push(ifaces, s['.name']); });
	for (let name in ifaces)
		uci.set('wireless', name, 'disabled', '1');
};
