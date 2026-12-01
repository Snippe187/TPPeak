#!/usr/bin/env ucode
// ubus-Objekt "tppeak.peers": andere TPPeak-Geräte im Netzwerk finden (mDNS) und sich selbst ankündigen.
'use strict';

import { cursor } from 'uci';
import * as peers from 'tppeak.peers';

const SCRIPT = '/usr/libexec/tppeak/peers-scan.uc';

// umdns liest die Dienstdatei neu ein
function reload() {
	system('(ubus call umdns reload >/dev/null 2>&1 &)');   // feste Zeichenkette
}

const methods = {
	get: {
		call: function() {
			let uci = cursor();
			// Hat sich Hostname oder Version geändert, die Ankündigung nachziehen
			if (peers.installed() && peers.sync(uci))
				reload();
			let result = peers.read_results();
			return {
				announce: peers.announce_enabled(uci), installed: peers.installed(), running: peers.running(),
				peers: result.peers ?? [], updated: result.updated ?? 0, error: result.error ?? null, max_peers: peers.MAX_PEERS
			};
		}
	},

	set: {
		args: { announce: false },
		call: function(req) {
			let uci = cursor();
			if (uci.get('tppeak', 'main', 'configured') != '1' || type(req.args.announce) != 'bool')
				return { error: 'invalid' };
			uci.set('tppeak', 'peers', 'peers');
			uci.set('tppeak', 'peers', 'announce', req.args.announce ? '1' : '0');
			uci.commit('tppeak');
			if (peers.installed() && peers.sync(uci))
				reload();
			return { ok: true };
		}
	},

	// Suche läuft als eigener Prozess im Hintergrund.
	scan: {
		call: function() {
			if (!peers.installed())
				return { error: 'unavailable' };
			if (peers.running())
				return { error: 'busy' };
			system(`(ucode ${SCRIPT} >/dev/null 2>&1 &)`);   // feste Zeichenkette
			return { ok: true };
		}
	}
};

return { 'tppeak.peers': methods };
