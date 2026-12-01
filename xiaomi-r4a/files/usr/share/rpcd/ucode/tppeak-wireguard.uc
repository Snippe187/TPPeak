#!/usr/bin/env ucode
// ubus-Objekt "tppeak.wireguard": Fernzugriff per WireGuard (VPN-Server). Nur im Router-Modus.
'use strict';

import { cursor } from 'uci';
import { access } from 'fs';
import * as wg from 'tppeak.wireguard';

function mode(uci) {
	return uci.get('tppeak', 'main', 'mode') ?? 'router';
}

function configured(uci) {
	return uci.get('tppeak', 'main', 'configured') == '1';
}

function installed() {
	return !!access('/usr/bin/wg');
}

function save_and_reload(uci) {
	wg.apply(uci);
	for (let config in [ 'network', 'firewall', 'tppeak' ])
		uci.commit(config);
	system('(sleep 1; /etc/init.d/network reload; /etc/init.d/firewall reload) >/dev/null 2>&1 &');   // feste Zeichenkette
}

const methods = {
	get: {
		call: function() {
			let uci = cursor(), s = wg.settings(uci), state = wg.status();
			return {
				mode: mode(uci), installed: installed(), enabled: s.enabled, port: s.port, endpoint: s.endpoint, mgmt: s.mgmt,
				public_key: s.private_key ? wg.pubkey(s.private_key) : '', lan: wg.lan_cidr(uci), subnet: `${wg.SUBNET_PREFIX}0/24`,
				max_peers: wg.MAX_PEERS,
				// Private Schlüssel und PSK verlassen das Gerät nie über diese Abfrage
				peers: map(wg.peers(uci), (p) => ({ id: p.id, name: p.name, ip: p.ip, full: p.full, public_key: p.public_key, ...(state[p.public_key] ?? { handshake: 0, rx: 0, tx: 0 }) }))
			};
		}
	},

	set: {
		args: { enabled: false, port: 51820, endpoint: '', mgmt: false },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (!configured(uci) || type(a.enabled) != 'bool' || type(a.mgmt) != 'bool' || type(a.port) != 'int' || a.port < 1 || a.port > 65535 ||
			    (a.endpoint != '' && !wg.endpoint_ok(a.endpoint)) || (a.enabled && a.endpoint == ''))
				return { error: 'invalid' };
			if (a.enabled && mode(uci) != 'router')
				return { error: 'router_only' };
			if (a.enabled && !installed())
				return { error: 'not_installed' };
			if (a.enabled && wg.subnet_clash(uci))
				return { error: 'subnet_clash' };

			uci.set('tppeak', 'wireguard', 'wireguard');
			// Den Server-Schlüssel einmal erzeugen und behalten, damit Clients gültig bleiben
			if (a.enabled && !wg.key_ok(uci.get('tppeak', 'wireguard', 'private_key') ?? '')) {
				let key = wg.genkey();
				if (!wg.key_ok(key))
					return { error: 'backend' };
				uci.set('tppeak', 'wireguard', 'private_key', key);
			}
			uci.set('tppeak', 'wireguard', 'enabled', a.enabled ? '1' : '0');
			uci.set('tppeak', 'wireguard', 'port', '' + a.port);
			uci.set('tppeak', 'wireguard', 'endpoint', a.endpoint);
			uci.set('tppeak', 'wireguard', 'mgmt', a.mgmt ? '1' : '0');
			save_and_reload(uci);
			return { ok: true };
		}
	},

	// Legt eine Gegenstelle an. Die Antwort enthält die Client-Konfiguration mit dem privaten Schlüssel
	// EINMALIG; gespeichert wird er nicht.
	add_peer: {
		args: { name: '', full: false },
		call: function(req) {
			let a = req.args, uci = cursor(), s = wg.settings(uci);
			if (!configured(uci) || !wg.peer_name_ok(a.name) || type(a.full) != 'bool')
				return { error: 'invalid' };
			if (!s.enabled || mode(uci) != 'router')
				return { error: 'router_only' };
			let list = wg.peers(uci), ip = wg.next_ip(list);
			if (length(list) >= wg.MAX_PEERS || !ip)
				return { error: 'invalid' };

			let private_key = wg.genkey(), psk = wg.genpsk(), public_key = wg.pubkey(private_key);
			if (!wg.key_ok(private_key) || !wg.key_ok(psk) || !wg.key_ok(public_key))
				return { error: 'backend' };

			let n = 1, ids = {};
			for (let p in list)
				ids[p.id] = true;
			while (ids[`peer_${n}`])
				n++;
			let id = `peer_${n}`;
			uci.set('tppeak', id, 'wgpeer');
			for (let key, value in { name: a.name, public_key, psk, ip, full: a.full ? '1' : '0' })
				uci.set('tppeak', id, key, value);
			let config = wg.client_config(uci, { ip }, private_key, psk, a.full);
			save_and_reload(uci);
			return { ok: true, id, config };
		}
	},

	remove_peer: {
		args: { id: '' },
		call: function(req) {
			let uci = cursor(), id = req.args.id;
			if (!configured(uci) || type(id) != 'string' || uci.get('tppeak', id) != 'wgpeer')
				return { error: 'invalid' };
			uci.delete('tppeak', id);
			save_and_reload(uci);
			return { ok: true };
		}
	}
};

return { 'tppeak.wireguard': methods };
