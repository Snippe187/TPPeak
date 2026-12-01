#!/usr/bin/env ucode
// Läuft AUSSERHALB von rpcd (Abfragen anderer Geräte können dauern).
// Ablauf: umdns nach TPPeak-Diensten fragen, eigene Adresse aussortieren, jedes Gerät bei "tppeak.info" nachprüfen.
'use strict';

import { writefile, unlink, mkdir, readfile } from 'fs';
import { connect } from 'ubus';
import * as peers from 'tppeak.peers';

mkdir(peers.DIR, 0700);
if (peers.running())
	exit(0);
writefile(peers.RUNNING, '' + time());

const BODY = '{"jsonrpc":"2.0","id":1,"method":"call","params":["00000000000000000000000000000000","tppeak","info",{}]}';
const TMP = `${peers.DIR}/peer-info.json`;

function finish(result) {
	peers.write_results({ updated: time(), ...result });
	unlink(TMP);
	unlink(peers.RUNNING);
	exit(result.error ? 1 : 0);
}

let bus = connect();
if (!bus || !('umdns' in (bus.list() ?? [])))
	finish({ error: 'no_umdns', peers: [] });

bus.call('umdns', 'update', {});
sleep(3000);   // Antworten im Netz abwarten
let found = peers.parse_browse(bus.call('umdns', 'browse', { array: false }));

let own = bus.call('network.interface.lan', 'status', {})?.['ipv4-address']?.[0]?.address;
let list = [];
for (let candidate in found) {
	if (candidate.ip == own)
		continue;
	unlink(TMP);
	// feste Argumentliste; die Adresse ist als private IPv4-Adresse geprüft
	if (system([ 'uclient-fetch', '-q', '-T', '3', '-O', TMP, '--post-data', BODY, `http://${candidate.ip}/ubus` ]) != 0)
		continue;
	let info = peers.parse_info(readfile(TMP, 4096));
	if (info)
		push(list, { name: candidate.name, ip: candidate.ip, ...info });
}
finish({ error: null, peers: list });
