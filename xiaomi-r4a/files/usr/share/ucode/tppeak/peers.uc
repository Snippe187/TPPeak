// Andere TPPeak-Geräte im Netzwerk: Ankündigung und Erkennung per mDNS (umdns).
// Was per mDNS eintrifft, ist fremde Eingabe: Adressen werden streng geprüft, und die Angaben zum Gerät kommen
// nicht aus dem mDNS-Text, sondern aus der Antwort von "tppeak.info" des Geräts selbst (ohne Anmeldung erreichbar).
import { readfile, writefile, open, mkdir, unlink, stat, access, rename } from 'fs';

export const DIR = '/tmp/tppeak';
export const RESULTS = `${DIR}/peers.json`;
export const RUNNING = `${DIR}/peers.running`;
export const SERVICE_DIR = '/etc/umdns';
export const SERVICE_FILE = `${SERVICE_DIR}/tppeak.json`;
export const SERVICE = '_tppeak._tcp';
export const MAX_PEERS = 16;
export const STALE = 120;

export function installed() {
	return !!access('/usr/sbin/umdns');
};

// Strenge IPv4-Prüfung (keine führenden Nullen) und nur private Bereiche: 10/8, 172.16/12, 192.168/16, 169.254/16
export function valid_ip(s) {
	let m = match(s ?? '', /^(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})$/);
	if (!m)
		return false;
	let o = map(slice(m, 1), (x) => +x);
	if (length(filter(o, (x) => x > 255)))
		return false;
	return o[0] == 10 || (o[0] == 172 && o[1] >= 16 && o[1] <= 31) || (o[0] == 192 && o[1] == 168) || (o[0] == 169 && o[1] == 254);
};

export function clean_name(s) {
	return type(s) == 'string' && match(s, /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,62}$/) ? s : '?';
};

function first(v) {
	return type(v) == 'array' ? v[0] : v;
}

// Ausgabe von "ubus call umdns browse": { "_tppeak._tcp": { "<Instanz>": { iface, port, ipv4, txt, … } } }
// Felder können je nach Version Text oder Liste sein. Ergebnis: [ { name, ip } ], ohne Doppelte, höchstens MAX_PEERS.
export function parse_browse(data) {
	let list = [], seen = {};
	if (type(data) != 'object')
		return list;
	for (let service in keys(data)) {
		if (index(service, SERVICE) != 0 || type(data[service]) != 'object')
			continue;
		for (let instance in keys(data[service])) {
			let entry = data[service][instance];
			let ip = type(entry) == 'object' ? first(entry.ipv4) : null;
			if (!valid_ip(ip) || seen[ip])
				continue;
			seen[ip] = true;
			push(list, { name: clean_name(instance), ip });
			if (length(list) >= MAX_PEERS)
				return list;
		}
	}
	return list;
};

// Antwort von "tppeak.info" (JSON-RPC). Ergebnis: geprüfte Angaben oder null.
export function parse_info(text) {
	if (type(text) != 'string' || length(text) > 4096)
		return null;
	let data = null;
	try { data = json(text); }
	catch (e) { return null; }
	let info = type(data?.result) == 'array' && data.result[0] == 0 ? data.result[1] : null;
	if (type(info) != 'object' || info.product != 'TPPeak' || type(info.device) != 'string' || !match(info.device, /^[a-z0-9-]{1,32}$/) ||
	    type(info.version) != 'string' || !match(info.version, /^[0-9A-Za-z._+~-]{1,32}$/) || !(info.mode in [ 'router', 'ap' ]) ||
	    type(info.configured) != 'bool')
		return null;
	return { device: info.device, version: info.version, mode: info.mode, configured: info.configured };
};

export function announce_enabled(uci) {
	return (uci.get('tppeak', 'peers', 'announce') ?? '1') == '1';
};

function hostname(uci) {
	let name = null;
	uci.foreach('system', 'system', (s) => { name ??= s.hostname; });
	return name;
}

// Inhalt der umdns-Dienstdatei (oder null, wenn nicht angekündigt wird)
export function service_json(uci) {
	let name = hostname(uci);
	if (!announce_enabled(uci) || type(name) != 'string' || !match(name, /^[A-Za-z0-9]([A-Za-z0-9-]{0,30}[A-Za-z0-9])?$/))
		return null;
	return sprintf('%J', { tppeak: {
		instance: name, service: `${SERVICE}.local`, port: 80,
		txt: [ 'product=TPPeak', 'device=xiaomi-r4a', `version=${trim(readfile('/usr/share/tppeak/VERSION') ?? 'dev')}` ]
	} }) + '\n';
};

// Dienstdatei an den Soll-Zustand anpassen (schreibt nur bei einer Änderung). Ergebnis: true, wenn sich etwas geändert hat.
export function sync(uci) {
	let want = service_json(uci);
	let have = readfile(SERVICE_FILE);
	if (want == have)
		return false;
	if (want == null) {
		unlink(SERVICE_FILE);
		return true;
	}
	mkdir(SERVICE_DIR, 0755);
	let file = open(`${SERVICE_FILE}.new`, 'w', 0644);
	if (!file)
		return false;
	let ok = file.write(want) == length(want);
	return file.close() && ok && rename(`${SERVICE_FILE}.new`, SERVICE_FILE);
};

export function read_results() {
	try {
		let data = json(readfile(RESULTS) ?? '{}');
		return type(data) == 'object' ? data : {};
	}
	catch (e) { return {}; }
};

export function write_results(data) {
	mkdir(DIR, 0700);
	return writefile(RESULTS, sprintf('%J', data)) > 0;
};

export function running() {
	let info = stat(RUNNING);
	return !!info && time() - info.mtime < STALE;
};
