// Setzt Blacklist und Whitelist in uci um. Ändert nur den übergebenen Cursor; speichern und
// neu laden macht der Aufrufer. Nach jeder Änderung an Geräten, WLAN-Schnittstellen oder der
// Betriebsart aufrufen.
//
// Blacklist: WLAN-Sperre (beide Betriebsarten); im Router-Modus zusätzlich keine Weiterleitung ins WAN.
// Whitelist-Zwang (tppeak.main.wifi_allowlist): ins Haupt-WLAN dürfen nur Whitelist-Geräte.
// Kabelgeräte im Access-Point-Modus lassen sich so nicht sperren. Wer seine MAC-Adresse ändert,
// umgeht beide Listen.

const RULE_PREFIX = 'tppeak_block_';

export function lists(uci) {
	let result = { block: [], allow: [] };
	uci.foreach('tppeak', 'device', (s) => {
		if (s.policy == 'block' || s.policy == 'allow')
			push(result[s.policy], s.mac);
	});
	return result;
};

function wifi_filter(uci, devices) {
	let allow_only = uci.get('tppeak', 'main', 'wifi_allowlist') == '1' && length(devices.allow) > 0;
	let ifaces = [];
	uci.foreach('wireless', 'wifi-iface', (s) => { push(ifaces, s['.name']); });
	for (let name in ifaces) {
		let guest = index(name, 'guest_') == 0;
		let filter_mode = (allow_only && !guest) ? 'allow' : (length(devices.block) ? 'deny' : null);
		if (!filter_mode) {
			uci.delete('wireless', name, 'macfilter');
			uci.delete('wireless', name, 'maclist');
			continue;
		}
		uci.set('wireless', name, 'macfilter', filter_mode);
		uci.set('wireless', name, 'maclist', filter_mode == 'allow' ? devices.allow : devices.block);
	}
}

function firewall_rules(uci, devices) {
	let old = [];
	uci.foreach('firewall', 'rule', (s) => { if (index(s['.name'], RULE_PREFIX) == 0) push(old, s['.name']); });
	for (let name in old)
		uci.delete('firewall', name);
	if (uci.get('tppeak', 'main', 'mode') != 'router')
		return;
	for (let mac in devices.block) {
		let name = RULE_PREFIX + replace(mac, /:/g, '');
		uci.set('firewall', name, 'rule');
		for (let key, value in { name: 'TPPeak-Block', src: '*', dest: 'wan', src_mac: mac, proto: 'all', target: 'REJECT' })
			uci.set('firewall', name, key, value);
	}
}

export function apply(uci) {
	let devices = lists(uci);
	wifi_filter(uci, devices);
	firewall_rules(uci, devices);
};
