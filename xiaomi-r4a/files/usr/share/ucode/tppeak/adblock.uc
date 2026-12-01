// Werbe-/Tracker-Blocker auf DNS-Ebene: Domains aus Hosts-Listen werden von dnsmasq mit 0.0.0.0
// beantwortet. Wirkt nur bei Geräten, die dieses Gerät als DNS-Server nutzen (Router-Modus: alle,
// Access-Point-Modus: nur Gäste). Geräte mit festem fremdem DNS oder DNS-over-HTTPS umgehen ihn.
// Die Liste liegt nur im RAM (/tmp) und wird nach einem Neustart neu geladen.
import { readfile, open, mkdir, rename, stat } from 'fs';

export const DIR = '/tmp/tppeak';
export const HOSTS = `${DIR}/adblock.hosts`;
export const RAW = `${DIR}/adblock.raw`;
export const STATUS = `${DIR}/adblock.status`;
export const RUNNING = `${DIR}/adblock.running`;
export const MAX_SOURCES = 3;
export const MAX_NAMES = 200;
const MAX_RAW = 8 * 1024 * 1024;
const MAX_ENTRIES = 300000;

const NAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const IGNORED = [ 'localhost', 'localhost.localdomain', 'local', 'broadcasthost', 'ip6-localhost', 'ip6-loopback', 'ip6-localnet', 'ip6-mcastprefix', 'ip6-allnodes', 'ip6-allrouters', 'ip6-allhosts' ];

export function valid_domain(text) {
	// Namen nur aus Ziffern und Punkten sind IP-Adressen, keine Domains
	return type(text) == 'string' && length(text) <= 253 && !!match(text, NAME) && !match(text, /^[0-9.]+$/);
};

// Nur https, kein Benutzername, kein Port, keine IP-Adresse, kein localhost.
export function valid_url(text) {
	if (type(text) != 'string' || length(text) > 200)
		return false;
	let m = match(text, /^https:\/\/([A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?)(\/[A-Za-z0-9._~%\/+=-]*)?(\?[A-Za-z0-9._~%&=+\/-]*)?$/);
	if (!m)
		return false;
	let host = lc(m[1]);
	return !match(host, /^[0-9.]+$/) && host != 'localhost' && !!match(host, /\./);
};

// Liste prüfen: Typ, Anzahl, Einzelwerte, keine Doppelten (Kleinbuchstaben).
export function clean_names(list) {
	if (type(list) != 'array' || length(list) > MAX_NAMES)
		return null;
	let seen = {}, result = [];
	for (let item in list) {
		let name = type(item) == 'string' ? lc(trim(item)) : null;
		if (!name || !valid_domain(name))
			return null;
		if (!seen[name]) {
			seen[name] = true;
			push(result, name);
		}
	}
	return result;
};

function allowed(name, allow) {
	// Eine erlaubte Domain gilt auch für ihre Unterdomains
	let parts = split(name, '.');
	for (let i = 0; i < length(parts) - 1; i++)
		if (allow[join('.', slice(parts, i))])
			return true;
	return false;
}

// text: Inhalt der Listen (Hosts-Format, mehrere hintereinander). Ergebnis: { count, content }.
export function build(text, own, allow_list) {
	let allow = {}, seen = {}, lines = [], count = 0;
	for (let name in allow_list)
		allow[name] = true;
	let add = (name) => {
		if (seen[name] || name in IGNORED || allowed(name, allow) || count >= MAX_ENTRIES)
			return;
		seen[name] = true;
		count++;
		push(lines, `0.0.0.0 ${name}`);
	};
	for (let line in split(text, '\n')) {
		if (index(line, '#') == 0 || !length(line))
			continue;
		let m = match(line, /^(0\.0\.0\.0|127\.0\.0\.1)[ \t]+([^ \t#]+)/);
		if (!m)
			continue;
		let name = lc(m[2]);
		if (valid_domain(name))
			add(name);
	}
	// Eigene Einträge gelten auch dann, wenn sie in der Liste fehlen (aber nicht, wenn erlaubt)
	for (let name in own)
		add(name);
	return { count, content: join('\n', lines) + (count ? '\n' : '') };
};

function write_atomic(path, content) {
	mkdir(DIR, 0700);
	let file = open(`${path}.new`, 'w', 0644);
	if (!file)
		return false;
	let ok = file.write(content) == length(content);
	return file.close() && ok && rename(`${path}.new`, path);
}

export function write_hosts(content) {
	return write_atomic(HOSTS, content);
};

export function write_status(status) {
	return write_atomic(STATUS, sprintf('%J', status));
};

export function read_status() {
	try { return json(readfile(STATUS) ?? '{}'); }
	catch (e) { return {}; }
};

export function raw_size_ok(path) {
	let info = stat(path);
	return !!info && info.size > 0 && info.size <= MAX_RAW;
};
