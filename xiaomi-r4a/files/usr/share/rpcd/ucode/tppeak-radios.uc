#!/usr/bin/env ucode
// ubus-Objekt "tppeak.radios": WLAN-Bänder einzeln schalten, von Hand und nach Zeitplan.
'use strict';

import { cursor } from 'uci';
import * as clock from 'tppeak.clock';
import * as timewindow from 'tppeak.timewindow';
import * as schedule from 'tppeak.radioschedule';
import { ZONES } from 'tppeak.zones';
import { CHANNELS } from 'tppeak.channels';
import * as chanscan from 'tppeak.chanscan';
import { readfile } from 'fs';

const MAX_WINDOWS = 4;

const SCAN_SCRIPT = '/usr/libexec/tppeak/channel-scan.uc';

function radios(uci) {
	let list = [];
	uci.foreach('wireless', 'wifi-device', (s) => {
		push(list, { id: s['.name'], band: s.band ?? '', enabled: s.disabled != '1', channel: s.channel ?? 'auto', channels: CHANNELS[s.band] ?? [] });
	});
	return list;
}

function system_section(uci) {
	let found = null;
	uci.foreach('system', 'system', (s) => { found ??= s['.name']; });
	return found;
}

function reload_wifi() {
	// Verzögert, damit die Antwort auch Clients auf diesem Band noch erreicht
	system('(sleep 2; wifi reload) >/dev/null 2>&1 &');
}

// Zeitpläne anwenden. Ohne bestätigte Uhrzeit passiert nichts.
function run_schedule() {
	if (!clock.synced())
		return false;
	let now = clock.now(), uci = cursor();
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
			let uci = cursor(), section = system_section(uci), now = clock.now();
			return {
				radios: map(radios(uci), (r) => ({ ...r, schedule: schedule.get(uci, r.id) })),
				time: now?.text ?? '',
				time_synced: clock.synced(),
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
	// Umgebung scannen (Hintergrundprozess). Während des Scans kann das WLAN auf diesem Band kurz stocken.
	scan: {
		args: { radio: '' },
		call: function(req) {
			let uci = cursor(), radio = filter(radios(uci), (r) => r.id == req.args.radio)[0];
			if (!configured(uci) || !radio || !length(radio.channels))
				return { error: 'invalid' };
			if (!radio.enabled)
				return { error: 'radio_off' };
			if (chanscan.running())
				return { error: 'busy' };
			system(`(ucode ${SCAN_SCRIPT} ${radio.id} >/dev/null 2>&1 &)`);   // Funkmodul ist gegen die uci-Liste geprüft
			return { ok: true };
		}
	},

	scan_get: {
		args: { radio: '' },
		call: function(req) {
			let uci = cursor(), radio = filter(radios(uci), (r) => r.id == req.args.radio)[0];
			if (!radio)
				return { error: 'invalid' };
			let result = null;
			try { result = json(readfile(chanscan.result_path(radio.id)) ?? 'null'); }
			catch (e) { result = null; }
			return { running: chanscan.running(), result };
		}
	},

	set_channel: {
		args: { radio: '', channel: '' },
		call: function(req) {
			let a = req.args, uci = cursor();
			let radio = filter(radios(uci), (r) => r.id == a.radio)[0];
			if (!configured(uci) || !radio || type(a.channel) != 'string' || !(a.channel == 'auto' || a.channel in radio.channels))
				return { error: 'invalid' };
			uci.set('wireless', a.radio, 'channel', a.channel);
			uci.commit('wireless');
			reload_wifi();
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
