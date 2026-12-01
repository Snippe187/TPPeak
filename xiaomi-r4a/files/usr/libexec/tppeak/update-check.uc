#!/usr/bin/env ucode
// Läuft AUSSERHALB von rpcd. Aufruf: ucode update-check.uc now|scheduled
// "scheduled" (cron, Hotplug) tut nur etwas, wenn die automatische Prüfung eingeschaltet ist.
'use strict';

import { cursor } from 'uci';
import { writefile, unlink, mkdir, readfile, stat } from 'fs';
import * as update from 'tppeak.update';

let uci = cursor();
if (ARGV[0] == 'scheduled' && uci.get('tppeak', 'update', 'auto') != '1')
	exit(0);

mkdir(update.DIR, 0700);
if (update.running())
	exit(0);
writefile(update.RUNNING, '' + time());

const TMP = `${update.DIR}/update-manifest.json`;
function finish(extra) {
	update.write_result({ ...update.read_result(), checked: time(), ...extra });
	unlink(TMP);
	unlink(update.RUNNING);
	exit(extra.error ? 1 : 0);
}

unlink(TMP);
// feste Argumentliste und feste Adresse; die Zertifikate werden von uclient-fetch geprüft
if (system([ 'uclient-fetch', '-q', '-T', '15', '-O', TMP, update.MANIFEST_URL ]) != 0 || (stat(TMP)?.size ?? 0) > update.MAX_SIZE)
	finish({ error: 'download' });

let result = update.check_manifest(readfile(TMP, update.MAX_SIZE), update.current_version());
if (!result)
	finish({ error: 'invalid' });
finish({ ...result, error: null });
