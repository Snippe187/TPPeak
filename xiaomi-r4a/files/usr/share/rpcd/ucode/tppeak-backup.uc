#!/usr/bin/env ucode
// ubus-Objekt "tppeak.backup": Sicherung erstellen (auch verschlüsselt), einspielen, Netzwerkziel (SMB) und wöchentlich.
'use strict';

import { cursor } from 'uci';
import { connect } from 'ubus';
import * as v from 'tppeak.validate';
import * as backupfile from 'tppeak.backupfile';
import * as backupcrypt from 'tppeak.backupcrypt';
import * as job from 'tppeak.backupjob';
import * as netmode from 'tppeak.netmode';
import * as guestnet from 'tppeak.guestnet';
import * as qos from 'tppeak.qos';
import { reboot_later, set_root_password } from 'tppeak.system';

const bus = connect();
const SCRIPT = '/usr/libexec/tppeak/backup-run.uc';

function apply(checked) {
	if (!backupfile.write(checked.files))
		return { error: 'backend' };
	// sqm gehört nicht zur Sicherung: aus den Einstellungen in der TPPeak-Konfiguration neu erzeugen
	let restored = cursor();
	qos.apply(restored);
	for (let config in [ 'firewall', 'tppeak' ])
		restored.commit(config);
	if (qos.installed())
		restored.commit('sqm');

	// Enthält die Sicherung ein aktives Gastnetz, muss auch im AP-Modus die Firewall laufen,
	// sonst wären die Gäste nicht vom Heimnetz getrennt.
	netmode.set_services(checked.mode, guestnet.status(cursor()).enabled);
	reboot_later();
	return { ok: true, mode: checked.mode };
}

const methods = {
	// Enthält WLAN-Schlüssel: nur mit Anmeldung (siehe ACL).
	// password leer: Klartext; sonst verschlüsselt (mindestens 8 Zeichen)
	create: {
		args: { password: '' },
		call: function(req) {
			let password = req.args.password ?? '';
			if (type(password) != 'string' || (password != '' && !backupcrypt.valid_password(password)))
				return { error: 'invalid' };
			let content = backupfile.create();
			if (!content)
				return { error: 'backend' };
			if (password != '') {
				content = backupcrypt.encrypt(content, password);
				if (!content)
					return { error: 'backend' };
			}
			return { content, encrypted: password != '' };
		}
	},

	get: {
		call: function() {
			let uci = cursor(), s = job.settings(uci);
			return { ...s, running: job.running(), status: job.read_status(), openssl: backupcrypt.installed(), cifs: job.cifs_installed(),
				versions: job.VERSIONS, max_keep: job.MAX_KEEP };
		}
	},

	// Leeres Passwort = gespeichertes behalten. Passwörter liegen nicht in uci (und damit nicht in Sicherungen).
	set: {
		args: { weekly: false, host: '', share: '', dir: '', user: '', vers: '', keep: 0, encrypt: false, smb_password: '', key: '' },
		call: function(req) {
			let a = req.args, uci = cursor();
			for (let k in [ 'host', 'share', 'dir', 'user', 'vers', 'smb_password', 'key' ])
				a[k] ??= '';
			let kept = job.settings(uci);
			let clearing = a.host == '' && a.share == '' && a.user == '';
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(a.weekly) != 'bool' || type(a.encrypt) != 'bool' ||
			    type(a.keep) != 'int' || a.keep < 0 || a.keep > job.MAX_KEEP)
				return { error: 'invalid' };
			if (!clearing && (!job.valid_host(a.host) || !job.valid_share(a.share) || !job.valid_dir(a.dir) || !job.valid_user(a.user) ||
			    !(a.vers in job.VERSIONS)))
				return { error: 'invalid' };
			if (a.smb_password != '' && !job.valid_smb_password(a.smb_password))
				return { error: 'invalid' };
			if (a.key != '' && !backupcrypt.valid_password(a.key))
				return { error: 'invalid' };
			let has_smb = a.smb_password != '' || kept.has_smb_password;
			let has_key = a.key != '' || kept.has_key;
			if (!clearing && !has_smb)
				return { error: 'invalid' };
			if ((a.encrypt && !has_key) || (a.weekly && (clearing || !has_smb)))
				return { error: 'invalid' };

			if (!clearing && a.smb_password != '' && !job.write_smb(a.user, a.smb_password))
				return { error: 'backend' };
			// Benutzername geändert, Passwort behalten: Datei neu schreiben, ohne das Passwort preiszugeben
			if (!clearing && a.smb_password == '' && kept.has_smb_password && a.user != kept.user) {
				let old = job.read_smb_password();
				if (old == null || !job.write_smb(a.user, old))
					return { error: 'backend' };
			}
			if (a.key != '' && !job.write_key(a.key))
				return { error: 'backend' };
			if (clearing) {
				job.clear_secrets();
				a.weekly = false;
				a.encrypt = false;
			}

			uci.set('tppeak', 'backup', 'backup');
			uci.set('tppeak', 'backup', 'weekly', a.weekly ? '1' : '0');
			uci.set('tppeak', 'backup', 'host', a.host);
			uci.set('tppeak', 'backup', 'share', a.share);
			uci.set('tppeak', 'backup', 'dir', a.dir);
			uci.set('tppeak', 'backup', 'user', a.user);
			uci.set('tppeak', 'backup', 'vers', a.vers == '' ? '3.0' : a.vers);
			uci.set('tppeak', 'backup', 'keep', '' + a.keep);
			uci.set('tppeak', 'backup', 'encrypt', a.encrypt ? '1' : '0');
			uci.commit('tppeak');
			return { ok: true };
		}
	},

	// Sofort auf die Freigabe sichern; läuft als eigener Prozess im Hintergrund.
	run: {
		call: function() {
			let uci = cursor();
			if (!job.target_ready(job.settings(uci)))
				return { error: 'invalid' };
			if (job.running())
				return { error: 'busy' };
			system(`(ucode ${SCRIPT} now >/dev/null 2>&1 &)`);   // feste Zeichenkette
			return { ok: true };
		}
	},

	restore: {
		args: { content: '', admin_password: '', file_password: '' },
		call: function(req) {
			let a = req.args;
			// Verschlüsselte Datei: erst entschlüsseln (falsches Passwort = eigener Fehler)
			if (backupcrypt.is_envelope(a.content)) {
				let plain = backupcrypt.decrypt(a.content, a.file_password);
				if (plain == null)
					return { error: 'password' };
				a.content = plain;
			}
			let checked = backupfile.check(a.content);
			if (!checked)
				return { error: 'invalid' };

			// Frisches Gerät: ein Admin-Passwort muss neu vergeben werden, es steckt nicht in der Sicherung.
			if (cursor().get('tppeak', 'main', 'configured') != '1') {
				if (!v.admin_password(a.admin_password) || a.admin_password in checked.wifi_keys)
					return { error: 'invalid' };
				if (!set_root_password(a.admin_password))
					return { error: 'backend' };
				return apply(checked);
			}

			// Eingerichtetes Gerät: kein WLAN-Schlüssel aus der Sicherung darf das Admin-Passwort sein.
			// Nacheinander und asynchron prüfen, weil "session" zu rpcd selbst gehört.
			if (!length(checked.wifi_keys))
				return apply(checked);
			let pending = null;
			function check_key(i) {
				return bus.defer('session', 'login',
					{ username: 'root', password: checked.wifi_keys[i], timeout: 5 },
					function(status, result) {
						if (result?.ubus_rpc_session) {
							bus.defer('session', 'destroy', { ubus_rpc_session: result.ubus_rpc_session });
							return req.reply({ error: 'invalid' });
						}
						if (i + 1 >= length(checked.wifi_keys))
							return req.reply(apply(checked));
						if (!check_key(i + 1))
							req.reply({ error: 'backend' });
					});
			}
			pending = check_key(0);
			return pending ?? { error: 'backend' };
		}
	}
};

return { 'tppeak.backup': methods };
