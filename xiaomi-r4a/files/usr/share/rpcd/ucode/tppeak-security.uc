#!/usr/bin/env ucode
// ubus-Objekt "tppeak.security": Hinweise auf unbekannte Geräte und viele Fehl-Anmeldungen (SSH).
'use strict';

import { cursor } from 'uci';
import * as v from 'tppeak.validate';
import * as devicescan from 'tppeak.devicescan';
import * as history from 'tppeak.history';
import * as security from 'tppeak.security';

function configured(uci) {
	return uci.get('tppeak', 'main', 'configured') == '1';
}

const methods = {
	get: {
		call: function() {
			let uci = cursor(), s = security.settings(uci);
			// Beim Abrufen die Anwesenheit mit erfassen: so erscheinen neue Geräte ohne Wartezeit
			let past = history.record(devicescan.collect(), time());
			let failed = security.failed_logins();
			let list = s.enabled ? security.unknown(devicescan.collect(), past, s.known) : [];
			return {
				enabled: s.enabled, threshold: s.threshold, unknown: list, failed,
				alert: s.enabled && (length(list) > 0 || (failed.supported && failed.count >= s.threshold))
			};
		}
	},

	set: {
		args: { enabled: false, threshold: 5 },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (!configured(uci) || type(a.enabled) != 'bool' || type(a.threshold) != 'int' || a.threshold < 1 || a.threshold > 100)
				return { error: 'invalid' };
			let was_enabled = security.settings(uci).enabled;
			security.section(uci);
			uci.set('tppeak', 'security', 'enabled', a.enabled ? '1' : '0');
			uci.set('tppeak', 'security', 'threshold', '' + a.threshold);
			// Beim ersten Einschalten gilt alles, was gerade im Netz ist, als bekannt.
			if (a.enabled && !was_enabled) {
				let devices = devicescan.collect(), past = history.record(devices, time());
				security.learn(uci, map(security.seen(devices, past), (d) => d.mac));
			}
			uci.commit('tppeak');
			return { ok: true };
		}
	},

	acknowledge: {
		args: { mac: '' },
		call: function(req) {
			let uci = cursor();
			if (!configured(uci) || !v.mac(req.args.mac))
				return { error: 'invalid' };
			security.learn(uci, [ req.args.mac ]);
			uci.commit('tppeak');
			return { ok: true };
		}
	},

	acknowledge_all: {
		call: function() {
			let uci = cursor();
			if (!configured(uci))
				return { error: 'invalid' };
			let devices = devicescan.collect(), past = history.record(devices, time());
			security.learn(uci, map(security.unknown(devices, past, security.settings(uci).known), (d) => d.mac));
			uci.commit('tppeak');
			return { ok: true };
		}
	}
};

return { 'tppeak.security': methods };
