// Gemeinsame Systemaktionen.
import { popen } from 'fs';

export function reboot_later() {
	system('(sleep 3; reboot) >/dev/null 2>&1 &');   // feste Zeichenkette, keine Nutzereingaben
};

// Passwort geht ausschließlich über stdin, nie über Kommandozeile oder Shell.
export function set_root_password(password) {
	let p = popen('passwd root >/dev/null 2>&1', 'w');
	if (!p)
		return false;
	p.write(`${password}\n${password}\n`);
	return p.close() == 0;
};
