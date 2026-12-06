// Baukasten: neues Modul = Ordner mit index.js anlegen und hier eintragen.
import home from './home/index.js';
import devices from './devices/index.js';
import radios from './radios/index.js';
import guest from './guest/index.js';
import netmap from './netmap/index.js';
import security from './security/index.js';
import schedules from './schedules/index.js';
import backup from './backup/index.js';
import peers from './peers/index.js';
import system from './system/index.js';

export default [home, devices, radios, guest, netmap, security, schedules, backup, peers, system];
