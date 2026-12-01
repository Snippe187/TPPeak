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
				current: update.current_version(), auto: uci.get('tppeak', 'update', 'auto') == '1', running: update.running(),
				device: update.DEVICE, source: update.MANIFEST_URL,
				checked: r.checked ?? 0, state: r.state ?? null, latest: r.latest ?? null, released: r.released ?? null,
				url: r.url ?? null, notes: r.notes ?? '', error: r.error ?? null
			};
		}
	},

	set: {
		args: { auto: false },
		call: function(req) {
			let uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(req.args.auto) != 'bool')
				return { error: 'invalid' };
			uci.set('tppeak', 'update', 'update');
			uci.set('tppeak', 'update', 'auto', req.args.auto ? '1' : '0');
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
