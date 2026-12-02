// Update-Prüfung: Das Gerät lädt eine kleine Beschreibungsdatei (update.json) aus dem GitHub-Repo und vergleicht Versionen.
// Es wird NICHTS installiert; die Oberfläche zeigt nur, dass eine neuere Version existiert, und verlinkt die Release-Seite.
import { readfile, writefile, mkdir, stat } from 'fs';

export const DIR = '/tmp/tppeak';
export const RESULT = `${DIR}/update.json`;
export const RUNNING = `${DIR}/update.running`;
export const MANIFEST_URL = 'https://raw.githubusercontent.com/Snippe187/TPPeak/main/xiaomi-r4a/update.json';
export const DEVICE = 'xiaomi-r4a';
export const MAX_SIZE = 4096;
export const STALE = 120;

export const FREQS = [ 'daily', 'weekly' ];

// Einstellungen der automatischen Prüfung (Standard: aus; falls an: täglich um 4 Uhr)
export function settings(uci) {
	let get = (o, d) => uci.get('tppeak', 'update', o) ?? d;
	let day = int(get('day', '1'), 10), hour = int(get('hour', '4'), 10);
	return {
		auto: get('auto', '0') == '1', freq: get('freq', 'daily') in FREQS ? get('freq', 'daily') : 'daily',
		day: day >= 1 && day <= 7 ? day : 1, hour: hour >= 0 && hour <= 23 ? hour : 4
	};
};

// Ist die Prüfung zu dieser Ortszeit (day 1 = Montag, minute seit Mitternacht) fällig? cron ruft stündlich auf.
export function due(s, day, minute) {
	if (!s.auto || type(day) != 'int' || type(minute) != 'int')
		return false;
	return (minute - minute % 60) / 60 == s.hour && (s.freq == 'daily' || day == s.day);
};

export function current_version() {
	return trim(readfile('/usr/share/tppeak/VERSION') ?? 'dev');
};

// "1.2.3" -> [1, 2, 3], sonst null
export function parse_version(s) {
	let m = match(s ?? '', /^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/);
	return m ? [ int(m[1], 10), int(m[2], 10), int(m[3], 10) ] : null;
};

// -1, 0 oder 1
export function compare(a, b) {
	for (let i = 0; i < 3; i++)
		if (a[i] != b[i])
			return a[i] < b[i] ? -1 : 1;
	return 0;
};

// Prüft die Beschreibungsdatei streng. Ergebnis: { state, latest, released, url, notes } oder null.
// state: available (neuere Version), current, unknown (eigene Version nicht vergleichbar, z. B. "dev")
export function check_manifest(text, current) {
	if (type(text) != 'string' || length(text) > MAX_SIZE)
		return null;
	let data = null;
	try { data = json(text); }
	catch (e) { return null; }
	if (type(data) != 'object' || data.schema != 1 || data.device != DEVICE)
		return null;
	let latest = parse_version(data.version);
	if (!latest || type(data.released) != 'string' || !match(data.released, /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/))
		return null;
	// Der Link darf nur auf das TPPeak-Repo zeigen
	if (type(data.url) != 'string' || !match(data.url, /^https:\/\/github\.com\/Snippe187\/TPPeak(\/[A-Za-z0-9._~%\/+=?&#-]{0,200})?$/))
		return null;
	let notes = data.notes ?? '';
	if (type(notes) != 'string' || length(notes) > 300 || match(notes, /[[:cntrl:]]/))
		return null;
	let mine = parse_version(current);
	return {
		state: mine ? (compare(latest, mine) > 0 ? 'available' : 'current') : 'unknown',
		latest: `${latest[0]}.${latest[1]}.${latest[2]}`, released: data.released, url: data.url, notes
	};
};

export function read_result() {
	try {
		let data = json(readfile(RESULT) ?? '{}');
		return type(data) == 'object' ? data : {};
	}
	catch (e) { return {}; }
};

export function write_result(data) {
	mkdir(DIR, 0700);
	return writefile(RESULT, sprintf('%J', data)) > 0;
};

export function running() {
	let info = stat(RUNNING);
	return !!info && time() - info.mtime < STALE;
};
