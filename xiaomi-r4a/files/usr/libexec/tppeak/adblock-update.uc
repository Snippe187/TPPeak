#!/usr/bin/env ucode
// Läuft AUSSERHALB von rpcd (sonst würde das Laden der Listen die Oberfläche blockieren).
// Aufruf: ucode adblock-update.uc fetch   (Listen laden und Blockliste bauen)
//         ucode adblock-update.uc build   (nur neu bauen, aus den zwischengespeicherten Listen)
'use strict';

import { cursor } from 'uci';
import { readfile, writefile, unlink, mkdir, stat } from 'fs';
import * as adblock from 'tppeak.adblock';

let mode = ARGV[0] == 'fetch' ? 'fetch' : 'build';
mkdir(adblock.DIR, 0700);

// Läuft schon eine Aktualisierung (Markierung jünger als 10 Minuten), nichts doppelt starten.
let marker = stat(adblock.RUNNING);
if (marker && time() - marker.mtime < 600)
	exit(0);
writefile(adblock.RUNNING, '' + time());

function finish(status) {
	adblock.write_status(status);
	unlink(adblock.RUNNING);
	exit(status.error ? 1 : 0);
}

let uci = cursor();
if (uci.get('tppeak', 'adblock', 'enabled') != '1')
	finish({ error: 'disabled', count: 0, updated: 0 });

let sources = uci.get('tppeak', 'adblock', 'source') ?? [];
let own = uci.get('tppeak', 'adblock', 'own') ?? [];
let allow = uci.get('tppeak', 'adblock', 'allow') ?? [];

if (mode == 'fetch') {
	let text = '', failed = null;
	for (let url in sources) {
		// Gespeicherte Werte nochmals prüfen, bevor sie an uclient-fetch gehen (kein Shell-Aufruf)
		if (!adblock.valid_url(url)) {
			failed = 'url';
			break;
		}
		let part = `${adblock.DIR}/adblock.part`;
		unlink(part);
		if (system([ 'uclient-fetch', '-q', '-T', '60', '-O', part, url ]) != 0 || !adblock.raw_size_ok(part)) {
			failed = 'download';
			unlink(part);
			break;
		}
		text += (readfile(part) ?? '') + '\n';
		unlink(part);
	}
	// Bei einem Fehler bleibt die bisherige Liste unverändert
	if (failed)
		finish({ error: failed, count: adblock.read_status().count ?? 0, updated: adblock.read_status().updated ?? 0 });
	writefile(adblock.RAW, text);
}

let raw = readfile(adblock.RAW) ?? '';
let result = adblock.build(raw, own, allow);
if (!adblock.write_hosts(result.content))
	finish({ error: 'write', count: 0, updated: 0 });

system([ '/etc/init.d/dnsmasq', 'reload' ]);
finish({ error: null, count: result.count, updated: time() });
