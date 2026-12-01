// Ortszeit des Geräts. Zeitpläne schalten erst, wenn die Uhr per NTP bestätigt ist
// (/etc/hotplug.d/ntp/90-tppeak legt die Markierung an).
import { popen, access } from 'fs';

const TIME_OK = '/tmp/tppeak/time-ok';

export function synced() {
	return !!access(TIME_OK);
};

// Ortszeit über "date" mit der eingestellten Zeitzone: unabhängig davon, wann der Dienst gestartet wurde.
// Feste Befehlszeile; der uci-Wert wird nur als Inhalt der Variablen eingesetzt.
export function now() {
	let p = popen('TZ="$(uci -q get system.@system[0].timezone)" date "+%u %H %M"', 'r');
	if (!p)
		return null;
	let f = split(trim(p.read('all') ?? ''), ' ');
	p.close();
	return length(f) == 3 ? { day: int(f[0], 10), minute: int(f[1], 10) * 60 + int(f[2], 10), text: `${f[1]}:${f[2]}` } : null;
};
