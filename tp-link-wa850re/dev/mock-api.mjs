// Simuliertes Backend (ubus) für den TL-WA850RE. Alles ist erfunden (MAC-Bereich für Dokumentation, RFC 7042);
// es gibt noch kein Geräte-Backend. Die Datei legt fest, was ein späteres Backend liefern müsste.
export const info = { product: 'TPPeak', device: 'tl-wa850re', version: '0.1.0-mock', configured: true, mode: 'ap' };
const device = (n, hostname, extra = {}) => ({ mac: `00:00:5e:00:53:0${n}`, ip: `192.168.1.1${n}`, hostname, online: true, alias: '', category: 'none', policy: 'none', ...extra });
const devices = [
  device(1, 'beispiel-laptop', { link: '2g', category: 'computer' }),
  device(2, 'beispiel-handy', { link: '2g' }),
  device(3, '', { ip: '', online: false, alias: 'Beispiel-TV', category: 'tv', policy: 'allow' }),
  device(4, 'beispiel-konsole', { category: 'console' }),
  device(5, 'gast-handy', { ip: '192.168.3.101', link: '2g', guest: true, category: 'phone' }),
];
let allowOnly = false;
let zone = 'Europe/Berlin';
let hostname = 'tppeak';
const radio = { id: 'radio0', band: '2g', enabled: true, channel: 'auto', channels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'], schedule: { enabled: false, windows: [], holding: false } };
const scan = { result: null, finish: 0 };
const guest = { enabled: false, ssid: '', has_key: false };
const peers = { announce: true, list: [], updated: 0, finish: 0 };
const security = { enabled: false, threshold: 5, known: ['00:00:5e:00:53:01', '00:00:5e:00:53:03'] };
const started = Date.now();
const counters = { total: 0, busy: 0, rx: 0, tx: 0 };
const SESSION = 'f'.repeat(32);
const now = () => Math.floor(Date.now() / 1000);
const clock = () => new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const ok = [0, { ok: true }];
const error = (code) => [0, { error: code }];
const ok2 = () => [0, { networks: [{ ssid: 'Beispiel-WLAN', bssid: '00:00:5e:00:53:10', channel: 6, signal: -48, encrypted: true }, { ssid: 'Nachbar-Beispiel', bssid: '00:00:5e:00:53:11', channel: 1, signal: -71, encrypted: true }, { ssid: 'Offenes-Beispiel', bssid: '00:00:5e:00:53:12', channel: 11, signal: -80, encrypted: false }] }];
const MODES = ['ap', 'repeater'];

function setMode(a) {
  if (!MODES.includes(a.mode)) return error('invalid');
  if (a.mode === 'repeater' && info.mode !== 'repeater' && !(a.upstream_ssid && a.upstream_key?.length >= 8)) return error('invalid');
  guest.enabled = false;
  info.mode = a.mode;
  return ok;
}

const methods = {
  'tppeak.set_mode': setMode,
  'tppeak.setup_apply': (a) => { const r = setMode(a); if (r === ok) info.configured = true; return r; },
  'tppeak.set_admin_password': () => ok,
  'tppeak.status.get': () => {
    const s = (Date.now() - started) / 1000;
    const wave = (period, phase) => (Math.sin(s / period + phase) + 1) / 2;
    counters.total += 400;
    counters.busy += Math.round(400 * (0.15 + 0.5 * wave(7, 0)));
    counters.rx += Math.round(2 * (100000 + 1500000 * wave(11, 1) * Math.random()));
    counters.tx += Math.round(2 * (20000 + 300000 * wave(5, 2) * Math.random()));
    return [0, { uptime: 93600 + s, load: ['0.35', '0.28', '0.22'], cpu: { total: counters.total, busy: counters.busy },
      memory: { total: 28 * 1048576, available: Math.round((7 + 2 * wave(23, 0)) * 1048576) }, net: { rx: counters.rx, tx: counters.tx } }];
  },
  'tppeak.devices.list': () => [0, { devices, allowlist_only: allowOnly, mode: info.mode }],
  'tppeak.devices.history': (a) => {
    const t = now();
    const online = devices.find((x) => x.mac === a.mac)?.online;
    return [0, { now: t, first: t - 300000, periods: [[t - 70000, t - 52000], [t - 9000, online ? t : t - 7000]] }];
  },
  'tppeak.devices.set_allowlist': (a) => {
    if (a.enabled && !devices.some((d) => d.policy === 'allow')) return error('allow_empty');
    allowOnly = a.enabled;
    return ok;
  },
  'tppeak.devices.set': (a) => {
    const d = devices.find((x) => x.mac === a.mac);
    if (!d) return error('invalid');
    if (allowOnly && !devices.some((x) => (x === d ? a.policy : x.policy) === 'allow')) return error('last_allowed');
    Object.assign(d, { alias: a.alias, category: a.category, policy: a.policy });
    return ok;
  },
  'tppeak.upstream.scan': () => (info.configured ? error('configured') : ok2()),
  'tppeak.upstream.scan_admin': () => ok2(),
  'tppeak.radios.get': () => [0, { mode: info.mode, radios: [radio], time: clock(), time_synced: true, zone, zones: ['Europe/Berlin', 'Europe/London', 'UTC'] }],
  'tppeak.radios.set': (a) => { if (a.radio !== radio.id) return error('invalid'); radio.enabled = a.enabled; return ok; },
  'tppeak.radios.set_schedule': (a) => { if (a.radio !== radio.id) return error('invalid'); Object.assign(radio.schedule, { enabled: a.enabled, windows: a.windows }); return ok; },
  'tppeak.radios.set_channel': (a) => {
    if (info.mode === 'repeater' || a.radio !== radio.id || !['auto', ...radio.channels].includes(a.channel)) return error('invalid');
    radio.channel = a.channel;
    return ok;
  },
  'tppeak.radios.set_timezone': (a) => { zone = a.zone; return ok; },
  'tppeak.radios.scan': () => { if (scan.finish) return error('busy'); scan.finish = Date.now() + 3500; return ok; },
  'tppeak.radios.scan_get': () => {
    if (scan.finish && Date.now() >= scan.finish) {
      scan.finish = 0;
      scan.result = { time: now(), radio: radio.id, band: '2g', error: null, total: 4, recommended: '11',
        aps: [{ channel: 1, signal: -48 }, { channel: 1, signal: -66 }, { channel: 6, signal: -55 }, { channel: 6, signal: -70 }],
        channels: { 1: { count: 2, strongest: -48 }, 6: { count: 2, strongest: -55 } } };
    }
    return [0, { running: scan.finish > 0, result: scan.result }];
  },
  'tppeak.schedules.get': () => [0, { time: clock(), time_synced: true, entries: [
    { kind: 'radio', id: radio.id, name: radio.band, enabled: radio.schedule.enabled && radio.schedule.windows.length > 0, windows: radio.schedule.windows, active: radio.schedule.holding }] }],
  'tppeak.guest.get': () => [0, { ...guest, mode: info.mode }],
  'tppeak.guest.set': (a) => {
    if (info.mode !== 'ap') return error('invalid');
    Object.assign(guest, { enabled: a.enabled }, a.enabled ? { ssid: a.ssid, has_key: true } : {});
    return ok;
  },
  'tppeak.security.get': () => {
    const unknown = security.enabled ? devices.filter((d) => !d.guest && !security.known.includes(d.mac)).map((d) => ({ mac: d.mac, ip: d.ip, hostname: d.hostname, online: d.online, first_seen: now() - 5400 })) : [];
    const failed = { supported: true, count: 2, recent: [{ time: 'Tue Dec  1 10:12:41 2026', ip: '192.0.2.44' }] };
    return [0, { enabled: security.enabled, threshold: security.threshold, unknown, failed, alert: security.enabled && (unknown.length > 0 || failed.count >= security.threshold) }];
  },
  'tppeak.security.set': (a) => { Object.assign(security, { enabled: a.enabled, threshold: a.threshold }); return ok; },
  'tppeak.security.acknowledge': (a) => { security.known.push(a.mac); return ok; },
  'tppeak.security.acknowledge_all': () => { security.known.push(...devices.filter((d) => !d.guest).map((d) => d.mac)); return ok; },
  'tppeak.backup.create': () => [0, { content: JSON.stringify({ format: 'tppeak-backup', schema: 1, device: info.device, version: info.version, created: now(), mode: info.mode, files: {} }) }],
  'tppeak.backup.restore': () => { info.configured = true; return ok; },
  'tppeak.peers.get': () => {
    if (peers.finish && Date.now() >= peers.finish) {
      Object.assign(peers, { finish: 0, updated: now(), list: [{ name: 'wohnzimmer', ip: '192.168.1.21', device: 'xiaomi-r4a', version: '0.1.0', mode: 'ap', configured: true }] });
    }
    return [0, { announce: peers.announce, installed: true, running: peers.finish > 0, peers: peers.list, updated: peers.updated, error: null, max_peers: 16 }];
  },
  'tppeak.peers.set': (a) => { peers.announce = a.announce; return ok; },
  'tppeak.peers.scan': () => { if (peers.finish) return error('busy'); peers.finish = Date.now() + 4000; return ok; },
  'tppeak.system.get': () => [0, { hostname, model: 'TP-Link TL-WA850RE (Vorschau)', release: 'OpenWrt (Vorschau, Version offen)', kernel: '–', version: info.version, mode: info.mode, flash: { total: 640, free: 320 } }],
  'tppeak.system.set_hostname': (a) => { hostname = a.hostname; return ok; },
  'tppeak.system.reboot': () => ok,
  'tppeak.system.factory_reset': (a) => (a.password === 'beispielpasswort' ? ok : error('auth')),
  'tppeak.system.log': () => [0, { lines: ['Tue Dec  1 22:00:05 2026 kern.info kernel: br-lan: port 2(wlan0) entered forwarding state'] }],
};

export function rpc([session, object, method, args]) {
  if (object === 'session' && method === 'login') return [0, { ubus_rpc_session: SESSION }];
  if (object === 'tppeak' && method === 'info') return [0, info];
  if (session !== SESSION) return [6];
  return methods[`${object}.${method}`]?.(args ?? {}) ?? [3];
}
