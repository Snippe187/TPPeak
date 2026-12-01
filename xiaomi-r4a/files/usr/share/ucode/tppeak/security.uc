// Sicherheits-Hinweise: unbekannte neue Geräte und viele fehlgeschlagene SSH-Anmeldungen.
// "Bekannt" sind Geräte, die beim Einschalten schon da waren oder die du bestätigt (oder in der
// Geräteliste bearbeitet) hast. Alles andere, das im Netz auftaucht, wird gemeldet.
// Fehlgeschlagene Anmeldungen an der Weboberfläche werden NICHT erfasst: rpcd protokolliert sie nicht.
import { access, popen } from 'fs';
import * as guestnet from 'tppeak.guestnet';

const LOGREAD = '/sbin/logread';

export function section(uci) {
	uci.set('tppeak', 'security', 'security');
	return 'security';
};

export function settings(uci) {
	return {
		enabled: uci.get('tppeak', 'security', 'enabled') == '1',
		threshold: +(uci.get('tppeak', 'security', 'threshold') ?? 5),
		known: uci.get('tppeak', 'security', 'known') ?? []
	};
};

// Geräte, die jemals gesehen wurden (Verlauf im RAM) oder gerade da sind, ohne Gastgeräte.
export function seen(devices, past) {
	let result = {};
	for (let d in devices)
		if (index(d.ip, guestnet.SUBNET_PREFIX) != 0)
			result[d.mac] = { mac: d.mac, ip: d.ip, hostname: d.hostname, online: d.online, first_seen: past[d.mac]?.first ?? 0 };
	for (let mac, record in past)
		result[mac] ??= { mac, ip: '', hostname: '', online: false, first_seen: record.first ?? 0 };
	return values(result);
};

export function unknown(devices, past, known) {
	return filter(seen(devices, past), (d) => !(d.mac in known));
};

// Nimmt Geräte in die Liste der bekannten auf (ohne Doppelte).
export function learn(uci, macs) {
	let known = uci.get('tppeak', 'security', 'known') ?? [];
	let added = false;
	for (let mac in macs) {
		if (!(mac in known)) {
			push(known, mac);
			added = true;
		}
	}
	if (added) {
		section(uci);
		uci.set('tppeak', 'security', 'known', known);
	}
	return added;
};

// Zeilen wie: "Tue Dec  1 10:00:00 2026 auth.info dropbear[123]: Bad password attempt for 'root' from 192.0.2.5:50000"
export function failed_logins() {
	if (!access(LOGREAD))
		return { supported: false, count: 0, recent: [] };
	let p = popen('logread -e "Bad password attempt" -e "Login attempt for nonexistent user" 2>/dev/null', 'r');
	if (!p)
		return { supported: false, count: 0, recent: [] };
	let events = [];
	for (let line in split(p.read('all') ?? '', '\n')) {
		let m = match(line, /^(.{24}) [a-z]+\.[a-z]+ dropbear\[[0-9]+\]: .* from ([0-9a-fA-F:.]+):[0-9]+$/);
		if (m)
			push(events, { time: trim(m[1]), ip: m[2] });
	}
	p.close();
	return { supported: true, count: length(events), recent: reverse(slice(events, -10)) };
};
