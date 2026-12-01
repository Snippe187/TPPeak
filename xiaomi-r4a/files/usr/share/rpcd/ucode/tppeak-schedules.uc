#!/usr/bin/env ucode
// ubus-Objekt "tppeak.schedules": Übersicht aller Zeitpläne (nur lesen).
// Geändert werden Zeitpläne weiterhin im jeweiligen Modul (WLAN-Bänder, Kindersicherung).
'use strict';

import { cursor } from 'uci';
import * as clock from 'tppeak.clock';
import * as schedule from 'tppeak.radioschedule';
import * as parental from 'tppeak.parental';

const methods = {
	get: {
		call: function() {
			let uci = cursor(), now = clock.now(), synced = clock.synced();
			let entries = [];

			uci.foreach('wireless', 'wifi-device', (s) => {
				let plan = schedule.get(uci, s['.name']);
				push(entries, {
					kind: 'radio', id: s['.name'], name: s.band ?? '', enabled: plan.enabled, windows: plan.windows,
					// "holding": der Plan hat das Band selbst abgeschaltet
					active: plan.holding
				});
			});

			for (let p in parental.profiles(uci))
				push(entries, {
					kind: 'parental', id: p.id, name: p.name, enabled: p.enabled && length(p.pause) > 0, windows: p.pause,
					active: p.paused || p.manual
				});

			return { entries, time: now?.text ?? '', time_synced: synced };
		}
	}
};

return { 'tppeak.schedules': methods };
