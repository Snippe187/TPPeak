#!/usr/bin/env ucode
// ubus-Objekt "tppeak.radios": WLAN-Bänder einzeln schalten. Zeitplan folgt mit dem Modul "schedules".
'use strict';

import { cursor } from 'uci';

function radios(uci) {
	let list = [];
	uci.foreach('wireless', 'wifi-device', (s) => {
		push(list, { id: s['.name'], band: s.band ?? '', enabled: s.disabled != '1' });
	});
	return list;
}

const methods = {
	get: {
		call: function() { return { radios: radios(cursor()) }; }
	},
	set: {
		args: { radio: '', enabled: false },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1')
				return { error: 'invalid' };
			// Nur vorhandene Funkmodule, kein beliebiger Abschnittsname
			if (!length(filter(radios(uci), (r) => r.id == a.radio)) || type(a.enabled) != 'bool')
				return { error: 'invalid' };
			uci.set('wireless', a.radio, 'disabled', a.enabled ? '0' : '1');
			uci.commit('wireless');
			// Verzögert, damit die Antwort auch Clients auf diesem Band noch erreicht
			system('(sleep 2; wifi reload) >/dev/null 2>&1 &');
			return { ok: true };
		}
	}
};

return { 'tppeak.radios': methods };
