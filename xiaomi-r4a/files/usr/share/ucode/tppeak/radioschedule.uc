// Zeitplan je Funkmodul: in den Fenstern ist das Band AUS.
// Der Plan merkt sich in "holding", dass er selbst abgeschaltet hat, und schaltet nur dann wieder
// ein. Von Hand Ausgeschaltetes bleibt aus; wer im Fenster von Hand einschaltet, behält das Band an
// bis zum nächsten Fenster. In den Flash wird nur bei einem Wechsel geschrieben.
import * as timewindow from 'tppeak.timewindow';

export function section(radio) {
	return `sched_${radio}`;
};

export function get(uci, radio) {
	let name = `sched_${radio}`;
	return {
		enabled: uci.get('tppeak', name, 'enabled') == '1',
		windows: uci.get('tppeak', name, 'window') ?? [],
		holding: uci.get('tppeak', name, 'holding') == '1'
	};
};

// Ändert uci passend zu Wochentag und Uhrzeit. Ergebnis: true, wenn sich ein Funkmodul ändert.
export function step(uci, day, minute) {
	let radios = [];
	uci.foreach('wireless', 'wifi-device', (s) => { push(radios, s['.name']); });
	let changed = false;
	for (let radio in radios) {
		let name = `sched_${radio}`;
		if (uci.get('tppeak', name) != 'schedule')
			continue;
		let enabled = uci.get('tppeak', name, 'enabled') == '1';
		let holding = uci.get('tppeak', name, 'holding') == '1';
		let off = enabled && timewindow.active(uci.get('tppeak', name, 'window') ?? [], day, minute);

		if (off && !holding && uci.get('wireless', radio, 'disabled') != '1') {
			uci.set('wireless', radio, 'disabled', '1');
			uci.set('tppeak', name, 'holding', '1');
			changed = true;
		}
		else if (!off && holding) {
			uci.set('wireless', radio, 'disabled', '0');
			uci.set('tppeak', name, 'holding', '0');
			changed = true;
		}
	}
	return changed;
};
