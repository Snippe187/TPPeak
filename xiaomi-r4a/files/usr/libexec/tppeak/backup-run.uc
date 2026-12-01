#!/usr/bin/env ucode
// Läuft AUSSERHALB von rpcd. Aufruf: ucode backup-run.uc now|scheduled
// "scheduled" (von cron, sonntags) tut nur etwas, wenn die wöchentliche Sicherung an ist und die Uhr stimmt.
'use strict';

import { cursor } from 'uci';
import { writefile, unlink, mkdir } from 'fs';
import * as job from 'tppeak.backupjob';
import * as clock from 'tppeak.clock';

let uci = cursor();
let scheduled = ARGV[0] == 'scheduled';
if (scheduled && (uci.get('tppeak', 'backup', 'weekly') != '1' || !clock.synced()))
	exit(0);

mkdir(job.DIR, 0700);
if (job.running())
	exit(0);
writefile(job.RUNNING, '' + time());

let result = job.run(uci);
job.write_status({ time: time(), error: result.error, file: result.file ?? null, scheduled });
unlink(job.RUNNING);
exit(result.error ? 1 : 0);
