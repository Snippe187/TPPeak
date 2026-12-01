#!/usr/bin/env ucode
// ubus-Objekt "tppeak.system": Geräteinfo, Hostname, Neustart, Werkseinstellung, Systemprotokoll.
// Admin-Passwort ändern und Betriebsart wechseln stehen in "tppeak" (set_admin_password, set_mode).
'use strict';

import { cursor } from 'uci';
import { connect } from 'ubus';
import { readfile, popen } from 'fs';
import * as v from 'tppeak.validate';
import { reboot_later } from 'tppeak.system';

const bus = connect();
const LOG_LINES = 100;
const LOG_MAX = 20000;

function configured(uci) {
	return uci.get('tppeak', 'main', 'configured') == '1';
}

function system_section(uci) {
	let found = null;
	uci.foreach('system', 'system', (s) => { found ??= s['.name']; });
	return found;
}

// Belegung des beschreibbaren Flash-Bereichs in KiB (aus "df"), sonst null
function flash() {
	let p = popen('df -k /overlay 2>/dev/null', 'r');   // feste Zeichenkette
	if (!p)
		return null;
	let lines = split(trim(p.read('all') ?? ''), '\n');
	p.close();
	let f = length(lines) > 1 ? split(trim(lines[length(lines) - 1]), /[ \t]+/) : [];
	return length(f) >= 4 && match(f[1], /^[0-9]+$/) && match(f[3], /^[0-9]+$/) ? { total: +f[1], free: +f[3] } : null;
}

const methods = {
	get: {
		call: function() {
			let uci = cursor();
			let board = bus.call('system', 'board', {}) ?? {};
			return {
				hostname: uci.get('system', system_section(uci), 'hostname') ?? '',
				model: board.model ?? '', release: board.release?.description ?? '', kernel: board.kernel ?? '',
				version: trim(readfile('/usr/share/tppeak/VERSION') ?? 'dev'), mode: uci.get('tppeak', 'main', 'mode') ?? 'router',
				flash: flash()
			};
		}
	},

	set_hostname: {
		args: { hostname: '' },
		call: function(req) {
			let uci = cursor(), name = req.args.hostname, section = system_section(uci);
			if (!configured(uci) || !section || !v.hostname(name))
				return { error: 'invalid' };
			uci.set('system', section, 'hostname', name);
			uci.commit('system');
			system('(/etc/init.d/system reload >/dev/null 2>&1 &)');   // feste Zeichenkette
			return { ok: true };
		}
	},

	reboot: {
		call: function() {
			reboot_later();
			return { ok: true };
		}
	},

	// Löscht alle Einstellungen (Rückkehr zum Auslieferungszustand des Images, danach startet der Assistent).
	// Verlangt das Admin-Passwort. Der Aufruf an "session" (gehört zu rpcd selbst) muss asynchron laufen.
	factory_reset: {
		args: { password: '' },
		call: function(req) {
			let password = req.args.password;
			if (type(password) != 'string' || password == '' || !configured(cursor()))
				return { error: 'invalid' };
			let pending = bus.defer('session', 'login', { username: 'root', password, timeout: 5 },
				function(status, check) {
					if (!check?.ubus_rpc_session)
						return req.reply({ error: 'auth' });
					bus.defer('session', 'destroy', { ubus_rpc_session: check.ubus_rpc_session });
					system('(sleep 3; firstboot -y >/dev/null 2>&1; reboot) >/dev/null 2>&1 &');   // feste Zeichenkette
					req.reply({ ok: true });
				});
			return pending ?? { error: 'backend' };
		}
	},

	// Letzte Zeilen des Systemprotokolls. Kann Adressen und Gerätenamen enthalten: nur mit Anmeldung.
	log: {
		call: function() {
			let p = popen(`logread -l ${LOG_LINES} 2>/dev/null`, 'r');   // feste Zeichenkette
			let text = p ? (p.read('all') ?? '') : '';
			p?.close();
			if (length(text) > LOG_MAX)
				text = substr(text, length(text) - LOG_MAX);
			return { lines: filter(split(text, '\n'), (l) => length(l)) };
		}
	}
};

return { 'tppeak.system': methods };
