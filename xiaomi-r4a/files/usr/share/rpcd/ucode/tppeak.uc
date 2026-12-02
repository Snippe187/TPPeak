#!/usr/bin/env ucode
// ubus-Objekt "tppeak": Info, Einrichtung, Betriebsart, Admin-Passwort.
'use strict';

import { cursor } from 'uci';
import { readfile, access } from 'fs';
import { connect } from 'ubus';
import * as v from 'tppeak.validate';
import * as netmode from 'tppeak.netmode';
import { ZONES } from 'tppeak.zones';
import { reboot_later, set_root_password } from 'tppeak.system';

// Auf Modulebene, damit die Verbindung offene Anfragen überlebt.
const bus = connect();

function configured(uci) {
	return uci.get('tppeak', 'main', 'configured') == '1';
}

function setup_wifi(uci, a) {
	let radios = [];
	uci.foreach('wireless', 'wifi-device', (s) => { push(radios, s['.name']); });
	for (let radio in radios) {
		let iface = `default_${radio}`;
		uci.set('wireless', radio, 'country', a.country);
		uci.set('wireless', radio, 'disabled', '0');
		uci.set('wireless', iface, 'wifi-iface');
		uci.set('wireless', iface, 'device', radio);
		uci.set('wireless', iface, 'mode', 'ap');
		uci.set('wireless', iface, 'network', 'lan');
		uci.set('wireless', iface, 'ssid', a.ssid);
		uci.set('wireless', iface, 'encryption', 'psk2+ccmp');
		uci.set('wireless', iface, 'key', a.wifi_key);
		uci.set('wireless', iface, 'disabled', '0');
	}
	return length(radios) > 0;
}

const methods = {
	// Ohne Anmeldung erreichbar: hier niemals Geheimnisse oder Netzwerkdaten ausgeben.
	info: {
		call: function() {
			let uci = cursor();
			return {
				product: 'TPPeak',
				device: 'xiaomi-r4a',
				version: trim(readfile('/usr/share/tppeak/VERSION') ?? 'dev'),
				configured: configured(uci),
				mode: uci.get('tppeak', 'main', 'mode') ?? 'router'
			};
		}
	},

	setup_apply: {
		args: { mode: '', hostname: '', country: '', ssid: '', wifi_key: '', admin_password: '', zone: '', update_auto: false },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (configured(uci))
				return { error: 'configured' };
			if (!v.mode(a.mode) || !v.hostname(a.hostname) || !v.country(a.country) || !v.ssid(a.ssid) ||
			    !v.wifi_key(a.wifi_key) || !v.admin_password(a.admin_password) || a.admin_password == a.wifi_key)
				return { error: 'invalid' };
			// Zeitzone ist optional (leer = unverändert), sonst nur aus der festen Auswahl
			a.zone ??= '';
			if (a.zone != '' && !(a.zone in ZONES))
				return { error: 'invalid' };

			let system_section = null;
			uci.foreach('system', 'system', (s) => { system_section ??= s['.name']; });
			if (!system_section || !setup_wifi(uci, a) || !netmode.apply(uci, a.mode))
				return { error: 'backend' };
			uci.set('system', system_section, 'hostname', a.hostname);
			if (a.zone != '') {
				uci.set('system', system_section, 'zonename', a.zone);
				uci.set('system', system_section, 'timezone', ZONES[a.zone]);
			}

			// Erst das Passwort: schlägt es fehl, wird nichts gespeichert.
			if (!set_root_password(a.admin_password))
				return { error: 'backend' };

			// Nur mit ausdrücklicher Zustimmung im Assistenten: Prüfung auf neue Versionen (Zeitpunkt später einstellbar)
			uci.set('tppeak', 'update', 'update');
			uci.set('tppeak', 'update', 'auto', a.update_auto == true ? '1' : '0');
			uci.set('tppeak', 'main', 'configured', '1');
			for (let config in [ 'system', 'wireless', 'network', 'dhcp', 'firewall', 'tppeak', 'sqm' ])
				if (config != 'sqm' || access('/etc/config/sqm'))
				uci.commit(config);
			netmode.set_services(a.mode);
			reboot_later();
			return { ok: true };
		}
	},

	set_mode: {
		args: { mode: '' },
		call: function(req) {
			let uci = cursor();
			if (!v.mode(req.args.mode))
				return { error: 'invalid' };
			if (!netmode.apply(uci, req.args.mode))
				return { error: 'backend' };
			for (let config in [ 'network', 'dhcp', 'wireless', 'firewall', 'tppeak', 'sqm' ])
				if (config != 'sqm' || access('/etc/config/sqm'))
				uci.commit(config);
			netmode.set_services(req.args.mode);
			reboot_later();
			return { ok: true };
		}
	},

	set_admin_password: {
		args: { old: '', new: '' },
		call: function(req) {
			let a = req.args;
			if (!v.admin_password(a.new))
				return { error: 'invalid' };

			let uci = cursor(), same = false;
			uci.foreach('wireless', 'wifi-iface', (s) => { if (s.key == a.new) same = true; });
			if (same)
				return { error: 'invalid' };

			// Altes Passwort prüfen. "session" gehört zu rpcd selbst: ein blockierender Aufruf von hier
			// aus bekommt keine Antwort. Deshalb asynchron anfragen und erst im Callback antworten.
			let pending = bus.defer('session', 'login',
				{ username: 'root', password: a.old ?? '', timeout: 5 },
				function(status, check) {
					if (!check?.ubus_rpc_session)
						return req.reply({ error: 'auth' });
					bus.defer('session', 'destroy', { ubus_rpc_session: check.ubus_rpc_session });
					req.reply(set_root_password(a.new) ? { ok: true } : { error: 'backend' });
				});
			return pending ?? { error: 'backend' };
		}
	}
};

return { tppeak: methods };
