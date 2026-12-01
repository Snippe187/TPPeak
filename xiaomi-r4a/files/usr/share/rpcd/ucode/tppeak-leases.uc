#!/usr/bin/env ucode
// ubus-Objekt "tppeak.leases": feste IP-Adressen als dnsmasq-Hosteinträge. Nur im Router-Modus,
// denn im AP-Modus vergibt der vorgeschaltete Router die Adressen. Die Liste startet leer.
'use strict';

import { cursor } from 'uci';
import * as v from 'tppeak.validate';

const PREFIX = 'tppeak_lease_';

function id(mac) {
	return PREFIX + replace(mac, /:/g, '');
}

function lan_network(uci) {
	let address = v.ipv4(uci.get('network', 'lan', 'ipaddr'));
	let mask = v.ipv4(uci.get('network', 'lan', 'netmask'));
	if (address == null || mask == null)
		return null;
	let network = address & mask;
	return { address, mask, network, broadcast: network | (~mask & 0xFFFFFFFF) };
}

function leases(uci) {
	let list = [];
	uci.foreach('dhcp', 'host', (s) => {
		if (index(s['.name'], PREFIX) == 0)
			push(list, { mac: s.mac ?? '', ip: s.ip ?? '', name: s.name ?? '' });
	});
	return list;
}

// dnsmasq neu laden; verzögert, damit die Antwort sicher ankommt
function reload_later() {
	system('(sleep 1; /etc/init.d/dnsmasq reload) >/dev/null 2>&1 &');
}

const methods = {
	list: {
		call: function() {
			let uci = cursor();
			return {
				mode: uci.get('tppeak', 'main', 'mode') ?? 'router',
				router: uci.get('network', 'lan', 'ipaddr') ?? '',
				netmask: uci.get('network', 'lan', 'netmask') ?? '',
				leases: leases(uci)
			};
		}
	},
	set: {
		args: { mac: '', ip: '', name: '' },
		call: function(req) {
			let a = req.args, uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || !v.mac(a.mac) || !v.lease_name(a.name))
				return { error: 'invalid' };
			if (uci.get('tppeak', 'main', 'mode') != 'router')
				return { error: 'router_only' };

			let ip = v.ipv4(a.ip), net = lan_network(uci);
			if (ip == null)
				return { error: 'invalid' };
			if (!net || (ip & net.mask) != net.network)
				return { error: 'ip_outside' };
			if (ip == net.network || ip == net.broadcast || ip == net.address)
				return { error: 'ip_reserved' };
			// Jede Adresse nur einmal; dieselbe MAC darf ihre eigene ändern
			if (length(filter(leases(uci), (l) => l.mac != a.mac && v.ipv4(l.ip) == ip)))
				return { error: 'ip_taken' };

			let name = id(a.mac);
			uci.set('dhcp', name, 'host');
			uci.set('dhcp', name, 'mac', a.mac);
			uci.set('dhcp', name, 'ip', a.ip);
			if (a.name != '')
				uci.set('dhcp', name, 'name', a.name);
			else
				uci.delete('dhcp', name, 'name');
			uci.commit('dhcp');
			reload_later();
			return { ok: true };
		}
	},
	delete: {
		args: { mac: '' },
		call: function(req) {
			let uci = cursor();
			if (!v.mac(req.args.mac))
				return { error: 'invalid' };
			uci.delete('dhcp', id(req.args.mac));
			uci.commit('dhcp');
			reload_later();
			return { ok: true };
		}
	}
};

return { 'tppeak.leases': methods };
