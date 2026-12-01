#!/usr/bin/env ucode
// ubus-Objekt "tppeak.guest": Gastnetz ein/aus, eigener Name und Schlüssel, in beiden Betriebsarten.
'use strict';

import { cursor } from 'uci';
import { connect } from 'ubus';
import * as v from 'tppeak.validate';
import * as guestnet from 'tppeak.guestnet';
import * as enforce from 'tppeak.enforce';
import * as netmode from 'tppeak.netmode';

const bus = connect();

function mode(uci) {
	return uci.get('tppeak', 'main', 'mode') ?? 'router';
}

// Reihenfolge: erst die Firewall, damit die Regeln stehen, bevor das Gast-WLAN erscheint.
// Beim Abschalten im AP-Modus umgekehrt: erst das WLAN weg, dann Firewall und DHCP stoppen.
function apply_later(current_mode, active) {
	let steps = '/etc/init.d/firewall restart; /etc/init.d/network reload; /etc/init.d/dnsmasq restart; wifi reload';
	if (current_mode == 'ap' && !active)
		steps = 'wifi reload; /etc/init.d/network reload; /etc/init.d/dnsmasq stop; /etc/init.d/firewall stop';
	system(`(sleep 2; ${steps}) >/dev/null 2>&1 &`);   // nur feste Zeichenketten
}

// Hat der vorgeschaltete Router dem Gerät eine Adresse aus dem Gast-Subnetz gegeben?
// netifd ist ein eigener Prozess; ohne ihn (Testcontainer) ist nichts bekannt.
function subnet_clash() {
	let status = bus.call('network.interface.lan', 'status', {});
	return length(filter(status?.['ipv4-address'] ?? [],
		(a) => index(a.address, guestnet.SUBNET_PREFIX) == 0)) > 0;
}

const methods = {
	get: {
		call: function() {
			let uci = cursor();
			// Der Schlüssel wird nie zurückgegeben.
			return { ...guestnet.status(uci), mode: mode(uci) };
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
				uci.commit('firewall');
				netmode.set_services(mode(uci), false);
				apply_later(mode(uci), false);
				return { ok: true };
			}

			// Leerer Schlüssel = gespeicherten behalten
			let key = length(a.key ?? '') ? a.key : guestnet.stored_key(uci);
			if (!v.ssid(a.ssid) || !v.wifi_key(key) || guestnet.clashes_with_main(uci, a.ssid, key))
				return { error: 'invalid' };
			if (mode(uci) == 'ap' && subnet_clash())
				return { error: 'subnet_clash' };

			function save() {
				let fresh = cursor(), current = mode(fresh);
				if (!guestnet.enable(fresh, a.ssid, key, current))
					return { error: 'backend' };
				// Sperrliste auch auf die neuen Gast-Schnittstellen anwenden
				enforce.apply(fresh);
				for (let config in [ 'firewall', 'network', 'dhcp', 'wireless' ])
					fresh.commit(config);
				netmode.set_services(current, true);
				apply_later(current, true);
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
