// Geräteerkennung, gemeinsam genutzt von "Geräte" und "Sicherheit".
// Quellen: DHCP-Leases (Router), ARP-Tabelle, WLAN-Clients (hostapd).
// Im AP-Modus erscheinen Kabelgeräte nur, wenn sie mit dem AP selbst sprechen.
import { cursor } from 'uci';
import { readfile } from 'fs';
import { connect } from 'ubus';
import * as v from 'tppeak.validate';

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

export function collect() {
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
};
