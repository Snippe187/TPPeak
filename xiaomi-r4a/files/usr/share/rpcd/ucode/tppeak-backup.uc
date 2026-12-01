#!/usr/bin/env ucode
// ubus-Objekt "tppeak.backup": manuelle Sicherung erstellen und einspielen.
'use strict';

import { cursor } from 'uci';
import { connect } from 'ubus';
import * as v from 'tppeak.validate';
import * as backupfile from 'tppeak.backupfile';
import * as netmode from 'tppeak.netmode';
import * as guestnet from 'tppeak.guestnet';
import * as qos from 'tppeak.qos';
import { reboot_later, set_root_password } from 'tppeak.system';

const bus = connect();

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
	create: {
		call: function() {
			let content = backupfile.create();
			return content ? { content } : { error: 'backend' };
		}
	},

	restore: {
		args: { content: '', admin_password: '' },
		call: function(req) {
			let a = req.args;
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
