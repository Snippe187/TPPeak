#!/usr/bin/env ucode
// ubus-Objekt "tppeak.radios": WLAN-Bänder einzeln schalten, von Hand und nach Zeitplan.
'use strict';

import { cursor } from 'uci';
import { popen, access } from 'fs';
import * as timewindow from 'tppeak.timewindow';
import * as schedule from 'tppeak.radioschedule';

// Wird von /etc/hotplug.d/ntp/90-tppeak angelegt
const TIME_OK = '/tmp/tppeak/time-ok';
const MAX_WINDOWS = 4;

// Feste Auswahl: so gelangt keine freie Zeichenkette in die Zeitzonen-Einstellung.
const ZONES = {
	'Europe/Berlin': 'CET-1CEST,M3.5.0,M10.5.0/3',
	'Europe/London': 'GMT0BST,M3.5.0/1,M10.5.0',
	'Europe/Athens': 'EET-2EEST,M3.5.0/3,M10.5.0/4',
	'UTC': 'UTC0'
};

function radios(uci) {
	let list = [];
	uci.foreach('wireless', 'wifi-device', (s) => {
		push(list, { id: s['.name'], band: s.band ?? '', enabled: s.disabled != '1' });
	});
	return list;
}

function system_section(uci) {
	let found = null;
	uci.foreach('system', 'system', (s) => { found ??= s['.name']; });
	return found;
}

// Ortszeit über "date" mit der eingestellten Zeitzone: unabhängig davon, wann rpcd gestartet wurde.
// Feste Befehlszeile; der uci-Wert wird nur als Inhalt der Variablen eingesetzt.
function clock() {
	let p = popen('TZ="$(uci -q get system.@system[0].timezone)" date "+%u %H %M"', 'r');
	if (!p)
		return null;
	let f = split(trim(p.read('all') ?? ''), ' ');
	p.close();
	return length(f) == 3 ? { day: int(f[0], 10), minute: int(f[1], 10) * 60 + int(f[2], 10), text: `${f[1]}:${f[2]}` } : null;
}

function reload_wifi() {
	// Verzögert, damit die Antwort auch Clients auf diesem Band noch erreicht
	system('(sleep 2; wifi reload) >/dev/null 2>&1 &');
}

// Zeitpläne anwenden. Ohne bestätigte Uhrzeit passiert nichts.
function run_schedule() {
	if (!access(TIME_OK))
		return false;
	let now = clock(), uci = cursor();
	if (!now || !schedule.step(uci, now.day, now.minute))
		return false;
	uci.commit('wireless');
	uci.commit('tppeak');
	reload_wifi();
	return true;
}

function configured(uci) {
	return uci.get('tppeak', 'main', 'configured') == '1';
}

function known(uci, radio) {
	return length(filter(radios(uci), (r) => r.id == radio)) > 0;
}

const methods = {
	get: {
		call: function() {
			let uci = cursor(), section = system_section(uci), now = clock();
			return {
				radios: map(radios(uci), (r) => ({ ...r, schedule: schedule.get(uci, r.id) })),
				time: now?.text ?? '',
				time_synced: !!access(TIME_OK),
				zone: uci.get('system', section, 'zonename') ?? 'UTC',
				zones: keys(ZONES)
			};
		}
	},
	set: {
		args: { radio: '', enabled: false },
		call: function(req) {
			let a = req.args, uci = cursor();
			// Nur vorhandene Funkmodule, kein beliebiger Abschnittsname
			if (!configured(uci) || !known(uci, a.radio) || type(a.enabled) != 'bool')
				return { error: 'invalid' };
			uci.set('wireless', a.radio, 'disabled', a.enabled ? '0' : '1');
			// Von Hand ausgeschaltet: der Zeitplan darf nicht wieder einschalten
			if (!a.enabled && uci.get('tppeak', schedule.section(a.radio)) == 'schedule')
				uci.set('tppeak', schedule.section(a.radio), 'holding', '0');
			uci.commit('wireless');
			uci.commit('tppeak');
			reload_wifi();
			return { ok: true };
		}
	},
	set_schedule: {
		args: { radio: '', enabled: false, windows: [] },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (!configured(uci) || !known(uci, a.radio) || type(a.enabled) != 'bool' || type(a.windows) != 'array' ||
			    length(a.windows) > MAX_WINDOWS || (a.enabled && !length(a.windows)) ||
			    length(filter(a.windows, (w) => !timewindow.parse(w))))
				return { error: 'invalid' };
			let name = schedule.section(a.radio);
			uci.set('tppeak', name, 'schedule');
			uci.set('tppeak', name, 'enabled', a.enabled ? '1' : '0');
			if (length(a.windows))
				uci.set('tppeak', name, 'window', a.windows);
			else
				uci.delete('tppeak', name, 'window');
			uci.commit('tppeak');
			run_schedule();
			return { ok: true };
		}
	},
	set_timezone: {
		args: { zone: '' },
		call: function(req) {
			let uci = cursor(), section = system_section(uci), zone = req.args.zone;
			if (!configured(uci) || !section || !(zone in ZONES))
				return { error: 'invalid' };
			uci.set('system', section, 'zonename', zone);
			uci.set('system', section, 'timezone', ZONES[zone]);
			uci.commit('system');
			system('/etc/init.d/system reload >/dev/null 2>&1');
			run_schedule();
			return { ok: true };
		}
	},
	// Wird jede Minute von cron aufgerufen
	tick: {
		call: function() { return { changed: run_schedule() }; }
	}
};

return { 'tppeak.radios': methods };
