#!/usr/bin/env ucode
// ubus-Objekt "tppeak.devices". Quellen: DHCP-Leases (Router), ARP-Tabelle (beide Modi).
// UNGETESTET. Im AP-Modus sieht die ARP-Tabelle nur Geräte, die mit dem AP selbst sprechen;
// WLAN-Clients (hostapd get_clients) sind noch nachzurüsten.
'use strict';

import { cursor } from 'uci';
import { readfile } from 'fs';
import * as v from 'tppeak.validate';

function lines(path) {
	return split(readfile(path) ?? '', '\n');
}

function entry(found, mac) {
	return found[mac] ??= { mac, ip: '', hostname: '', online: false, alias: '', category: 'none', policy: 'none' };
}

function collect() {
	let found = {};

	for (let line in lines('/tmp/dhcp.leases')) {
		let f = split(line, ' ');
		let mac = lc(f[1] ?? '');
		if (!v.mac(mac))
			continue;
		let d = entry(found, mac);
		d.ip = f[2];
		d.hostname = f[3] == '*' ? '' : f[3];
	}

	for (let line in lines('/proc/net/arp')) {
		let f = split(line, /[ \t]+/);
		let mac = lc(f[3] ?? '');
		// Flag 0x2 = Eintrag vollständig; nur br-lan, damit die WAN-Seite fehlt.
		if (!v.mac(mac) || f[2] != '0x2' || f[5] != 'br-lan')
			continue;
		let d = entry(found, mac);
		d.ip = f[0];
		d.online = true;
	}

	cursor().foreach('tppeak', 'device', (s) => {
		if (!v.mac(s.mac))
			return;
		let d = entry(found, s.mac);
		d.alias = s.alias ?? '';
		d.category = s.category ?? 'none';
		d.policy = s.policy ?? 'none';
	});

	return values(found);
}

const methods = {
	list: {
		call: function() { return { devices: collect() }; }
	},
	set: {
		args: { mac: '', alias: '', category: '', policy: '' },
		call: function(req) {
			let a = req.args;
			if (!v.mac(a.mac) || !v.alias(a.alias) || !v.category(a.category) || !v.policy(a.policy))
				return { error: 'invalid' };
			let uci = cursor();
			let id = 'dev_' + replace(a.mac, /:/g, '');
			uci.set('tppeak', id, 'device');
			for (let key in [ 'mac', 'alias', 'category', 'policy' ])
				uci.set('tppeak', id, key, a[key]);
			uci.commit('tppeak');
			return { ok: true };
		}
	}
};

return { 'tppeak.devices': methods };
