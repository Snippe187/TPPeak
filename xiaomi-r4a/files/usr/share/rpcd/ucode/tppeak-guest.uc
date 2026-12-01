#!/usr/bin/env ucode
// ubus-Objekt "tppeak.guest": Gastnetz ein/aus, eigener Name und Schlüssel. Nur im Router-Modus.
'use strict';

import { cursor } from 'uci';
import { connect } from 'ubus';
import * as v from 'tppeak.validate';
import * as guestnet from 'tppeak.guestnet';
import * as enforce from 'tppeak.enforce';

const bus = connect();

function mode(uci) {
	return uci.get('tppeak', 'main', 'mode') ?? 'router';
}

// Reihenfolge: erst die Firewall, damit die Regeln stehen, bevor das Gast-WLAN erscheint.
function apply_later() {
	system('(sleep 2; /etc/init.d/firewall reload; /etc/init.d/network reload; /etc/init.d/dnsmasq restart; wifi reload) >/dev/null 2>&1 &');
}

const methods = {
	get: {
		call: function() {
			let uci = cursor();
			// Der Schlüssel wird nie zurückgegeben.
			return { ...guestnet.status(uci), available: mode(uci) == 'router' };
		}
	},
	set: {
		args: { enabled: false, ssid: '', key: '' },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(a.enabled) != 'bool')
				return { error: 'invalid' };

			if (!a.enabled) {
				guestnet.disable(uci);
				uci.commit('wireless');
				apply_later();
				return { ok: true };
			}

			if (mode(uci) != 'router')
				return { error: 'router_only' };

			// Leerer Schlüssel = gespeicherten behalten
			let key = length(a.key ?? '') ? a.key : guestnet.stored_key(uci);
			if (!v.ssid(a.ssid) || !v.wifi_key(key) || guestnet.clashes_with_main(uci, a.ssid, key))
				return { error: 'invalid' };

			function save() {
				let fresh = cursor();
				if (!guestnet.enable(fresh, a.ssid, key))
					return { error: 'backend' };
				// Sperrliste auch auf die neuen Gast-Schnittstellen anwenden
				enforce.apply(fresh);
				for (let config in [ 'firewall', 'network', 'dhcp', 'wireless' ])
					fresh.commit(config);
				apply_later();
				return { ok: true };
			}

			// Der Gast-Schlüssel darf nicht das Admin-Passwort sein. Asynchron, weil "session"
			// zu rpcd selbst gehört.
			let pending = bus.defer('session', 'login', { username: 'root', password: key, timeout: 5 },
				function(status, check) {
					if (check?.ubus_rpc_session) {
						bus.defer('session', 'destroy', { ubus_rpc_session: check.ubus_rpc_session });
						return req.reply({ error: 'invalid' });
					}
					req.reply(save());
				});
			return pending ?? { error: 'backend' };
		}
	}
};

return { 'tppeak.guest': methods };
