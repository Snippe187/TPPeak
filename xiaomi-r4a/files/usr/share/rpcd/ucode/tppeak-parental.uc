#!/usr/bin/env ucode
// ubus-Objekt "tppeak.parental": Kindersicherung (Profile, Webseiten-Sperren, Internet-Pause nach Zeitplan).
// Nur im Router-Modus.
'use strict';

import { cursor } from 'uci';
import * as v from 'tppeak.validate';
import * as clock from 'tppeak.clock';
import * as parental from 'tppeak.parental';

function mode(uci) {
	return uci.get('tppeak', 'main', 'mode') ?? 'router';
}

function configured(uci) {
	return uci.get('tppeak', 'main', 'configured') == '1';
}

function save_and_reload(uci) {
	parental.apply(uci);
	for (let config in [ 'firewall', 'dhcp', 'tppeak' ])
		uci.commit(config);
	// Firewall zuerst: Mengen und Regeln müssen stehen, bevor dnsmasq Adressen einträgt
	system('(sleep 1; /etc/init.d/firewall reload; /etc/init.d/dnsmasq restart) >/dev/null 2>&1 &');   // feste Zeichenkette
}

function id_ok(uci, id) {
	return type(id) == 'string' && !!match(id, /^profile_[1-9][0-9]?$/) && uci.get('tppeak', id) == 'profile';
}

function next_id(uci) {
	let used = {};
	for (let id in parental.profile_ids(uci))
		used[id] = true;
	for (let n = 1; n <= parental.MAX_PROFILES; n++)
		if (!used[`profile_${n}`])
			return `profile_${n}`;
	return null;
}

// Gerät darf nur in einem Profil sein
function mac_taken(uci, id, macs) {
	for (let p in parental.profiles(uci))
		if (p.id != id && length(filter(p.macs, (m) => m in macs)))
			return true;
	return false;
}

const methods = {
	get: {
		call: function() {
			let uci = cursor(), now = clock.now();
			return {
				mode: mode(uci), sites_supported: parental.installed(), profiles: parental.profiles(uci),
				categories: map(keys(parental.CATEGORIES), (id) => ({ id, domains: parental.CATEGORIES[id] })),
				time: now?.text ?? '', time_synced: clock.synced(),
				max_profiles: parental.MAX_PROFILES, max_macs: parental.MAX_MACS, max_domains: parental.MAX_DOMAINS, max_windows: parental.MAX_WINDOWS
			};
		}
	},

	// Profil anlegen (id leer) oder ändern
	set_profile: {
		args: { id: '', name: '', enabled: false, adult: '', macs: [], categories: [], domains: [], pause: [] },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (!configured(uci))
				return { error: 'invalid' };
			let p = parental.check_profile(a);
			if (!p)
				return { error: 'invalid' };
			if (mode(uci) != 'router')
				return { error: 'router_only' };
			let id = a.id;
			if (id == '') {
				id = next_id(uci);
				if (!id)
					return { error: 'invalid' };
			}
			else if (!id_ok(uci, id))
				return { error: 'invalid' };
			if (mac_taken(uci, id, p.macs))
				return { error: 'mac_taken' };
			if ((length(p.categories) || length(p.domains)) && !parental.installed())
				return { error: 'not_installed' };

			uci.set('tppeak', id, 'profile');
			uci.set('tppeak', id, 'name', p.name);
			uci.set('tppeak', id, 'enabled', p.enabled ? '1' : '0');
			if (p.adult != '')
				uci.set('tppeak', id, 'adult', p.adult);
			else
				uci.delete('tppeak', id, 'adult');
			for (let key, value in { mac: p.macs, category: p.categories, domain: p.domains, pause: p.pause }) {
				if (length(value))
					uci.set('tppeak', id, key, value);
				else
					uci.delete('tppeak', id, key);
			}
			// Zustand sofort passend zum Zeitplan setzen, falls die Uhr stimmt
			if (clock.synced()) {
				let now = clock.now();
				if (now)
					parental.step(uci, now.day, now.minute);
			}
			else if (!length(p.pause) || !p.enabled)
				uci.set('tppeak', id, 'paused', '0');
			save_and_reload(uci);
			return { ok: true, id };
		}
	},

	delete_profile: {
		args: { id: '' },
		call: function(req) {
			let uci = cursor();
			if (!configured(uci) || !id_ok(uci, req.args.id))
				return { error: 'invalid' };
			uci.delete('tppeak', req.args.id);
			save_and_reload(uci);
			return { ok: true };
		}
	},

	// Von Hand pausieren oder die Pause beenden (zusätzlich zum Zeitplan)
	set_pause: {
		args: { id: '', paused: false },
		call: function(req) {
			let uci = cursor();
			if (!configured(uci) || !id_ok(uci, req.args.id) || type(req.args.paused) != 'bool')
				return { error: 'invalid' };
			if (mode(uci) != 'router')
				return { error: 'router_only' };
			uci.set('tppeak', req.args.id, 'manual', req.args.paused ? '1' : '0');
			save_and_reload(uci);
			return { ok: true };
		}
	},

	// Wird jede Minute von cron aufgerufen. Ohne bestätigte Uhrzeit passiert nichts.
	tick: {
		call: function() {
			if (!clock.synced())
				return { changed: false };
			let uci = cursor(), now = clock.now();
			if (!now || mode(uci) != 'router' || !parental.step(uci, now.day, now.minute))
				return { changed: false };
			save_and_reload(uci);
			return { changed: true };
		}
	}
};

return { 'tppeak.parental': methods };
