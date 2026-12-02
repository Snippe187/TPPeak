#!/usr/bin/env ucode
// Läuft AUSSERHALB von rpcd (ein Scan dauert einige Sekunden). Aufruf: ucode channel-scan.uc <Funkmodul>
// Scannt die Umgebung eines Funkmoduls, wertet nur Kanal und Signal der fremden Netze aus und empfiehlt einen Kanal.
'use strict';

import { cursor } from 'uci';
import { connect } from 'ubus';
import { writefile, unlink, mkdir } from 'fs';
import { CHANNELS } from 'tppeak.channels';
import * as scan from 'tppeak.chanscan';

let radio = ARGV[0];
let uci = cursor();
let band = type(radio) == 'string' && match(radio, /^[A-Za-z0-9_]{1,32}$/) ? uci.get('wireless', radio, 'band') : null;
if (!band || !CHANNELS[band])
	exit(1);

mkdir(scan.DIR, 0700);
if (scan.running())
	exit(0);
writefile(scan.RUNNING, '' + time());

function finish(result) {
	writefile(scan.result_path(radio), sprintf('%J', { time: time(), radio, band, ...result }));
	unlink(scan.RUNNING);
	exit(result.error ? 1 : 0);
}

let bus = connect();
if (!bus || !('iwinfo' in (bus.list() ?? [])))
	finish({ error: 'unavailable' });

// Schnittstellen dieses Funkmoduls (eigene Netze: Haupt- und Gast-WLAN) und ihre Adressen
let status = bus.call('network.wireless', 'status', {}) ?? {};
let interfaces = [];
for (let i in status[radio]?.interfaces ?? [])
	if (type(i.ifname) == 'string' && match(i.ifname, /^[A-Za-z0-9._-]{1,15}$/))
		push(interfaces, i.ifname);
if (!length(interfaces))
	finish({ error: 'no_interface' });

let own = [];
for (let ifname in interfaces) {
	let info = bus.call('iwinfo', 'info', { device: ifname });
	if (type(info?.bssid) == 'string')
		push(own, info.bssid);
}

let reply = bus.call('iwinfo', 'scan', { device: interfaces[0] });
if (type(reply?.results) != 'array')
	finish({ error: 'scan_failed' });

let summary = scan.summarize(reply.results, own, band);
let best = scan.recommend(summary.aps, CHANNELS[band], band);
// Für die Grafik: nur Kanal und Signal je Netz (höchstens 64), keine Namen und Adressen
finish({ error: null, channels: summary.channels, total: summary.total, aps: slice(summary.aps, 0, 64), recommended: best.channel, scores: best.scores });
