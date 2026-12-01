// Fernzugriff per WireGuard: das Gerät ist der VPN-Server (Router-Modus). Schlüssel entstehen auf dem Gerät.
// Der private Schlüssel eines Clients wird nur einmal in der Client-Konfiguration ausgegeben, nicht gespeichert.
// Gespeichert werden der private Schlüssel des Servers sowie je Client öffentlicher Schlüssel und PSK
// (beides braucht der Server) in der TPPeak-Konfiguration; sie sind Teil einer Sicherung.
import { popen, open, mkdir, unlink } from 'fs';
import * as v from 'tppeak.validate';

export const IFACE = 'wg_tppeak';
export const SUBNET_PREFIX = '10.200.200.';
export const SERVER_IP = '10.200.200.1';
export const MAX_PEERS = 10;
const KEY = /^[A-Za-z0-9+\/]{43}=$/;
const TMP = '/tmp/tppeak';
const PREFIX = 'tppeak_wg_';

export function key_ok(text) {
	return type(text) == 'string' && !!match(text, KEY);
};

function run(command) {
	let p = popen(command, 'r');
	if (!p)
		return '';
	let text = trim(p.read('all') ?? '');
	p.close();
	return text;
}

export function genkey() { return run('wg genkey 2>/dev/null'); };
export function genpsk() { return run('wg genpsk 2>/dev/null'); };

// Öffentlicher Schlüssel zu einem privaten. Der private Schlüssel geht über eine Datei (nur root lesbar),
// nicht über die Kommandozeile.
export function pubkey(private_key) {
	if (!key_ok(private_key))
		return '';
	mkdir(TMP, 0700);
	let path = `${TMP}/wg.key`;
	let file = open(path, 'w', 0600);
	if (!file)
		return '';
	file.write(private_key + '\n');
	file.close();
	let result = run(`wg pubkey < ${path} 2>/dev/null`);
	unlink(path);
	return key_ok(result) ? result : '';
};

// Hostname, IPv4 oder IPv6-Adresse, ohne Leerzeichen und Sonderzeichen
export function endpoint_ok(text) {
	if (type(text) != 'string' || length(text) < 1 || length(text) > 253)
		return false;
	return !!match(text, /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/) || !!match(text, /^[0-9a-fA-F:]+:[0-9a-fA-F:]*$/);
};

export function peer_name_ok(text) {
	return v.alias(text) && length(text) >= 1 && length(text) <= 32;
};

export function settings(uci) {
	return {
		enabled: uci.get('tppeak', 'wireguard', 'enabled') == '1',
		port: +(uci.get('tppeak', 'wireguard', 'port') ?? 51820),
		endpoint: uci.get('tppeak', 'wireguard', 'endpoint') ?? '',
		mgmt: uci.get('tppeak', 'wireguard', 'mgmt') == '1',
		private_key: uci.get('tppeak', 'wireguard', 'private_key') ?? ''
	};
};

export function peers(uci) {
	let list = [];
	uci.foreach('tppeak', 'wgpeer', (s) => {
		push(list, { id: s['.name'], name: s.name ?? '', public_key: s.public_key ?? '', psk: s.psk ?? '', ip: s.ip ?? '', full: s.full == '1' });
	});
	return list;
};

// Kleinste freie Adresse 10.200.200.2 bis .254
export function next_ip(list) {
	let used = {};
	for (let p in list)
		used[p.ip] = true;
	for (let n = 2; n <= 254; n++)
		if (!used[SUBNET_PREFIX + n])
			return SUBNET_PREFIX + n;
	return null;
};

// LAN als CIDR (z. B. 192.168.1.0/24) oder null
export function lan_cidr(uci) {
	let address = v.ipv4(uci.get('network', 'lan', 'ipaddr')), mask = v.ipv4(uci.get('network', 'lan', 'netmask'));
	if (address == null || mask == null)
		return null;
	let bits = 0;
	for (let i = 31; i >= 0 && (mask & (1 << i)); i--)
		bits++;
	let net = address & mask;
	return sprintf('%d.%d.%d.%d/%d', (net >> 24) & 255, (net >> 16) & 255, (net >> 8) & 255, net & 255, bits);
};

// Überschneidet sich das LAN mit dem VPN-Netz?
export function subnet_clash(uci) {
	let ip = uci.get('network', 'lan', 'ipaddr') ?? '';
	return index(ip, SUBNET_PREFIX) == 0;
};

export function client_config(uci, peer, private_key, psk, full) {
	let s = settings(uci);
	let server_public = pubkey(s.private_key);
	let host = index(s.endpoint, ':') >= 0 ? `[${s.endpoint}]` : s.endpoint;
	let lan = lan_cidr(uci);
	return join('\n', [
		'[Interface]', `PrivateKey = ${private_key}`, `Address = ${peer.ip}/32`, `DNS = ${uci.get('network', 'lan', 'ipaddr')}`, '',
		'[Peer]', `PublicKey = ${server_public}`, `PresharedKey = ${psk}`, `Endpoint = ${host}:${s.port}`,
		`AllowedIPs = ${full ? '0.0.0.0/0, ::/0' : `${lan}, ${SUBNET_PREFIX}0/24`}`, 'PersistentKeepalive = 25', ''
	]);
};

function section(uci, config, name, type, values) {
	uci.set(config, name, type);
	for (let key, value in values)
		uci.set(config, name, key, value);
}

// Baut Netzwerk-Schnittstelle, Gegenstellen und Firewall aus den gespeicherten Einstellungen neu auf.
// Ändert nur den Cursor; speichern und neu laden macht der Aufrufer.
export function apply(uci) {
	let old_network = [], old_firewall = [];
	uci.foreach('network', null, (s) => { if (s['.name'] == IFACE || index(s['.name'], PREFIX) == 0) push(old_network, s['.name']); });
	uci.foreach('firewall', null, (s) => { if (index(s['.name'], PREFIX) == 0) push(old_firewall, s['.name']); });
	for (let name in old_network)
		uci.delete('network', name);
	for (let name in old_firewall)
		uci.delete('firewall', name);

	let s = settings(uci);
	if (!s.enabled || uci.get('tppeak', 'main', 'mode') != 'router' || !key_ok(s.private_key))
		return;

	section(uci, 'network', IFACE, 'interface',
		{ proto: 'wireguard', private_key: s.private_key, listen_port: '' + s.port, addresses: [ `${SERVER_IP}/24` ] });
	let list = peers(uci), any_full = false;
	for (let p in list) {
		section(uci, 'network', PREFIX + p.id, `wireguard_${IFACE}`,
			{ description: p.name, public_key: p.public_key, preshared_key: p.psk, allowed_ips: [ `${p.ip}/32` ], route_allowed_ips: '1' });
		any_full ||= p.full;
	}

	section(uci, 'firewall', PREFIX + 'zone', 'zone',
		{ name: 'vpn', network: [ IFACE ], input: s.mgmt ? 'ACCEPT' : 'REJECT', output: 'ACCEPT', forward: 'REJECT' });
	section(uci, 'firewall', PREFIX + 'to_lan', 'forwarding', { src: 'vpn', dest: 'lan' });
	if (any_full)
		section(uci, 'firewall', PREFIX + 'to_wan', 'forwarding', { src: 'vpn', dest: 'wan' });
	section(uci, 'firewall', PREFIX + 'port', 'rule',
		{ name: 'TPPeak-WireGuard', src: 'wan', proto: 'udp', dest_port: '' + s.port, target: 'ACCEPT' });
	// Ohne Verwaltungszugriff: nur DNS (und Ping) vom VPN zum Gerät
	if (!s.mgmt)
		section(uci, 'firewall', PREFIX + 'dns', 'rule',
			{ name: 'TPPeak-WireGuard-DNS', src: 'vpn', proto: [ 'tcp', 'udp' ], dest_port: '53', target: 'ACCEPT' });
};

// Zustand der Gegenstellen aus "wg show ... dump"; ohne Schnittstelle leer.
export function status() {
	let result = {};
	let text = run(`wg show ${IFACE} dump 2>/dev/null`);
	let lines = split(text, '\n');
	for (let i = 1; i < length(lines); i++) {
		let f = split(lines[i], '\t');
		if (length(f) >= 7)
			result[f[0]] = { handshake: +f[4], rx: +f[5], tx: +f[6] };
	}
	return result;
};
