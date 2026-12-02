// Entwicklungsserver ohne Gerät: liefert die Oberfläche aus und simuliert /ubus.
// Aufruf: node dev/server.mjs [--configured]   (nur auf 127.0.0.1)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, normalize, extname, sep } from 'node:path';

const root = fileURLToPath(new URL('../files/www/tppeak/', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const info = { product: 'TPPeak', device: 'xiaomi-r4a', version: '0.1.0-mock', configured: process.argv.includes('--configured'), mode: 'ap' };
// Erfundene Beispieldaten (MAC-Bereich für Dokumentation, RFC 7042)
const devices = [
  { mac: '00:00:5e:00:53:01', ip: '192.168.1.10', hostname: 'beispiel-laptop', online: true, link: '5g', alias: '', category: 'computer', policy: 'none' },
  { mac: '00:00:5e:00:53:02', ip: '192.168.1.11', hostname: 'beispiel-handy', online: true, link: '2g', alias: '', category: 'none', policy: 'none' },
  { mac: '00:00:5e:00:53:03', ip: '', hostname: '', online: false, alias: 'Beispiel-TV', category: 'tv', policy: 'allow' },
  { mac: '00:00:5e:00:53:04', ip: '192.168.1.12', hostname: 'beispiel-nas', online: true, category: 'computer', policy: 'none', alias: '' },
  { mac: '00:00:5e:00:53:05', ip: '192.168.1.13', hostname: 'beispiel-drucker', online: true, category: 'iot', policy: 'none', alias: '' },
  { mac: '00:00:5e:00:53:06', ip: '192.168.1.14', hostname: 'beispiel-tablet', online: true, link: '2g', category: 'phone', policy: 'none', alias: '' },
  { mac: '00:00:5e:00:53:07', ip: '192.168.1.15', hostname: 'beispiel-konsole', online: true, link: '5g', category: 'console', policy: 'block', alias: '' },
  { mac: '00:00:5e:00:53:08', ip: '192.168.3.101', hostname: 'gast-handy', online: true, link: '2g', guest: true, category: 'phone', policy: 'none', alias: '' },
];
let allowOnly = false;
const wg = { enabled: false, port: 51820, endpoint: '', mgmt: false, peers: [] };
const parental = { profiles: [] };
const speedtest = { results: [], finish: 0 };
const scanState = { results: {}, finish: 0 };
const systemState = { hostname: 'tppeak' };
const updateState = { auto: false, freq: 'daily', day: 1, hour: 4, finish: 0, checked: 0, state: null, latest: null, released: null, url: null, notes: '', error: null };
const peersState = { announce: true, peers: [], updated: 0, finish: 0 };
const backupTarget = { settings: { weekly: false, host: '', share: '', dir: '', user: '', vers: '3.0', keep: 8, encrypt: false }, has_smb: false, has_key: false, status: {}, finish: 0 };
const CATEGORIES = { social: ['facebook.com', 'instagram.com', 'tiktok.com', 'snapchat.com'], video: ['youtube.com', 'netflix.com', 'twitch.tv'], games: ['steampowered.com', 'roblox.com'], chat: ['discord.com', 'whatsapp.com'] };
const adblock = { enabled: false, sources: [], own: [], allow: [], count: 0, updated: 0, error: null, running: false };
const security = { enabled: false, threshold: 5, known: ['00:00:5e:00:53:01', '00:00:5e:00:53:03'] };
const qos = { enabled: false, down: 0, up: 0, installed: true, priorities: [], apps: [
  { id: 'calls', proto: ['udp'], ports: ['3478-3481', '5060-5061', '8801-8810', '19302-19309'], priority: 'off' },
  { id: 'games', proto: ['udp'], ports: ['3074', '4380', '27015-27030'], priority: 'off' },
  { id: 'filesharing', proto: ['tcp', 'udp'], ports: ['6881-6889'], priority: 'off' },
] };
const mesh = { roaming: { r: false, k: false, v: false, domain: '' }, usteer: { installed: true, enabled: false, min_snr: 0 } };
const leases = [];
const radios = ['2g', '5g'].map((band, i) => ({ id: `radio${i}`, band, enabled: true, channel: 'auto', channels: band === '2g' ? ['1','2','3','4','5','6','7','8','9','10','11'] : ['36','40','44','48'], schedule: { enabled: false, windows: [], holding: false } }));
let zone = 'Europe/Berlin';
const guest = { enabled: false, ssid: '', has_key: false };
const started = Date.now();
const counters = { total: 0, busy: 0, rx: 0, tx: 0 };
const SESSION = 'f'.repeat(32);

function rpc([session, object, method, args]) {
  if (object === 'session' && method === 'login') return [0, { ubus_rpc_session: SESSION }];
  if (object === 'tppeak' && method === 'info') return [0, info];
  if (session !== SESSION) return [6];
  if (object === 'tppeak.devices' && method === 'list') return [0, { devices, allowlist_only: allowOnly, mode: info.mode }];
  if (object === 'tppeak.devices' && method === 'history') {
    // Erfundene Zeiträume
    const now = Math.floor(Date.now() / 1000);
    const online = devices.find((x) => x.mac === args.mac)?.online;
    return [0, { now, first: now - 300000, periods: [[now - 70000, now - 52000], [now - 30000, now - 21000], [now - 9000, online ? now : now - 7000]] }];
  }
  if (object === 'tppeak.devices' && method === 'set_allowlist') {
    if (args.enabled && !devices.some((d) => d.policy === 'allow')) return [0, { error: 'allow_empty' }];
    allowOnly = args.enabled;
    return [0, { ok: true }];
  }
  if (object === 'tppeak.devices' && method === 'set') {
    const d = devices.find((x) => x.mac === args.mac);
    if (allowOnly && !devices.some((x) => (x === d ? args.policy : x.policy) === 'allow')) return [0, { error: 'last_allowed' }];
    if (d) Object.assign(d, { alias: args.alias, category: args.category, policy: args.policy });
    return [0, d ? { ok: true } : { error: 'invalid' }];
  }
  if (object === 'tppeak' && method === 'setup_apply') { info.configured = true; info.mode = args.mode; return [0, { ok: true }]; }
  if (object === 'tppeak' && method === 'set_mode') { guest.enabled = false; info.mode = args.mode; return [0, { ok: true }]; }
  if (object === 'tppeak' && method === 'set_admin_password') return [0, { ok: true }];
  if (object === 'tppeak.radios' && method === 'get') {
    const time = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    return [0, { radios, time, time_synced: true, zone, zones: ['Europe/Berlin', 'Europe/London', 'Europe/Athens', 'UTC'] }];
  }
  if (object === 'tppeak.speedtest' && method === 'get') {
    if (speedtest.finish && Date.now() >= speedtest.finish) {
      speedtest.results.push({ time: Math.floor(Date.now() / 1000), down: 94000 + Math.floor(Math.random() * 6000), up: 18000 + Math.floor(Math.random() * 2000), latency: 11.4, error: null });
      speedtest.results = speedtest.results.slice(-10);
      speedtest.finish = 0;
    }
    return [0, { running: speedtest.finish > 0, results: speedtest.results, server: 'speed.cloudflare.com', max_history: 10, max_down_mb: 100, max_up_mb: 20 }];
  }
  if (object === 'tppeak.speedtest' && method === 'start') {
    if (speedtest.finish > 0) return [0, { error: 'busy' }];
    speedtest.finish = Date.now() + 6000;
    return [0, { ok: true }];
  }
  if (object === 'tppeak.peers' && method === 'get') {
    if (peersState.finish && Date.now() >= peersState.finish) {
      peersState.updated = Math.floor(Date.now() / 1000);
      peersState.peers = [
        { name: 'wohnzimmer', ip: '192.168.1.21', device: 'xiaomi-r4a', version: '0.1.0', mode: 'ap', configured: true },
        { name: 'buero', ip: '192.168.1.22', device: 'xiaomi-r4a', version: '0.1.0', mode: 'ap', configured: false },
      ];
      peersState.finish = 0;
    }
    return [0, { announce: peersState.announce, installed: true, running: peersState.finish > 0, peers: peersState.peers, updated: peersState.updated, error: null, max_peers: 16 }];
  }
  if (object === 'tppeak.peers' && method === 'set') { peersState.announce = args.announce; return [0, { ok: true }]; }
  if (object === 'tppeak.peers' && method === 'scan') {
    if (peersState.finish > 0) return [0, { error: 'busy' }];
    peersState.finish = Date.now() + 4000;
    return [0, { ok: true }];
  }
  if (object === 'tppeak.update' && method === 'get') {
    if (updateState.finish && Date.now() >= updateState.finish) {
      Object.assign(updateState, { finish: 0, checked: Math.floor(Date.now() / 1000), state: 'available', latest: '0.2.0', released: '2026-12-15', url: 'https://github.com/Snippe187/TPPeak', notes: 'Beispiel: neue Module und Fehlerkorrekturen.', error: null });
    }
    return [0, { current: info.version, auto: updateState.auto, freq: updateState.freq, day: updateState.day, hour: updateState.hour, running: updateState.finish > 0, device: 'xiaomi-r4a', source: 'https://raw.githubusercontent.com/Snippe187/TPPeak/main/xiaomi-r4a/update.json',
      checked: updateState.checked, state: updateState.state, latest: updateState.latest, released: updateState.released, url: updateState.url, notes: updateState.notes, error: updateState.error }];
  }
  if (object === 'tppeak.update' && method === 'set') { Object.assign(updateState, { auto: args.auto, freq: args.freq || updateState.freq, day: args.day || updateState.day, hour: args.hour >= 0 ? args.hour : updateState.hour }); return [0, { ok: true }]; }
  if (object === 'tppeak.update' && method === 'check') {
    if (updateState.finish > 0) return [0, { error: 'busy' }];
    updateState.finish = Date.now() + 3000;
    return [0, { ok: true }];
  }
  if (object === 'tppeak.system' && method === 'get') {
    return [0, { hostname: systemState.hostname, model: 'Xiaomi Mi Router 4A Gigabit Edition (Vorschau)', release: 'OpenWrt 25.12.6 (Vorschau)', kernel: '6.12.112',
      version: info.version, mode: info.mode, flash: { total: 9000, free: 5400 } }];
  }
  if (object === 'tppeak.system' && method === 'set_hostname') { systemState.hostname = args.hostname; return [0, { ok: true }]; }
  if (object === 'tppeak.system' && method === 'reboot') return [0, { ok: true }];
  if (object === 'tppeak.system' && method === 'factory_reset') return [0, args.password === 'beispielpasswort' ? { ok: true } : { error: 'auth' }];
  if (object === 'tppeak.system' && method === 'log') return [0, { lines: ['Tue Dec  1 22:00:01 2026 daemon.info dnsmasq-dhcp[1]: DHCPACK(br-lan) 192.168.1.50 00:00:5e:00:53:10 beispiel', 'Tue Dec  1 22:00:05 2026 kern.info kernel: [ 100.1] br-lan: port 2(wlan0) entered forwarding state'] }];
  if (object === 'tppeak.schedules' && method === 'get') {
    const time = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    return [0, { time, time_synced: true, entries: [
      ...radios.map((r) => ({ kind: 'radio', id: r.id, name: r.band, enabled: r.schedule.enabled && r.schedule.windows.length > 0, windows: r.schedule.windows, active: r.schedule.holding })),
      ...parental.profiles.map((p) => ({ kind: 'parental', id: p.id, name: p.name, enabled: p.enabled && p.pause.length > 0, windows: p.pause, active: p.paused })),
    ] }];
  }
  if (object === 'tppeak.radios' && method === 'set_schedule') {
    const r = radios.find((x) => x.id === args.radio);
    if (r) Object.assign(r.schedule, { enabled: args.enabled, windows: args.windows });
    return [0, r ? { ok: true } : { error: 'invalid' }];
  }
  if (object === 'tppeak.radios' && method === 'scan') {
    if (scanState.finish > 0) return [0, { error: 'busy' }];
    scanState.finish = Date.now() + 3500;
    return [0, { ok: true }];
  }
  if (object === 'tppeak.radios' && method === 'scan_get') {
    const r = radios.find((x) => x.id === args.radio);
    if (!r) return [0, { error: 'invalid' }];
    if (scanState.finish && Date.now() >= scanState.finish) {
      scanState.finish = 0;
      scanState.results[args.radio] = r.band === '2g'
        ? { time: Math.floor(Date.now() / 1000), radio: r.id, band: '2g', error: null, total: 9, recommended: '11', aps: [{ channel: 1, signal: -48 }, { channel: 1, signal: -66 }, { channel: 1, signal: -74 }, { channel: 6, signal: -55 }, { channel: 6, signal: -62 }, { channel: 6, signal: -70 }, { channel: 6, signal: -85 }, { channel: 7, signal: -80 }, { channel: 9, signal: -72 }], channels: { 1: { count: 3, strongest: -48 }, 6: { count: 4, strongest: -55 }, 7: { count: 1, strongest: -80 }, 9: { count: 1, strongest: -72 } } }
        : { time: Math.floor(Date.now() / 1000), radio: r.id, band: '5g', error: null, total: 3, recommended: '40', aps: [{ channel: 36, signal: -60 }, { channel: 36, signal: -66 }, { channel: 44, signal: -75 }, { channel: 100, signal: -82 }], channels: { 36: { count: 2, strongest: -60 }, 44: { count: 1, strongest: -75 }, 100: { count: 1, strongest: -82 } } };
    }
    return [0, { running: scanState.finish > 0, result: scanState.results[args.radio] ?? null }];
  }
  if (object === 'tppeak.radios' && method === 'set_channel') {
    const r = radios.find((x) => x.id === args.radio);
    const okChannel = r && (args.channel === 'auto' || r.channels.includes(args.channel));
    if (okChannel) r.channel = args.channel;
    return [0, okChannel ? { ok: true } : { error: 'invalid' }];
  }
  if (object === 'tppeak.radios' && method === 'set_timezone') { zone = args.zone; return [0, { ok: true }]; }
  if (object === 'tppeak.radios' && method === 'set') {
    const r = radios.find((x) => x.id === args.radio);
    if (r) r.enabled = args.enabled;
    return [0, r ? { ok: true } : { error: 'invalid' }];
  }
  if (object === 'tppeak.guest' && method === 'get') return [0, { ...guest, mode: info.mode }];
  if (object === 'tppeak.guest' && method === 'set') {
    Object.assign(guest, { enabled: args.enabled }, args.enabled ? { ssid: args.ssid, has_key: true } : {});
    return [0, { ok: true }];
  }
  if (object === 'tppeak.backup' && method === 'create') {
    const plain = JSON.stringify({ format: 'tppeak-backup', schema: 1, device: 'xiaomi-r4a', version: info.version, created: Math.floor(Date.now() / 1000), mode: info.mode, files: {} });
    // Nur Vorschau: die Hülle ist NICHT wirklich verschlüsselt
    if (args.password) return [0, { encrypted: true, content: JSON.stringify({ format: 'tppeak-backup-encrypted', schema: 1, cipher: 'aes-256-cbc', kdf: 'pbkdf2-sha256', iter: 200000, data: Buffer.from(plain).toString('base64') }) }];
    return [0, { encrypted: false, content: plain }];
  }
  if (object === 'tppeak.backup' && method === 'restore') {
    if (args.content.includes('tppeak-backup-encrypted') && args.file_password !== 'beispielpasswort') return [0, { error: 'password' }];
    info.configured = true;
    return [0, { ok: true }];
  }
  if (object === 'tppeak.backup' && method === 'get') {
    if (backupTarget.finish && Date.now() >= backupTarget.finish) {
      backupTarget.status = { time: Math.floor(Date.now() / 1000), error: null, file: 'tppeak-backup-20261201-0315.json', scheduled: false };
      backupTarget.finish = 0;
    }
    const { smb_password, key, ...kept } = backupTarget.settings;
    return [0, { ...kept, has_smb_password: backupTarget.has_smb, has_key: backupTarget.has_key, running: backupTarget.finish > 0, status: backupTarget.status,
      openssl: true, cifs: true, versions: ['2.1', '3.0', '3.1.1'], max_keep: 52 }];
  }
  if (object === 'tppeak.backup' && method === 'set') {
    const { smb_password, key, ...rest } = args;
    Object.assign(backupTarget.settings, rest);
    if (smb_password) backupTarget.has_smb = true;
    if (key) backupTarget.has_key = true;
    if (!rest.host) { backupTarget.has_smb = false; backupTarget.has_key = false; }
    return [0, { ok: true }];
  }
  if (object === 'tppeak.backup' && method === 'run') {
    if (backupTarget.finish > 0) return [0, { error: 'busy' }];
    backupTarget.finish = Date.now() + 4000;
    return [0, { ok: true }];
  }
  if (object === 'tppeak.status' && method === 'get') {
    // Erfundene, schwankende Messwerte
    const s = (Date.now() - started) / 1000;
    const wave = (period, phase) => (Math.sin(s / period + phase) + 1) / 2;
    counters.total += 400;
    counters.busy += Math.round(400 * (0.08 + 0.35 * wave(7, 0) + 0.08 * Math.random()));
    counters.rx += Math.round(2 * (200000 + 4000000 * wave(11, 1) * Math.random()));
    counters.tx += Math.round(2 * (30000 + 600000 * wave(5, 2) * Math.random()));
    return [0, {
      uptime: 93600 + s, load: ['0.21', '0.18', '0.15'], cpu: { total: counters.total, busy: counters.busy },
      memory: { total: 128 * 1048576, available: Math.round((62 + 8 * wave(23, 0)) * 1048576) },
      net: { rx: counters.rx, tx: counters.tx },
    }];
  }
  if (object === 'tppeak.leases' && method === 'list') {
    return [0, { mode: info.mode, router: '192.168.1.1', netmask: '255.255.255.0', leases }];
  }
  if (object === 'tppeak.leases' && method === 'set') {
    if (!/^192\.168\.1\.\d+$/.test(args.ip)) return [0, { error: 'ip_outside' }];
    if (leases.some((l) => l.ip === args.ip && l.mac !== args.mac)) return [0, { error: 'ip_taken' }];
    const known = leases.find((l) => l.mac === args.mac);
    if (known) Object.assign(known, { ip: args.ip, name: args.name }); else leases.push({ mac: args.mac, ip: args.ip, name: args.name });
    return [0, { ok: true }];
  }
  if (object === 'tppeak.leases' && method === 'delete') {
    const i = leases.findIndex((l) => l.mac === args.mac);
    if (i >= 0) leases.splice(i, 1);
    return [0, { ok: true }];
  }
  if (object === 'tppeak.mesh' && method === 'get') return [0, { ...mesh, mode: info.mode }];
  if (object === 'tppeak.mesh' && method === 'set_roaming') {
    if (args.r && !/^[0-9a-f]{4}$/.test(args.domain)) return [0, { error: 'invalid' }];
    mesh.roaming = { r: args.r, k: args.k, v: args.v, domain: args.r ? args.domain : '' };
    return [0, { ok: true }];
  }
  if (object === 'tppeak.mesh' && method === 'set_usteer') { Object.assign(mesh.usteer, { enabled: args.enabled, min_snr: args.min_snr }); return [0, { ok: true }]; }
  if (object === 'tppeak.mesh' && method === 'export_group') {
    return [0, { content: JSON.stringify({ format: 'tppeak-mesh', schema: 1, created: 1, ssid: 'Beispielnetz', key: 'beispiel-schluessel', country: 'DE', roaming: mesh.roaming }) }];
  }
  if (object === 'tppeak.mesh' && method === 'import_group') return [0, { ok: true }];
  if (object === 'tppeak.qos' && method === 'get') return [0, { mode: info.mode, ...qos }];
  if (object === 'tppeak.qos' && method === 'set') {
    if (args.enabled && info.mode !== 'router') return [0, { error: 'router_only' }];
    Object.assign(qos, { enabled: args.enabled, down: args.down, up: args.up });
    return [0, { ok: true }];
  }
  if (object === 'tppeak.qos' && method === 'set_app') {
    const a = qos.apps.find((x) => x.id === args.app);
    if (a && ['off', 'high', 'low'].includes(args.priority)) a.priority = args.priority;
    return [0, a ? { ok: true } : { error: 'invalid' }];
  }
  if (object === 'tppeak.qos' && method === 'set_priority') {
    qos.priorities = qos.priorities.filter((p) => p.mac !== args.mac);
    if (args.priority !== 'none') qos.priorities.push({ mac: args.mac, priority: args.priority });
    return [0, { ok: true }];
  }
  if (object === 'tppeak.security' && method === 'get') {
    const unknown = security.enabled ? devices.filter((d) => !d.guest && !security.known.includes(d.mac)).map((d) => ({ mac: d.mac, ip: d.ip, hostname: d.hostname, online: d.online, first_seen: Math.floor(Date.now() / 1000) - 5400 })) : [];
    const failed = { supported: true, count: 7, recent: [{ time: 'Tue Dec  1 10:12:41 2026', ip: '192.0.2.44' }, { time: 'Tue Dec  1 10:12:39 2026', ip: '192.0.2.44' }, { time: 'Tue Dec  1 09:58:02 2026', ip: '198.51.100.7' }] };
    return [0, { enabled: security.enabled, threshold: security.threshold, unknown, failed, alert: security.enabled && (unknown.length > 0 || failed.count >= security.threshold) }];
  }
  if (object === 'tppeak.security' && method === 'set') { Object.assign(security, { enabled: args.enabled, threshold: args.threshold }); return [0, { ok: true }]; }
  if (object === 'tppeak.security' && method === 'acknowledge') { security.known.push(args.mac); return [0, { ok: true }]; }
  if (object === 'tppeak.security' && method === 'acknowledge_all') { for (const d of devices) if (!d.guest && !security.known.includes(d.mac)) security.known.push(d.mac); return [0, { ok: true }]; }
  if (object === 'tppeak.adblock' && method === 'get') {
    const done = adblock.running && Date.now() > adblock.finish;
    if (done) Object.assign(adblock, { running: false, updated: Math.floor(Date.now() / 1000), count: adblock.sources.length ? 80616 + adblock.own.length : adblock.own.length });
    return [0, { ...adblock, mode: info.mode, presets: [{ id: 'stevenblack', url: 'https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts', entries: 80000 }], max_sources: 3, max_names: 200 }];
  }
  if (object === 'tppeak.adblock' && method === 'set') {
    Object.assign(adblock, { enabled: args.enabled, sources: args.sources, own: args.own, allow: args.allow, running: args.enabled, finish: Date.now() + 5000 });
    if (!args.enabled) Object.assign(adblock, { count: 0, updated: 0, running: false });
    return [0, { ok: true }];
  }
  if (object === 'tppeak.adblock' && method === 'update') { Object.assign(adblock, { running: true, finish: Date.now() + 5000 }); return [0, { ok: true }]; }
  if (object === 'tppeak.parental' && method === 'get') {
    return [0, { mode: info.mode, sites_supported: true, profiles: parental.profiles, categories: Object.entries(CATEGORIES).map(([id, domains]) => ({ id, domains })),
      time: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }), time_synced: true, max_profiles: 4, max_macs: 20, max_domains: 100, max_windows: 4 }];
  }
  if (object === 'tppeak.parental' && method === 'set_profile') {
    if (parental.profiles.some((p) => p.id !== args.id && p.macs.some((m) => args.macs.includes(m)))) return [0, { error: 'mac_taken' }];
    const id = args.id || `profile_${parental.profiles.length + 1}`;
    const next = { id, name: args.name, enabled: args.enabled, adult: args.adult || '', macs: args.macs, categories: args.categories, domains: args.domains, pause: args.pause, paused: false, manual: false };
    const i = parental.profiles.findIndex((p) => p.id === id);
    if (i >= 0) { next.manual = parental.profiles[i].manual; parental.profiles[i] = next; } else parental.profiles.push(next);
    return [0, { ok: true, id }];
  }
  if (object === 'tppeak.parental' && method === 'delete_profile') { parental.profiles = parental.profiles.filter((p) => p.id !== args.id); return [0, { ok: true }]; }
  if (object === 'tppeak.parental' && method === 'set_pause') { const p = parental.profiles.find((x) => x.id === args.id); if (p) p.manual = args.paused; return [0, { ok: true }]; }
  if (object === 'tppeak.wireguard' && method === 'get') {
    return [0, { mode: info.mode, installed: true, enabled: wg.enabled, port: wg.port, endpoint: wg.endpoint, mgmt: wg.mgmt, public_key: wg.enabled ? 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789AbCdEfG=' : '', lan: '192.168.1.0/24', subnet: '10.200.200.0/24', max_peers: 10,
      peers: wg.peers.map((p, i) => ({ ...p, handshake: i === 0 ? Math.floor(Date.now() / 1000) - 90 : 0, rx: i === 0 ? 3400000 : 0, tx: i === 0 ? 910000 : 0 })) }];
  }
  if (object === 'tppeak.wireguard' && method === 'set') {
    if (args.enabled && info.mode !== 'router') return [0, { error: 'router_only' }];
    Object.assign(wg, { enabled: args.enabled, port: args.port, endpoint: args.endpoint, mgmt: args.mgmt });
    return [0, { ok: true }];
  }
  if (object === 'tppeak.wireguard' && method === 'add_peer') {
    const id = `peer_${wg.peers.length + 1}`; const ip = `10.200.200.${wg.peers.length + 2}`;
    wg.peers.push({ id, name: args.name, ip, full: args.full, public_key: 'x' });
    // Erfundene Schlüssel: nur zur Ansicht
    return [0, { ok: true, id, config: ['[Interface]', 'PrivateKey = BEISPIEL-NICHT-ECHT-0000000000000000000000000=', `Address = ${ip}/32`, 'DNS = 192.168.1.1', '', '[Peer]', 'PublicKey = AbCdEfGhIjKlMnOpQrStUvWxYz0123456789AbCdEfG=', 'PresharedKey = BEISPIEL-NICHT-ECHT-1111111111111111111111111=', `Endpoint = ${wg.endpoint}:${wg.port}`, `AllowedIPs = ${args.full ? '0.0.0.0/0, ::/0' : '192.168.1.0/24, 10.200.200.0/24'}`, 'PersistentKeepalive = 25', ''].join('\n') }];
  }
  if (object === 'tppeak.wireguard' && method === 'remove_peer') { wg.peers = wg.peers.filter((p) => p.id !== args.id); return [0, { ok: true }]; }
  return [3];
}

createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/ubus') {
    let body = '';
    for await (const chunk of req) body += chunk;
    const msg = JSON.parse(body);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: rpc(msg.params) }));
  }
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = normalize(join(root, path === '/' ? 'index.html' : path));
  if (!file.startsWith(normalize(root).replace(new RegExp(`\\${sep}?$`), sep))) { res.writeHead(403); return res.end(); }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
}).listen(Number(process.env.PORT) || 8087, '127.0.0.1', function () { console.log(`http://127.0.0.1:${this.address().port}`); });
