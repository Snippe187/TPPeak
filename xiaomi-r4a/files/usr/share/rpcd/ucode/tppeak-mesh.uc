#!/usr/bin/env ucode
// ubus-Objekt "tppeak.mesh": nahtloses WLAN zwischen TPPeak-Geräten (Roaming-Gruppe).
//
// Konzept: Zwei oder mehr Geräte hängen per Kabel im selben Netz (alle außer dem Router im
// Access-Point-Modus) und senden dasselbe WLAN. Schnelles Umschalten übernimmt 802.11r, optional
// helfen 802.11k/v und "usteer" bei der Auswahl des besten Geräts. Die Gruppeneinstellungen wandern
// als Datei von einem Gerät zum anderen; WLAN-Schlüssel laufen so nie unverschlüsselt über das Netz.
// Kein Funk-Backhaul (802.11s): dafür wäre eine andere, größere wpad-Variante nötig.
'use strict';

import { cursor } from 'uci';
import { connect } from 'ubus';
import { access, readfile } from 'fs';
import * as v from 'tppeak.validate';

const bus = connect();
// Je nach Version liegt der Dienst unter anderem Namen/Ort; das Init-Skript gibt es immer.
const USTEER_FILES = [ '/etc/init.d/usteer', '/sbin/usteerd', '/usr/sbin/usteerd', '/usr/sbin/usteer' ];

function usteer_installed() {
	return length(filter(USTEER_FILES, (f) => access(f))) > 0;
}
const MAX_SIZE = 4000;

function main_ifaces(uci) {
	let names = [];
	uci.foreach('wireless', 'wifi-iface', (s) => { if (index(s['.name'], 'guest_') != 0) push(names, s['.name']); });
	return names;
}

function guest_ifaces(uci) {
	let list = [];
	uci.foreach('wireless', 'wifi-iface', (s) => { if (index(s['.name'], 'guest_') == 0) push(list, s); });
	return list;
}

function domain_ok(domain) {
	return type(domain) == 'string' && !!match(domain, /^[0-9a-f]{4}$/);
}

function usteer_section(uci) {
	let found = null;
	uci.foreach('usteer', 'usteer', (s) => { found ??= s['.name']; });
	return found;
}

function reload_wifi_later() {
	system('(sleep 2; wifi reload) >/dev/null 2>&1 &');   // feste Zeichenkette
}

// Roaming-Optionen auf alle Haupt-WLANs (nicht das Gastnetz) schreiben oder entfernen.
function apply_roaming(uci, r) {
	let all = [ 'ieee80211r', 'mobility_domain', 'ft_psk_generate_local', 'ft_over_ds', 'ieee80211k', 'bss_transition' ];
	for (let name in main_ifaces(uci)) {
		for (let key in all)
			uci.delete('wireless', name, key);
		if (r.r) {
			uci.set('wireless', name, 'ieee80211r', '1');
			uci.set('wireless', name, 'mobility_domain', r.domain);
			// Schlüssel lokal ableiten: kein Austausch zwischen den Geräten nötig
			uci.set('wireless', name, 'ft_psk_generate_local', '1');
			uci.set('wireless', name, 'ft_over_ds', '0');
		}
		if (r.k)
			uci.set('wireless', name, 'ieee80211k', '1');
		if (r.v)
			uci.set('wireless', name, 'bss_transition', '1');
	}
}

function roaming_state(uci) {
	let first = main_ifaces(uci)[0];
	let get = (key) => first ? uci.get('wireless', first, key) : null;
	return {
		r: get('ieee80211r') == '1', k: get('ieee80211k') == '1', v: get('bss_transition') == '1',
		domain: get('mobility_domain') ?? ''
	};
}

// Gruppendatei: WLAN-Name, Schlüssel, Land und Roaming. Enthält den WLAN-Schlüssel, nicht das Admin-Passwort.
function group_file(uci) {
	let first = main_ifaces(uci)[0];
	if (!first)
		return null;
	let country = null;
	uci.foreach('wireless', 'wifi-device', (s) => { country ??= s.country; });
	return sprintf('%J', {
		format: 'tppeak-mesh', schema: 1, created: time(),
		ssid: uci.get('wireless', first, 'ssid'), key: uci.get('wireless', first, 'key'),
		country: country ?? 'DE', roaming: roaming_state(uci)
	});
}

function check_group(text) {
	if (type(text) != 'string' || length(text) > MAX_SIZE)
		return null;
	let d = null;
	try { d = json(text); }
	catch (e) { return null; }
	if (type(d) != 'object' || d.format != 'tppeak-mesh' || d.schema != 1 || type(d.roaming) != 'object')
		return null;
	let r = d.roaming;
	if (!v.ssid(d.ssid) || !v.wifi_key(d.key) || !v.country(d.country) ||
	    type(r.r) != 'bool' || type(r.k) != 'bool' || type(r.v) != 'bool' || (r.r && !domain_ok(r.domain)))
		return null;
	return { ssid: d.ssid, key: d.key, country: d.country, r: r.r, k: r.k, v: r.v, domain: r.domain };
}

const methods = {
	get: {
		call: function() {
			let uci = cursor();
			let section = usteer_section(uci);
			return {
				roaming: roaming_state(uci),
				usteer: {
					installed: usteer_installed(),
					enabled: section != null && uci.get('usteer', section, 'tppeak') == '1',
					min_snr: +(section ? (uci.get('usteer', section, 'min_snr') ?? 0) : 0)
				},
				mode: uci.get('tppeak', 'main', 'mode') ?? 'router'
			};
		}
	},

	set_roaming: {
		args: { r: false, k: false, v: false, domain: '' },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(a.r) != 'bool' || type(a.k) != 'bool' ||
			    type(a.v) != 'bool' || (a.r && !domain_ok(a.domain)))
				return { error: 'invalid' };
			apply_roaming(uci, a);
			uci.commit('wireless');
			reload_wifi_later();
			return { ok: true };
		}
	},

	set_usteer: {
		args: { enabled: false, min_snr: 0 },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(a.enabled) != 'bool' ||
			    type(a.min_snr) != 'int' || a.min_snr < 0 || a.min_snr > 60)
				return { error: 'invalid' };
			if (!usteer_installed())
				return { error: 'not_installed' };
			let section = usteer_section(uci);
			if (!section) {
				section = 'tppeak_usteer';
				uci.set('usteer', section, 'usteer');
			}
			uci.set('usteer', section, 'network', 'lan');
			uci.set('usteer', section, 'syslog', '1');
			uci.set('usteer', section, 'min_snr', a.min_snr);
			uci.set('usteer', section, 'tppeak', a.enabled ? '1' : '0');
			uci.commit('usteer');
			system(a.enabled
				? '(/etc/init.d/usteer enable; /etc/init.d/usteer restart) >/dev/null 2>&1 &'
				: '(/etc/init.d/usteer stop; /etc/init.d/usteer disable) >/dev/null 2>&1 &');
			return { ok: true };
		}
	},

	// Enthält den WLAN-Schlüssel: nur mit Anmeldung (siehe ACL).
	export_group: {
		call: function() {
			let content = group_file(cursor());
			return content ? { content } : { error: 'backend' };
		}
	},

	import_group: {
		args: { content: '' },
		call: function(req) {
			let uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1')
				return { error: 'invalid' };
			let g = check_group(req.args.content);
			if (!g)
				return { error: 'invalid' };
			// Name und Schlüssel dürfen nicht zum Gastnetz gehören
			if (length(filter(guest_ifaces(uci), (s) => s.ssid == g.ssid || s.key == g.key)))
				return { error: 'invalid' };

			function save() {
				let fresh = cursor();
				for (let name in main_ifaces(fresh)) {
					fresh.set('wireless', name, 'ssid', g.ssid);
					fresh.set('wireless', name, 'key', g.key);
				}
				let radios = [];
				fresh.foreach('wireless', 'wifi-device', (s) => { push(radios, s['.name']); });
				for (let radio in radios)
					fresh.set('wireless', radio, 'country', g.country);
				apply_roaming(fresh, g);
				fresh.commit('wireless');
				reload_wifi_later();
				return { ok: true };
			}

			// Das WLAN-Passwort darf nicht das Admin-Passwort sein. Asynchron, weil "session"
			// zu rpcd selbst gehört.
			let pending = bus.defer('session', 'login', { username: 'root', password: g.key, timeout: 5 },
				function(status, check) {
					if (check?.ubus_rpc_session) {
						bus.defer('session', 'destroy', { ubus_rpc_session: check.ubus_rpc_session });
						return req.reply({ error: 'invalid' });
					}
					req.reply(save());
				});
			return pending ?? { error: 'backend' };
		}
	}
};

return { 'tppeak.mesh': methods };
