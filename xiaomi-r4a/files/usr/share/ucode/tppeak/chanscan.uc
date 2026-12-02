// Funkumgebung: Auswertung eines WLAN-Scans und Kanalempfehlung.
// Es werden nur Kanal und Signalstärke der fremden Netze ausgewertet; Namen und Adressen der Nachbarn werden weder
// gespeichert noch angezeigt. Eigene Netze (Adressen der eigenen Schnittstellen) zählen nicht mit.
import { stat } from 'fs';

export const DIR = '/tmp/tppeak';
export const RUNNING = `${DIR}/chanscan.running`;
export const STALE = 120;

export function result_path(radio) {
	return `${DIR}/chanscan-${radio}.json`;
};

// Überlappung zweier 20-MHz-Kanäle in Prozent. 2,4 GHz: Kanäle bis 4 Nummern Abstand stören sich; 5 GHz: nur derselbe Kanal.
export function overlap(band, a, b) {
	let d = a > b ? a - b : b - a;
	if (band == '2g')
		return d >= 5 ? 0 : 100 - d * 20;
	return d == 0 ? 100 : 0;
};

// Gewicht eines fremden Netzes nach Signalstärke (dBm): -20 dBm ergibt 80, -100 dBm ergibt 0
export function weight(signal) {
	if (!(type(signal) in [ 'int', 'double' ]))
		return 0;
	let s = signal > -20 ? -20 : signal < -100 ? -100 : signal;
	return int(s + 100);
};

// results: Liste aus dem iwinfo-Scan; own: Adressen der eigenen Netze. Ergebnis: { aps: [ { channel, signal } ], channels, total }
export function summarize(results, own, band) {
	let aps = [], channels = {};
	let mine = {};
	for (let b in own ?? [])
		mine[lc(b)] = true;
	for (let r in results ?? []) {
		if (type(r) != 'object' || type(r.channel) != 'int' || r.channel < 1 || r.channel > 196)
			continue;
		if (type(r.bssid) == 'string' && mine[lc(r.bssid)])
			continue;
		let signal = type(r.signal) in [ 'int', 'double' ] ? r.signal : -100;
		push(aps, { channel: r.channel, signal });
		let key = '' + r.channel;
		channels[key] ??= { count: 0, strongest: -100 };
		channels[key].count++;
		if (signal > channels[key].strongest)
			channels[key].strongest = signal;
	}
	return { aps, channels, total: length(aps) };
};

// Wählt aus "allowed" den am wenigsten belegten Kanal. Bei Gleichstand gewinnt der frühere Eintrag; bei 2,4 GHz kommen
// die überlappungsfreien Kanäle 1, 6 und 11 zuerst. Ergebnis: { channel, scores }
export function recommend(aps, allowed, band) {
	let order = [];
	if (band == '2g')
		for (let c in [ '1', '6', '11' ])
			if (c in allowed)
				push(order, c);
	for (let c in allowed)
		if (!(c in order))
			push(order, c);
	let best = null, scores = {};
	for (let c in order) {
		let score = 0;
		for (let ap in aps)
			score += weight(ap.signal) * overlap(band, +c, ap.channel);
		scores[c] = score;
		if (best == null || score < scores[best])
			best = c;
	}
	return { channel: best, scores };
};

export function running() {
	let info = stat(RUNNING);
	return !!info && time() - info.mtime < STALE;
};
