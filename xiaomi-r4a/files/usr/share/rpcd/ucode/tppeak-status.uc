#!/usr/bin/env ucode
// ubus-Objekt "tppeak.status": Momentaufnahme für die Startseite. Liest nur /proc, speichert nichts.
// Prozentwerte und Datenraten berechnet die Oberfläche aus zwei Aufnahmen.
'use strict';

import { readfile } from 'fs';

// Physischer Uplink-Port. In beiden Betriebsarten gehört das Kabel zum Internet/Router dorthin.
const UPLINK = 'wan';

function words(text) {
	return split(trim(text ?? ''), /[ \t]+/);
}

function cpu() {
	let f = words(split(readfile('/proc/stat') ?? '', '\n')[0]);
	let total = 0;
	// user nice system idle iowait irq softirq steal (guest ist in user schon enthalten)
	for (let i = 1; i <= 8; i++)
		total += +(f[i] ?? 0);
	return { total, busy: total - +(f[4] ?? 0) - +(f[5] ?? 0) };
}

function memory() {
	let values = {};
	for (let line in split(readfile('/proc/meminfo') ?? '', '\n')) {
		let f = words(line);
		if (f[0] == 'MemTotal:' || f[0] == 'MemAvailable:')
			values[f[0]] = +f[1] * 1024;
	}
	return { total: values['MemTotal:'] ?? 0, available: values['MemAvailable:'] ?? 0 };
}

function uplink() {
	for (let line in split(readfile('/proc/net/dev') ?? '', '\n')) {
		let parts = split(line, ':');
		if (length(parts) != 2 || trim(parts[0]) != UPLINK)
			continue;
		let f = words(parts[1]);
		return { rx: +f[0], tx: +f[8] };
	}
	return null;
}

const methods = {
	get: {
		call: function() {
			let up = words(readfile('/proc/uptime'));
			let load = words(readfile('/proc/loadavg'));
			return {
				uptime: +(up[0] ?? 0),
				load: [ load[0] ?? '', load[1] ?? '', load[2] ?? '' ],
				cpu: cpu(),
				memory: memory(),
				net: uplink()
			};
		}
	}
};

return { 'tppeak.status': methods };
