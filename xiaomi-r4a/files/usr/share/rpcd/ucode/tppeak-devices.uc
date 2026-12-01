#!/usr/bin/env ucode
// ubus-Objekt "tppeak.devices". Quellen: DHCP-Leases (Router), ARP-Tabelle, WLAN-Clients (hostapd).
// Im AP-Modus erscheinen Kabelgeräte nur, wenn sie mit dem AP selbst sprechen.
'use strict';

import { cursor } from 'uci';
import { readfile } from 'fs';
import { connect } from 'ubus';
import * as v from 'tppeak.validate';
import * as enforce from 'tppeak.enforce';
import * as history from 'tppeak.history';
import * as guestnet from 'tppeak.guestnet';

const bus = connect();

function lines(path) {
	return split(readfile(path) ?? '', '\n');
}

function entry(found, mac) {
	return found[mac] ??= { mac, ip: '', hostname: '', online: false, link: '', guest: false, alias: '', category: 'none', policy: 'none' };
}

// hostapd ist ein eigener Prozess, ein direkter Aufruf blockiert rpcd daher nicht an sich selbst.
// Auf echter Hardware zu prüfen: Objektnamen "hostapd.*" und Antwortformat.
function wifi_clients(found) {
	for (let object in bus.list() ?? []) {
		if (index(object, 'hostapd.') != 0)
			continue;
		let reply = bus.call(object, 'get_clients', {});
		for (let address, client in reply?.clients ?? {}) {
			let mac = lc(address);
			if (!v.mac(mac))
				continue;
			let d = entry(found, mac);
			d.online = true;
			d.link = (reply.freq ?? 0) >= 4900 ? '5g' : '2g';
		}
	}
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

	wifi_clients(found);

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

function allowlist_active(uci) {
	return uci.get('tppeak', 'main', 'wifi_allowlist') == '1';
}

// Speichert alles und lädt WLAN und Firewall verzögert neu, damit die Antwort noch ankommt.
function commit_and_reload(uci) {
	enforce.apply(uci);
	for (let config in [ 'firewall', 'wireless', 'tppeak' ])
		uci.commit(config);
	system('(sleep 2; /etc/init.d/firewall reload; wifi reload) >/dev/null 2>&1 &');
}

const methods = {
	list: {
		call: function() {
			let devices = collect(), seen = history.record(devices, time()), uci = cursor();
			for (let d in devices) {
				let past = seen[d.mac];
				d.first_seen = past?.first ?? 0;
				d.last_seen = past ? past.periods[length(past.periods) - 1][1] : 0;
				d.guest = index(d.ip, guestnet.SUBNET_PREFIX) == 0;
			}
			return { devices, allowlist_only: allowlist_active(uci), mode: uci.get('tppeak', 'main', 'mode') ?? 'router' };
		}
	},

	// Für cron: Anwesenheit festhalten, ohne die Liste zurückzugeben.
	sample: {
		call: function() {
			history.record(collect(), time());
			return { ok: true };
		}
	},

	history: {
		args: { mac: '' },
		call: function(req) {
			if (!v.mac(req.args.mac))
				return { error: 'invalid' };
			let past = history.load()[req.args.mac];
			return { now: time(), first: past?.first ?? 0, periods: past?.periods ?? [] };
		}
	},

	set: {
		args: { mac: '', alias: '', category: '', policy: '' },
		call: function(req) {
			let a = req.args;
			if (!v.mac(a.mac) || !v.alias(a.alias) || !v.category(a.category) || !v.policy(a.policy))
				return { error: 'invalid' };
			let uci = cursor();
			let id = 'dev_' + replace(a.mac, /:/g, '');
			let before = uci.get('tppeak', id, 'policy') ?? 'none';
			uci.set('tppeak', id, 'device');
			for (let key in [ 'mac', 'alias', 'category', 'policy' ])
				uci.set('tppeak', id, key, a[key]);

			// Beim erzwungenen Whitelist-Betrieb muss mindestens ein Gerät erlaubt bleiben.
			if (allowlist_active(uci) && !length(enforce.lists(uci).allow))
				return { error: 'last_allowed' };

			// Nur Name oder Kategorie geändert: kein WLAN-Neustart
			if (before == a.policy)
				uci.commit('tppeak');
			else
				commit_and_reload(uci);
			return { ok: true };
		}
	},

	set_allowlist: {
		args: { enabled: false },
		call: function(req) {
			let uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(req.args.enabled) != 'bool')
				return { error: 'invalid' };
			if (req.args.enabled && !length(enforce.lists(uci).allow))
				return { error: 'allow_empty' };
			uci.set('tppeak', 'main', 'wifi_allowlist', req.args.enabled ? '1' : '0');
			commit_and_reload(uci);
			return { ok: true };
		}
	}
};

return { 'tppeak.devices': methods };
