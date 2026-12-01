// Anwesenheitsverlauf je Gerät. Liegt nur im RAM (/tmp), schont den Flash und ist nach einem
// Neustart leer. Erfasst, WANN ein Gerät gesehen wurde, nicht wie viel es übertragen hat.
import { readfile, open, mkdir, rename } from 'fs';

const DIR = '/tmp/tppeak';
const PATH = `${DIR}/history.json`;
// Abfrage alle 5 Minuten: bis 11 Minuten Abstand gilt als derselbe Zeitraum (eine verpasste Runde).
const GAP = 660;
const MAX_PERIODS = 30;
const MAX_DEVICES = 200;

export function load() {
	try { return json(readfile(PATH) ?? '{}'); }
	catch (e) { return {}; }
};

export function record(devices, now) {
	let data = load();
	for (let d in devices) {
		if (!d.online || (!data[d.mac] && length(data) >= MAX_DEVICES))
			continue;
		let entry = data[d.mac] ??= { first: now, periods: [] };
		let last = length(entry.periods) ? entry.periods[length(entry.periods) - 1] : null;
		if (last && now >= last[1] && now - last[1] <= GAP)
			last[1] = now;
		else
			push(entry.periods, [ now, now ]);
		if (length(entry.periods) > MAX_PERIODS)
			entry.periods = slice(entry.periods, -MAX_PERIODS);
	}

	mkdir(DIR, 0700);
	let file = open(`${PATH}.new`, 'w', 0600);
	if (file) {
		file.write(sprintf('%J', data));
		file.close();
		rename(`${PATH}.new`, PATH);
	}
	return data;
};
