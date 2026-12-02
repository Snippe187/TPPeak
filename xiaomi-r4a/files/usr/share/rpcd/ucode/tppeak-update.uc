#!/usr/bin/env ucode
// ubus-Objekt "tppeak.update": prüft, ob es eine neuere TPPeak-Version gibt (nur Hinweis, keine Installation).
'use strict';

import { cursor } from 'uci';
import * as update from 'tppeak.update';

const SCRIPT = '/usr/libexec/tppeak/update-check.uc';

const methods = {
	get: {
		call: function() {
			let uci = cursor(), r = update.read_result();
			return {
				current: update.current_version(), ...update.settings(uci), running: update.running(),
				device: update.DEVICE, source: update.MANIFEST_URL,
				checked: r.checked ?? 0, state: r.state ?? null, latest: r.latest ?? null, released: r.released ?? null,
				url: r.url ?? null, notes: r.notes ?? '', error: r.error ?? null
			};
		}
	},

	set: {
		args: { auto: false, freq: '', day: 0, hour: -1 },
		call: function(req) {
			let a = req.args, uci = cursor(), old = update.settings(uci);
			// fehlende Angaben (null oder Platzhalter) behalten den bisherigen Wert
			let freq = a.freq == null || a.freq == '' ? old.freq : a.freq;
			let day = a.day == null || a.day == 0 ? old.day : a.day;
			let hour = a.hour == null || a.hour == -1 ? old.hour : a.hour;
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(a.auto) != 'bool' || !(freq in update.FREQS) ||
			    type(day) != 'int' || day < 1 || day > 7 || type(hour) != 'int' || hour < 0 || hour > 23)
				return { error: 'invalid' };
			uci.set('tppeak', 'update', 'update');
			uci.set('tppeak', 'update', 'auto', a.auto ? '1' : '0');
			uci.set('tppeak', 'update', 'freq', freq);
			uci.set('tppeak', 'update', 'day', '' + day);
			uci.set('tppeak', 'update', 'hour', '' + hour);
			uci.commit('tppeak');
			return { ok: true };
		}
	},

	// Läuft als eigener Prozess im Hintergrund; hier wird nur gestartet.
	check: {
		call: function() {
			if (update.running())
				return { error: 'busy' };
			system(`(ucode ${SCRIPT} now >/dev/null 2>&1 &)`);   // feste Zeichenkette
			return { ok: true };
		}
	}
};

return { 'tppeak.update': methods };
