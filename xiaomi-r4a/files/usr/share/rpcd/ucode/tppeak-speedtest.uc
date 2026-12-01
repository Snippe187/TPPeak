#!/usr/bin/env ucode
// ubus-Objekt "tppeak.speedtest": Geschwindigkeitstest starten und Ergebnisse abfragen.
'use strict';

import * as st from 'tppeak.speedtest';

const SCRIPT = '/usr/libexec/tppeak/speedtest.uc';

const methods = {
	get: {
		call: function() {
			return { running: st.running(), results: st.read_results(), server: st.SERVER, max_history: st.MAX_HISTORY,
				max_down_mb: st.MAX_DOWN / 1000000, max_up_mb: st.MAX_UP / 1000000 };
		}
	},

	// Der Test läuft als eigener Prozess im Hintergrund; hier wird nur gestartet.
	start: {
		call: function() {
			if (st.running())
				return { error: 'busy' };
			system(`(ucode ${SCRIPT} >/dev/null 2>&1 &)`);   // feste Zeichenkette
			return { ok: true };
		}
	}
};

return { 'tppeak.speedtest': methods };
