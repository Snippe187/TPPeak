// Verschlüsselte Sicherung: AES-256-CBC mit Schlüssel aus dem Passwort (PBKDF2-SHA256), über "openssl enc".
// Das Passwort geht nie in eine Befehlszeile, sondern über die Standardeingabe von openssl.
// Eine Datei verpackt die Sicherung als JSON-Hülle mit Base64-Inhalt.
import { popen, readfile, open, mkdir, unlink, access } from 'fs';

export const FORMAT = 'tppeak-backup-encrypted';
export const ITER = 200000;
export const MAX_SIZE = 65000;
const DIR = '/tmp/tppeak';
const IN = `${DIR}/crypt.in`, OUT = `${DIR}/crypt.out`;

export function installed() {
	return !!access('/usr/bin/openssl');
};

// 8 bis 128 Zeichen, keine Steuerzeichen (auch kein Zeilenumbruch: das Passwort wird zeilenweise gelesen)
export function valid_password(p) {
	return type(p) == 'string' && length(p) >= 8 && length(p) <= 128 && !match(p, /[[:cntrl:]]/) && index(p, chr(0)) == -1;
};

export function is_envelope(text) {
	if (type(text) != 'string' || length(text) > MAX_SIZE)
		return false;
	try { return json(text)?.format == FORMAT; }
	catch (e) { return false; }
};

function write_private(path, content) {
	let file = open(path, 'w', 0600);
	if (!file)
		return false;
	let ok = file.write(content) == length(content);
	return file.close() && ok;
}

// Führt openssl aus. decrypt: false/true. Ergebnis: Text oder null.
function run(text, password, decrypt) {
	mkdir(DIR, 0700);
	unlink(OUT);
	if (!write_private(IN, text))
		return null;
	// feste Zeichenkette; Dateinamen und Zahlen sind Konstanten
	let p = popen(`openssl enc ${decrypt ? '-d ' : ''}-aes-256-cbc -pbkdf2 -iter ${ITER} -salt -a -A -in ${IN} -out ${OUT} -pass stdin 2>/dev/null`, 'w');
	let status = 1;
	if (p) {
		p.write(password + '\n');
		status = p.close();
	}
	let result = status == 0 ? readfile(OUT) : null;
	unlink(IN);
	unlink(OUT);
	return result;
}

export function encrypt(plain, password) {
	if (!valid_password(password) || type(plain) != 'string' || !installed())
		return null;
	let data = run(plain, password, false);
	if (!data || !match(data, /^[A-Za-z0-9+\/=]+$/))
		return null;
	let envelope = sprintf('%J', { format: FORMAT, schema: 1, cipher: 'aes-256-cbc', kdf: 'pbkdf2-sha256', iter: ITER, data });
	return length(envelope) <= MAX_SIZE ? envelope : null;
};

// Ergebnis: Klartext oder null (falsches Passwort, beschädigte oder fremde Datei)
export function decrypt(text, password) {
	if (!valid_password(password) || !installed() || type(text) != 'string' || length(text) > MAX_SIZE)
		return null;
	let env = null;
	try { env = json(text); }
	catch (e) { return null; }
	if (type(env) != 'object' || env.format != FORMAT || env.schema != 1 || env.cipher != 'aes-256-cbc' ||
	    env.kdf != 'pbkdf2-sha256' || env.iter != ITER || type(env.data) != 'string' || !match(env.data, /^[A-Za-z0-9+\/=]+$/))
		return null;
	return run(env.data, password, true);
};
