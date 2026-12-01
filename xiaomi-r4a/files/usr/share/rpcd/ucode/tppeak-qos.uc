#!/usr/bin/env ucode
// ubus-Objekt "tppeak.qos": Bandbreite begrenzen, gleichmäßig verteilen, Geräte bevorzugen. Nur im Router-Modus.
'use strict';

import { cursor } from 'uci';
import * as v from 'tppeak.validate';
import * as qos from 'tppeak.qos';

const MAX_MBIT = 10000;

function mode(uci) {
	return uci.get('tppeak', 'main', 'mode') ?? 'router';
}

function save_and_reload(uci) {
	qos.apply(uci);
	for (let config in [ 'firewall', 'tppeak' ])
		uci.commit(config);
	if (qos.installed())
		uci.commit('sqm');
	let active = qos.settings(uci).enabled && mode(uci) == 'router';
	system(active
		? '(sleep 1; /etc/init.d/firewall reload; /etc/init.d/sqm enable; /etc/init.d/sqm restart) >/dev/null 2>&1 &'
		: '(sleep 1; /etc/init.d/sqm stop; /etc/init.d/sqm disable; /etc/init.d/firewall reload) >/dev/null 2>&1 &');   // feste Zeichenketten
}

const methods = {
	get: {
		call: function() {
			let uci = cursor();
			return { mode: mode(uci), installed: qos.installed(), ...qos.settings(uci), priorities: qos.priorities(uci), apps: qos.apps(uci) };
		}
	},

	set: {
		args: { enabled: false, down: 0, up: 0 },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(a.enabled) != 'bool' ||
			    type(a.down) != 'int' || type(a.up) != 'int' || a.down < 0 || a.up < 0 || a.down > MAX_MBIT || a.up > MAX_MBIT ||
			    (a.enabled && (a.down < 1 || a.up < 1)))
				return { error: 'invalid' };
			if (a.enabled && mode(uci) != 'router')
				return { error: 'router_only' };
			if (a.enabled && !qos.installed())
				return { error: 'not_installed' };
			uci.set('tppeak', 'qos', 'qos');
			uci.set('tppeak', 'qos', 'enabled', a.enabled ? '1' : '0');
			uci.set('tppeak', 'qos', 'down', '' + a.down);
			uci.set('tppeak', 'qos', 'up', '' + a.up);
			save_and_reload(uci);
			return { ok: true };
		}
	},

	set_app: {
		args: { app: '', priority: '' },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(a.app) != 'string' || !(a.app in keys(qos.APPS)) ||
			    !(a.priority in [ 'off', 'high', 'low' ]))
				return { error: 'invalid' };
			uci.set('tppeak', 'qos', 'qos');
			if (a.priority == 'off')
				uci.delete('tppeak', 'qos', `app_${a.app}`);
			else
				uci.set('tppeak', 'qos', `app_${a.app}`, a.priority);
			save_and_reload(uci);
			return { ok: true };
		}
	},

	set_priority: {
		args: { mac: '', priority: '' },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || !v.mac(a.mac) || !(a.priority in [ 'none', 'high', 'low' ]))
				return { error: 'invalid' };
			let id = 'dev_' + replace(a.mac, /:/g, '');
			uci.set('tppeak', id, 'device');
			uci.set('tppeak', id, 'mac', a.mac);
			if (a.priority == 'none')
				uci.delete('tppeak', id, 'priority');
			else
				uci.set('tppeak', id, 'priority', a.priority);
			save_and_reload(uci);
			return { ok: true };
		}
	}
};

return { 'tppeak.qos': methods };
