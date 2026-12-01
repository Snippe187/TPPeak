#!/usr/bin/env ucode
// ubus-Objekt "tppeak.devices". Quellen: DHCP-Leases (Router), ARP-Tabelle, WLAN-Clients (hostapd).
// Im AP-Modus erscheinen Kabelgeräte nur, wenn sie mit dem AP selbst sprechen.
'use strict';

import { cursor } from 'uci';
import * as v from 'tppeak.validate';
import * as enforce from 'tppeak.enforce';
import * as history from 'tppeak.history';
import * as guestnet from 'tppeak.guestnet';
import * as devicescan from 'tppeak.devicescan';
import * as security from 'tppeak.security';

function allowlist_active(uci) {
	return uci.get('tppeak', 'main', 'wifi_allowlist') == '1';
}

// Speichert alles und lädt WLAN und Firewall verzögert neu, damit die Antwort noch ankommt.
function commit_and_reload(uci) {
	enforce.apply(uci);
	for (let config in [ 'firewall', 'wireless', 'tppeak' ])
		uci.commit(config);
	system('(sleep 2; /etc/init.d/firewall reload; wifi reload) >/dev/null 2>&1 &');
}

const methods = {
	list: {
		call: function() {
			let devices = devicescan.collect(), seen = history.record(devices, time()), uci = cursor();
			for (let d in devices) {
				let past = seen[d.mac];
				d.first_seen = past?.first ?? 0;
				d.last_seen = past ? past.periods[length(past.periods) - 1][1] : 0;
				d.guest = index(d.ip, guestnet.SUBNET_PREFIX) == 0;
			}
			return { devices, allowlist_only: allowlist_active(uci), mode: uci.get('tppeak', 'main', 'mode') ?? 'router' };
		}
	},

	// Für cron: Anwesenheit festhalten, ohne die Liste zurückzugeben.
	sample: {
		call: function() {
			history.record(devicescan.collect(), time());
			return { ok: true };
		}
	},

	history: {
		args: { mac: '' },
		call: function(req) {
			if (!v.mac(req.args.mac))
				return { error: 'invalid' };
			let past = history.load()[req.args.mac];
			return { now: time(), first: past?.first ?? 0, periods: past?.periods ?? [] };
		}
	},

	set: {
		args: { mac: '', alias: '', category: '', policy: '' },
		call: function(req) {
			let a = req.args;
			if (!v.mac(a.mac) || !v.alias(a.alias) || !v.category(a.category) || !v.policy(a.policy))
				return { error: 'invalid' };
			let uci = cursor();
			let id = 'dev_' + replace(a.mac, /:/g, '');
			let before = uci.get('tppeak', id, 'policy') ?? 'none';
			uci.set('tppeak', id, 'device');
			for (let key in [ 'mac', 'alias', 'category', 'policy' ])
				uci.set('tppeak', id, key, a[key]);
			// Wer ein Gerät bearbeitet, kennt es
			security.learn(uci, [ a.mac ]);

			// Beim erzwungenen Whitelist-Betrieb muss mindestens ein Gerät erlaubt bleiben.
			if (allowlist_active(uci) && !length(enforce.lists(uci).allow))
				return { error: 'last_allowed' };

			// Nur Name oder Kategorie geändert: kein WLAN-Neustart
			if (before == a.policy)
				uci.commit('tppeak');
			else
				commit_and_reload(uci);
			return { ok: true };
		}
	},

	set_allowlist: {
		args: { enabled: false },
		call: function(req) {
			let uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(req.args.enabled) != 'bool')
				return { error: 'invalid' };
			if (req.args.enabled && !length(enforce.lists(uci).allow))
				return { error: 'allow_empty' };
			uci.set('tppeak', 'main', 'wifi_allowlist', req.args.enabled ? '1' : '0');
			commit_and_reload(uci);
			return { ok: true };
		}
	}
};

return { 'tppeak.devices': methods };
