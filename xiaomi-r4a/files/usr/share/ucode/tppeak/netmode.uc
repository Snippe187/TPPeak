// Umschalten Router <-> Access Point. Ändert nur uci; wirksam nach Neustart.
// Nur im Container getestet. Portnamen (wan, br-lan) vor dem ersten Einsatz am Gerät prüfen.

import * as guestnet from 'tppeak.guestnet';
import * as enforce from 'tppeak.enforce';
import * as qos from 'tppeak.qos';
import * as wireguard from 'tppeak.wireguard';

const ROUTER_SERVICES = [ 'dnsmasq', 'odhcpd', 'firewall' ];

function bridge_section(uci) {
	let found = null;
	uci.foreach('network', 'device', (s) => { if (s.name == 'br-lan') found = s['.name']; });
	return found;
}

export function apply(uci, mode) {
	let bridge = bridge_section(uci);
	if (!bridge)
		return false;

	let ports = filter(uci.get('network', bridge, 'ports') ?? [], (p) => p != 'wan');

	if (mode == 'ap') {
		push(ports, 'wan');
		uci.delete('network', 'wan');
		uci.delete('network', 'wan6');
		uci.set('network', 'lan', 'proto', 'dhcp');
		uci.delete('network', 'lan', 'ipaddr');
		uci.delete('network', 'lan', 'netmask');
		uci.delete('network', 'lan', 'ip6assign');
		uci.set('dhcp', 'lan', 'ignore', '1');
	}
	else {
		uci.set('network', 'wan', 'interface');
		uci.set('network', 'wan', 'device', 'wan');
		uci.set('network', 'wan', 'proto', 'dhcp');
		uci.set('network', 'wan6', 'interface');
		uci.set('network', 'wan6', 'device', 'wan');
		uci.set('network', 'wan6', 'proto', 'dhcpv6');
		uci.set('network', 'lan', 'proto', 'static');
		uci.set('network', 'lan', 'ipaddr', '192.168.1.1');
		uci.set('network', 'lan', 'netmask', '255.255.255.0');
		uci.set('network', 'lan', 'ip6assign', '60');
		uci.delete('dhcp', 'lan', 'ignore');
	}

	// Die Gastnetz-Regeln hängen von der Betriebsart ab: nach dem Wechsel neu einschalten
	guestnet.disable(uci);

	uci.set('network', bridge, 'ports', ports);
	uci.set('tppeak', 'main', 'mode', mode);
	enforce.apply(uci);
	qos.apply(uci);
	wireguard.apply(uci);
	return true;
};

// Erst nach erfolgreichem Speichern aufrufen. Ein Gastnetz im AP-Modus braucht Firewall (Trennung,
// NAT) und dnsmasq (DHCP nur für Gäste, dhcp.lan bleibt ignoriert). odhcpd bleibt dort aus.
export function set_services(mode, guest_active) {
	for (let service in ROUTER_SERVICES) {
		let wanted = mode != 'ap' || (guest_active && service != 'odhcpd');
		system([ `/etc/init.d/${service}`, wanted ? 'enable' : 'disable' ]);
	}
};
