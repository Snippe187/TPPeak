// Geschwindigkeitstest: feste Gegenstelle (Cloudflare), Ergebnisse nur im Arbeitsspeicher (/tmp).
// Die Adresse ist nicht einstellbar; so gelangt keine freie Eingabe in einen Netzwerkaufruf.
import { readfile, open, rename, mkdir, stat } from 'fs';

export const DIR = '/tmp/tppeak';
export const RESULTS = `${DIR}/speedtest.json`;
export const RUNNING = `${DIR}/speedtest.running`;
export const UPLOAD_FILE = `${DIR}/speedtest.upload`;
export const SERVER = 'speed.cloudflare.com';
export const PING_TARGET = '1.1.1.1';
export const MAX_HISTORY = 10;
export const STALE = 300;         // Sekunden, nach denen eine Markierung als verwaist gilt
export const TARGET_SECONDS = 8;  // Ziel-Dauer je Richtung
export const PROBE_DOWN = 2000000, PROBE_UP = 1000000;
export const MAX_DOWN = 100000000, MAX_UP = 20000000;

// Ergebnis von "ping -c": mittlere Laufzeit in ms (eine Nachkommastelle) oder null
export function parse_ping(text) {
	let m = match(text ?? '', /min\/avg\/max[^=]*= ([0-9]+(\.[0-9]+)?)\/([0-9]+(\.[0-9]+)?)\/([0-9]+(\.[0-9]+)?)/);
	return m ? int(+m[3] * 10 + 0.5) / 10.0 : null;   // 10.0: ganzzahlig geteilt käme 12 statt 12,3
};

// kbit/s aus Bytes und Sekunden; null bei unbrauchbarer Zeit
export function rate(bytes, seconds) {
	if (!(type(bytes) in [ 'int', 'double' ]) || !(type(seconds) in [ 'int', 'double' ]) || bytes <= 0 || seconds <= 0)
		return null;
	return int(bytes * 8 / seconds / 1000);
};

// Größe für die Hauptmessung: so, dass sie etwa "target" Sekunden dauert, nie unter der Probe, nie über "max"
export function pick_size(probe_bytes, probe_seconds, target, max) {
	if (!(probe_seconds > 0))
		return max;
	let size = int(probe_bytes / probe_seconds * target);
	return size < probe_bytes ? probe_bytes : size > max ? max : size;
};

export function history_add(list, entry) {
	let out = [ ...(list ?? []), entry ];
	return length(out) > MAX_HISTORY ? slice(out, length(out) - MAX_HISTORY) : out;
};

function write_atomic(path, content) {
	mkdir(DIR, 0700);
	let file = open(`${path}.new`, 'w', 0644);
	if (!file)
		return false;
	let ok = file.write(content) == length(content);
	return file.close() && ok && rename(`${path}.new`, path);
}

export function read_results() {
	try {
		let list = json(readfile(RESULTS) ?? '[]');
		return type(list) == 'array' ? list : [];
	}
	catch (e) { return []; }
};

export function write_results(list) {
	return write_atomic(RESULTS, sprintf('%J', list));
};

export function running() {
	let info = stat(RUNNING);
	return !!info && time() - info.mtime < STALE;
};
