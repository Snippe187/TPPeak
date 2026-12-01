#!/usr/bin/env ucode
// ubus-Objekt "tppeak.adblock": Werbeblocker einstellen, Listen aktualisieren, Stand abfragen.
'use strict';

import { cursor } from 'uci';
import { access, stat } from 'fs';
import * as adblock from 'tppeak.adblock';

const SCRIPT = '/usr/libexec/tppeak/adblock-update.uc';
const PRESETS = [ { id: 'stevenblack', url: 'https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts', entries: 80000 } ];

function configured(uci) {
	return uci.get('tppeak', 'main', 'configured') == '1';
}

// Das Laden läuft als eigener Prozess im Hintergrund; hier wird nur gestartet.
function start(mode) {
	system(`(ucode ${SCRIPT} ${mode} >/dev/null 2>&1 &)`);   // mode ist 'fetch' oder 'build', nie Nutzereingabe
}

function running() {
	let info = stat(adblock.RUNNING);
	return !!info && time() - info.mtime < 600;
}

// Trägt die Blockliste in dnsmasq ein oder entfernt sie.
function dnsmasq_hosts(uci, enabled) {
	let section = null;
	uci.foreach('dhcp', 'dnsmasq', (s) => { section ??= s['.name']; });
	if (!section)
		return false;
	let list = filter(uci.get('dhcp', section, 'addnhosts') ?? [], (p) => p != adblock.HOSTS);
	if (enabled)
		push(list, adblock.HOSTS);
	if (length(list))
		uci.set('dhcp', section, 'addnhosts', list);
	else
		uci.delete('dhcp', section, 'addnhosts');
	return true;
}

const methods = {
	get: {
		call: function() {
			let uci = cursor(), status = adblock.read_status();
			return {
				enabled: uci.get('tppeak', 'adblock', 'enabled') == '1',
				sources: uci.get('tppeak', 'adblock', 'source') ?? [],
				own: uci.get('tppeak', 'adblock', 'own') ?? [],
				allow: uci.get('tppeak', 'adblock', 'allow') ?? [],
				count: status.count ?? 0, updated: status.updated ?? 0, error: status.error ?? null,
				running: running(), mode: uci.get('tppeak', 'main', 'mode') ?? 'router',
				presets: PRESETS, max_sources: adblock.MAX_SOURCES, max_names: adblock.MAX_NAMES
			};
		}
	},

	set: {
		args: { enabled: false, sources: [], own: [], allow: [] },
		call: function(req) {
			let a = req.args, uci = cursor();
			let own = adblock.clean_names(a.own), allow = adblock.clean_names(a.allow);
			if (!configured(uci) || type(a.enabled) != 'bool' || !own || !allow || type(a.sources) != 'array' ||
			    length(a.sources) > adblock.MAX_SOURCES || length(filter(a.sources, (u) => !adblock.valid_url(u))) ||
			    (a.enabled && !length(a.sources) && !length(own)))
				return { error: 'invalid' };

			let was = uci.get('tppeak', 'adblock', 'enabled') == '1';
			let before = [ ...(uci.get('tppeak', 'adblock', 'source') ?? []) ];
			uci.set('tppeak', 'adblock', 'adblock');
			uci.set('tppeak', 'adblock', 'enabled', a.enabled ? '1' : '0');
			for (let key, value in { source: a.sources, own, allow }) {
				if (length(value))
					uci.set('tppeak', 'adblock', key, value);
				else
					uci.delete('tppeak', 'adblock', key);
			}
			dnsmasq_hosts(uci, a.enabled);
			if (a.enabled && !access(adblock.HOSTS))
				adblock.write_hosts('');
			uci.commit('tppeak');
			uci.commit('dhcp');

			if (!a.enabled) {
				adblock.write_hosts('');
				system('(/etc/init.d/dnsmasq reload) >/dev/null 2>&1 &');
			}
			else
				// Neue Quellen oder neu eingeschaltet: laden. Sonst genügt ein Neubau aus dem Zwischenspeicher.
				start(!was || join('\n', before) != join('\n', a.sources) || !access(adblock.RAW) ? 'fetch' : 'build');
			return { ok: true };
		}
	},

	update: {
		call: function() {
			let uci = cursor();
			if (uci.get('tppeak', 'adblock', 'enabled') != '1')
				return { error: 'invalid' };
			start('fetch');
			return { ok: true };
		}
	}
};

return { 'tppeak.adblock': methods };
