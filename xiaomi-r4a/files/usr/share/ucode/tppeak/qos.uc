// Priorisierung (QoS) im Router-Modus: sqm-scripts mit cake am WAN-Port begrenzt die Bandbreite und
// verteilt sie gleichmäßig auf die Geräte (dual-srchost/dual-dsthost). Je Gerät lässt sich der
// UPLOAD bevorzugen oder zurückstellen: fw4 setzt dafür das DSCP-Feld der Pakete des Geräts, cake
// sortiert damit in die Klassen Voice (EF), Best Effort und Bulk (CS1).
// Der Download lässt sich so NICHT je Gerät priorisieren (nur gleichmäßig verteilen): die Pakete
// kommen schon vor der Markierung an.
//
// Im Access-Point-Modus ist das Gerät nicht das Gateway; dort wird alles abgeschaltet.
import { access } from 'fs';

export const RULE_PREFIX = 'tppeak_qos_';

// Anwendungsprofile: Erkennung NUR über Protokoll und Zielport beim Hochladen. Viele Programme nutzen wechselnde oder
// verschlüsselte Ports und werden so nicht erkannt; die Listen sind eine grobe Näherung, keine Verkehrsanalyse.
// Die Reihenfolge ist fest: bei überlappenden Ports gilt das spätere Profil, ein Geräte-Vorrang gilt vor allen Profilen.
export const APPS = {
	calls: { proto: [ 'udp' ], ports: [ '3478-3481', '5060-5061', '8801-8810', '19302-19309' ] },
	games: { proto: [ 'udp' ], ports: [ '3074', '4380', '27015-27030' ] },
	filesharing: { proto: [ 'tcp', 'udp' ], ports: [ '6881-6889' ] }
};
const DSCP = { high: 'EF', low: 'CS1' };
const INIT = '/etc/init.d/sqm';

export function installed() {
	return !!access(INIT);
};

export function priorities(uci) {
	let list = [];
	uci.foreach('tppeak', 'device', (s) => {
		if (s.priority in [ 'high', 'low' ])
			push(list, { mac: s.mac, priority: s.priority });
	});
	return list;
};

// Gewählter Vorrang je Anwendung: off, high oder low
export function apps(uci) {
	let list = [];
	for (let id in keys(APPS)) {
		let p = uci.get('tppeak', 'qos', `app_${id}`);
		push(list, { id, proto: APPS[id].proto, ports: APPS[id].ports, priority: p in [ 'high', 'low' ] ? p : 'off' });
	}
	return list;
};

export function settings(uci) {
	return {
		enabled: uci.get('tppeak', 'qos', 'enabled') == '1',
		down: +(uci.get('tppeak', 'qos', 'down') ?? 0),
		up: +(uci.get('tppeak', 'qos', 'up') ?? 0)
	};
};

// Hardware- und Software-Flow-Offloading umgehen die Warteschlange. Beim Einschalten ausschalten und
// den vorherigen Zustand merken; beim Ausschalten wiederherstellen.
function offload(uci, active) {
	let defaults = null;
	uci.foreach('firewall', 'defaults', (s) => { defaults ??= s['.name']; });
	if (!defaults)
		return;
	if (active) {
		let soft = uci.get('firewall', defaults, 'flow_offloading'), hard = uci.get('firewall', defaults, 'flow_offloading_hw');
		if (soft == '1' || hard == '1') {
			uci.set('tppeak', 'qos', 'restore_soft', soft ?? '0');
			uci.set('tppeak', 'qos', 'restore_hard', hard ?? '0');
			uci.set('firewall', defaults, 'flow_offloading', '0');
			uci.set('firewall', defaults, 'flow_offloading_hw', '0');
		}
	}
	else if (uci.get('tppeak', 'qos', 'restore_soft') != null) {
		uci.set('firewall', defaults, 'flow_offloading', uci.get('tppeak', 'qos', 'restore_soft'));
		uci.set('firewall', defaults, 'flow_offloading_hw', uci.get('tppeak', 'qos', 'restore_hard') ?? '0');
		uci.delete('tppeak', 'qos', 'restore_soft');
		uci.delete('tppeak', 'qos', 'restore_hard');
	}
}

// Stellt sqm, Firewall-Regeln und Offloading passend zu den gespeicherten Einstellungen her.
// Ändert nur den Cursor; speichern und neu laden macht der Aufrufer.
export function apply(uci) {
	let old = [];
	uci.foreach('firewall', 'rule', (s) => { if (index(s['.name'], RULE_PREFIX) == 0) push(old, s['.name']); });
	for (let name in old)
		uci.delete('firewall', name);

	let s = settings(uci);
	let active = s.enabled && uci.get('tppeak', 'main', 'mode') == 'router' && installed();

	if (installed()) {
		uci.set('sqm', 'tppeak', 'queue');
		uci.set('sqm', 'tppeak', 'enabled', active ? '1' : '0');
		if (active) {
			for (let key, value in {
				interface: 'wan', download: '' + (s.down * 1000), upload: '' + (s.up * 1000),
				qdisc: 'cake', script: 'layer_cake.qos', linklayer: 'none',
				qdisc_advanced: '1', qdisc_really_really_advanced: '1',
				// Ankommendes DSCP ist aus dem Internet nicht vertrauenswürdig; dort nur gleichmäßig verteilen
				squash_dscp: '1', squash_ingress: '1', ingress_ecn: 'ECN', egress_ecn: 'ECN',
				iqdisc_opts: 'nat dual-dsthost', eqdisc_opts: 'nat dual-srchost'
			})
				uci.set('sqm', 'tppeak', key, value);
		}
	}
	offload(uci, active);

	if (!active)
		return;
	for (let app in apps(uci)) {
		if (app.priority == 'off')
			continue;
		let name = `${RULE_PREFIX}app_${app.id}`;
		uci.set('firewall', name, 'rule');
		for (let key, value in { name: 'TPPeak-QoS-App', src: 'lan', dest: 'wan', proto: app.proto, dest_port: app.ports, target: 'DSCP', set_dscp: DSCP[app.priority] })
			uci.set('firewall', name, key, value);
	}
	// Geräte-Vorrang zuletzt: spätere Regeln überschreiben die Markierung der Profile
	for (let p in priorities(uci)) {
		let name = RULE_PREFIX + replace(p.mac, /:/g, '');
		uci.set('firewall', name, 'rule');
		for (let key, value in { name: 'TPPeak-QoS', src: 'lan', dest: 'wan', src_mac: p.mac, proto: 'all', target: 'DSCP', set_dscp: DSCP[p.priority] })
			uci.set('firewall', name, key, value);
	}
};
