// Sicherungsformat: JSON mit einer festen Liste von uci-Konfigurationen.
// Bewusst kein tar-Archiv: beim Einspielen kann so keine beliebige Datei geschrieben werden.
// Nicht enthalten: Admin-Passwort (/etc/shadow), SSH-Schlüssel, Zertifikate.
// Achtung: uci-Konfigurationen können selbst Skripte einbinden. Nur eigene Sicherungen einspielen.

import { cursor } from 'uci';
import { readfile, open, mkdir, rename, unlink } from 'fs';
import * as v from 'tppeak.validate';

const CONFIGS = [ 'system', 'network', 'wireless', 'dhcp', 'firewall', 'tppeak' ];
// uhttpd nimmt höchstens 64 KiB je Anfrage an; darunter bleiben, damit jede Sicherung zurückgeht.
const MAX_SIZE = 48000;
const STAGE = '/tmp/tppeak-restore';

export function create() {
	let files = {};
	for (let name in CONFIGS) {
		let content = readfile(`/etc/config/${name}`);
		if (content == null)
			return null;
		files[name] = content;
	}
	let uci = cursor();
	let text = sprintf('%J', {
		format: 'tppeak-backup', schema: 1, device: 'xiaomi-r4a',
		version: trim(readfile('/usr/share/tppeak/VERSION') ?? 'dev'),
		created: time(), mode: uci.get('tppeak', 'main', 'mode') ?? 'router', files
	});
	return length(text) <= MAX_SIZE ? text : null;
};

// Enthält Schlüssel: nur für root lesbar anlegen.
function write_private(path, content) {
	let file = open(path, 'w', 0600);
	if (!file)
		return false;
	let ok = file.write(content) == length(content);
	return file.close() && ok;
}

function cleanup() {
	for (let name in CONFIGS)
		unlink(`${STAGE}/${name}`);
}

// Prüft alles, bevor irgendetwas geschrieben wird. Ergebnis: null oder { files, mode, wifi_keys }.
export function check(text) {
	if (type(text) != 'string' || !length(text) || length(text) > MAX_SIZE)
		return null;
	let data = null;
	try { data = json(text); }
	catch (e) { return null; }

	if (type(data) != 'object' || data.format != 'tppeak-backup' || data.schema != 1 ||
	    data.device != 'xiaomi-r4a' || type(data.files) != 'object' || length(data.files) != length(CONFIGS))
		return null;

	mkdir(STAGE, 0700);
	cleanup();
	for (let name in CONFIGS) {
		let content = data.files[name];
		if (type(content) != 'string' || index(content, chr(0)) != -1 || !write_private(`${STAGE}/${name}`, content)) {
			cleanup();
			return null;
		}
	}

	// uci muss jede Datei lesen können
	let staged = cursor(STAGE), result = { files: data.files, mode: null, wifi_keys: [] };
	for (let name in CONFIGS) {
		if (!length(staged.get_all(name) ?? {})) {
			cleanup();
			return null;
		}
	}
	result.mode = staged.get('tppeak', 'main', 'mode');
	let done = staged.get('tppeak', 'main', 'configured');
	staged.foreach('wireless', 'wifi-iface', (s) => {
		if (length(s.key ?? '') && !(s.key in result.wifi_keys))
			push(result.wifi_keys, s.key);
	});
	cleanup();
	return (v.mode(result.mode) && done == '1') ? result : null;
};

// Erst alle Dateien daneben schreiben, dann umbenennen.
export function write(files) {
	for (let name in CONFIGS) {
		if (!write_private(`/etc/config/.${name}.restore`, files[name])) {
			for (let other in CONFIGS)
				unlink(`/etc/config/.${other}.restore`);
			return false;
		}
	}
	for (let name in CONFIGS)
		if (!rename(`/etc/config/.${name}.restore`, `/etc/config/${name}`))
			return false;
	return true;
};
