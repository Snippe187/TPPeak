// Baukasten: neues Modul = Ordner mit index.js anlegen und hier eintragen.
import home from './home/index.js';
import devices from './devices/index.js';
import radios from './radios/index.js';
import guest from './guest/index.js';
import leases from './leases/index.js';
import netmap from './netmap/index.js';
import mesh from './mesh/index.js';
import qos from './qos/index.js';
import security from './security/index.js';
import adblock from './adblock/index.js';
import parental from './parental/index.js';
import wireguard from './wireguard/index.js';
import schedules from './schedules/index.js';
import speedtest from './speedtest/index.js';
import backup from './backup/index.js';
import peers from './peers/index.js';
import update from './update/index.js';
import system from './system/index.js';

export default [
  home, devices, radios, guest, leases, netmap, mesh, qos, security, adblock, parental, wireguard, schedules, speedtest, backup, peers, update, system,
];
