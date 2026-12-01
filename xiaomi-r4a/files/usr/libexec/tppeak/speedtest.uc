#!/usr/bin/env ucode
// Läuft AUSSERHALB von rpcd (der Test dauert eine halbe Minute und füllt die Leitung).
// Aufruf: ucode speedtest.uc
// Ablauf: Laufzeit (ping), Download (kurze Probe, dann Hauptmessung), Upload (ebenso).
'use strict';

import { writefile, unlink, mkdir, popen } from 'fs';
import * as st from 'tppeak.speedtest';

mkdir(st.DIR, 0700);
if (st.running())
	exit(0);
writefile(st.RUNNING, '' + time());

function now() {
	let c = clock(true);
	return c[0] + c[1] / 1000000000;
}

// Führt einen Befehl aus (feste Argumentliste) und liefert die Dauer in Sekunden oder null bei Fehler
function timed(argv) {
	let start = now();
	let status = system(argv);
	let seconds = now() - start;
	return status == 0 ? seconds : null;
}

// Eine Richtung messen: erst eine kleine Probe, dann so viel, dass es etwa TARGET_SECONDS dauert.
function measure(probe, max, run) {
	let first = run(probe);
	if (first == null)
		return null;
	let size = st.pick_size(probe, first, st.TARGET_SECONDS, max);
	if (size <= probe * 1.5)
		return st.rate(probe, first);
	let second = run(size);
	// Schlägt die große Messung fehl, bleibt die Probe das Ergebnis
	return second == null ? st.rate(probe, first) : st.rate(size, second);
}

let latency = null;
let p = popen(`ping -c 5 -W 2 ${st.PING_TARGET} 2>/dev/null`, 'r');   // feste Zeichenkette
if (p) {
	latency = st.parse_ping(p.read('all'));
	p.close();
}

let down = measure(st.PROBE_DOWN, st.MAX_DOWN,
	(n) => timed([ 'uclient-fetch', '-q', '-T', '30', '-O', '/dev/null', `https://${st.SERVER}/__down?bytes=${n}` ]));

let up = measure(st.PROBE_UP, st.MAX_UP, (n) => {
	// n ist eine von diesem Skript berechnete Ganzzahl, nie Nutzereingabe
	if (system([ 'sh', '-c', 'head -c "$1" /dev/zero > "$2"', 'sh', '' + n, st.UPLOAD_FILE ]) != 0)
		return null;
	let seconds = timed([ 'uclient-fetch', '-q', '-T', '30', '--post-file', st.UPLOAD_FILE, '-O', '/dev/null', `https://${st.SERVER}/__up` ]);
	unlink(st.UPLOAD_FILE);
	return seconds;
});

let entry = { time: time(), down, up, latency, error: down == null && up == null ? 'failed' : null };
st.write_results(st.history_add(st.read_results(), entry));
unlink(st.RUNNING);
exit(entry.error ? 1 : 0);
