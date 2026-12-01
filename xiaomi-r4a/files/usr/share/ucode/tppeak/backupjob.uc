// Sicherung auf eine Netzwerkfreigabe (SMB), von Hand oder wöchentlich.
// Zugangsdaten liegen NICHT in der uci-Konfiguration (die steckt in jeder Sicherung), sondern in zwei
// Dateien nur für root: SMB_CRED (mount.cifs-Format) und KEY_FILE (Passwort für die Verschlüsselung).
import { readfile, writefile, open, mkdir, unlink, rmdir, lsdir, stat, access, rename } from 'fs';
import * as backupfile from 'tppeak.backupfile';
import * as backupcrypt from 'tppeak.backupcrypt';

export const DIR = '/tmp/tppeak';
export const MOUNT = `${DIR}/smb`;
export const STATUS = `${DIR}/backup-status.json`;
export const RUNNING = `${DIR}/backup.running`;
export const SMB_CRED = '/etc/tppeak-smb.cred';
export const KEY_FILE = '/etc/tppeak-backup.key';
export const STALE = 600;
export const VERSIONS = [ '2.1', '3.0', '3.1.1' ];
export const MAX_KEEP = 52;

export function valid_host(s) { return type(s) == 'string' && !!match(s, /^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/) && !match(s, /\.\./); };
export function valid_share(s) { return type(s) == 'string' && !!match(s, /^[A-Za-z0-9][A-Za-z0-9._$-]{0,79}$/); };
export function valid_dir(s) { return s == '' || (type(s) == 'string' && !!match(s, /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)); };
export function valid_user(s) { return type(s) == 'string' && !!match(s, /^[A-Za-z0-9][A-Za-z0-9._@-]{0,63}$/); };
export function valid_smb_password(s) {
	return type(s) == 'string' && length(s) >= 1 && length(s) <= 128 && !match(s, /[[:cntrl:]]/) && index(s, chr(0)) == -1;
};

// Dateiname: nur Ziffern und feste Zeichen, so erkennt die Aufräumregel ausschließlich eigene Dateien
export function file_name(t, encrypted) {
	return sprintf('tppeak-backup-%04d%02d%02d-%02d%02d%s', t.year, t.mon, t.mday, t.hour, t.min, encrypted ? '.enc.json' : '.json');
};

export function is_ours(name) {
	return type(name) == 'string' && !!match(name, /^tppeak-backup-[0-9]{8}-[0-9]{4}(\.enc)?\.json$/);
};

// Welche Dateien fallen weg, wenn nur die neuesten "keep" bleiben? keep = 0: nichts löschen.
export function expired(names, keep) {
	if (!keep)
		return [];
	let ours = sort(filter(names, is_ours));
	return length(ours) > keep ? slice(ours, 0, length(ours) - keep) : [];
};

export function settings(uci) {
	let get = (o, d) => uci.get('tppeak', 'backup', o) ?? d;
	return {
		weekly: get('weekly', '0') == '1', host: get('host', ''), share: get('share', ''), dir: get('dir', ''),
		user: get('user', ''), vers: get('vers', '3.0'), keep: int(get('keep', '8'), 10), encrypt: get('encrypt', '0') == '1',
		has_smb_password: !!stat(SMB_CRED), has_key: !!stat(KEY_FILE)
	};
};

export function target_ready(s) {
	return valid_host(s.host) && valid_share(s.share) && valid_dir(s.dir) && valid_user(s.user) && s.vers in VERSIONS && s.has_smb_password &&
		(!s.encrypt || s.has_key);
};

function write_private(path, content) {
	let file = open(`${path}.new`, 'w', 0600);
	if (!file)
		return false;
	let ok = file.write(content) == length(content);
	return file.close() && ok && rename(`${path}.new`, path);
}

export function write_smb(user, password) {
	return write_private(SMB_CRED, `username=${user}\npassword=${password}\n`);
};

export function write_key(password) {
	return write_private(KEY_FILE, `${password}\n`);
};

export function read_smb_password() {
	let text = readfile(SMB_CRED);
	let m = match(text ?? '', /\npassword=([^\n]*)\n/);
	return m ? m[1] : null;
};

export function clear_secrets() {
	unlink(SMB_CRED);
	unlink(KEY_FILE);
};

export function read_key() {
	let text = readfile(KEY_FILE);
	return text == null ? null : trim(text, '\n');
};

export function read_status() {
	try { return json(readfile(STATUS) ?? '{}'); }
	catch (e) { return {}; }
};

export function write_status(status) {
	mkdir(DIR, 0700);
	return writefile(STATUS, sprintf('%J', status)) > 0;
};

export function running() {
	let info = stat(RUNNING);
	return !!info && time() - info.mtime < STALE;
};

export function cifs_installed() {
	return !!access('/sbin/mount.cifs') || !!access('/usr/sbin/mount.cifs');
};

// Sicherung erstellen (optional verschlüsseln), auf die Freigabe schreiben, alte Dateien aufräumen.
// Ergebnis: { error, file }
export function run(uci) {
	let s = settings(uci);
	if (!target_ready(s))
		return { error: 'not_configured' };
	let plain = backupfile.create();
	if (!plain)
		return { error: 'create' };
	let name = file_name(gmtime(time()), s.encrypt), content = plain;
	if (s.encrypt) {
		content = backupcrypt.encrypt(plain, read_key() ?? '');
		if (!content)
			return { error: 'encrypt' };
	}

	mkdir(DIR, 0700);
	mkdir(MOUNT, 0700);
	let unc = `//${s.host}/${s.share}`;
	// Feste Argumentliste, kein Shell-Aufruf; alle Werte sind vorher geprüft
	if (system([ 'timeout', '60', 'mount', '-t', 'cifs', unc, MOUNT, '-o', `credentials=${SMB_CRED},vers=${s.vers},nosuid,nodev,noexec` ]) != 0) {
		rmdir(MOUNT);
		return { error: 'mount' };
	}
	let target = s.dir == '' ? MOUNT : `${MOUNT}/${s.dir}`;
	let result = { error: null, file: name };
	if (s.dir != '')
		mkdir(target, 0700);
	if (!stat(target)?.type || writefile(`${target}/${name}`, content) != length(content)) {
		result = { error: 'write' };
	}
	else {
		for (let old in expired(lsdir(target) ?? [], s.keep))
			unlink(`${target}/${old}`);
	}
	system([ 'umount', MOUNT ]);
	rmdir(MOUNT);
	return result;
};
