// node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import modules from '../files/www/tppeak/js/modules/registry.js';
import core from '../files/www/tppeak/js/i18n/core.js';
import wizard from '../files/www/tppeak/js/setup/wizard.js';
import windowStrings from '../files/www/tppeak/js/i18n/windows.js';
import { checkSetup } from '../files/www/tppeak/js/core/validate.js';
import { cpuPercent, memoryPercent, bitRate, niceMax, formatRate, formatDuration } from '../files/www/tppeak/js/core/metrics.js';
import { timeline } from '../files/www/tppeak/js/core/presence.js';
import { encodeWindow, decodeWindow, formatDays } from '../files/www/tppeak/js/core/schedule.js';
import { validIpv4, validMac } from '../files/www/tppeak/js/core/validate.js';
import { groupOf, groupDevices, layout } from '../files/www/tppeak/js/core/netmap.js';
import { peerUrl } from '../files/www/tppeak/js/modules/peers/index.js';
import { safeReleaseUrl } from '../files/www/tppeak/js/modules/update/index.js';
import { validHostname } from '../files/www/tppeak/js/modules/system/index.js';
import { ZONES } from '../files/www/tppeak/js/core/zones.js';
import { layout as channelLayout, strength, WIDTH, PLOT, COLORS } from '../files/www/tppeak/js/core/chanmap.js';
import { buildMatrix } from '../files/www/tppeak/js/core/qr.js';
import { inspectBackup } from '../files/www/tppeak/js/core/backupfile.js';

const www = fileURLToPath(new URL('../files/www/tppeak', import.meta.url));
const walk = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

test('Deutsch und Englisch haben dieselben Schlüssel', () => {
  for (const s of [core, wizard.strings, windowStrings, ...modules.map((m) => m.strings)])
    assert.deepEqual(Object.keys(s.de).sort(), Object.keys(s.en).sort());
});

test('jeder Modulordner ist registriert, Anforderungen 3-19 sind abgedeckt', () => {
  assert.deepEqual(modules.map((m) => m.id).sort(), readdirSync(join(www, 'js/modules'), { withFileTypes: true })
    .filter((e) => e.isDirectory()).map((e) => e.name).sort());
  const reqs = new Set(modules.map((m) => m.req));
  for (let n = 3; n <= 19; n++) assert.ok(reqs.has(n), `Anforderung ${n} fehlt`);
});

test('nichts unter files/ wird durch .gitignore verschluckt', () => {
  const ignored = execFileSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard', '--', 'files'],
    { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' });
  assert.equal(ignored.trim(), '');
});

test('ucode: jede exportierte Funktion endet mit "};"', () => {
  const dir = fileURLToPath(new URL('../files/usr/share', import.meta.url));
  for (const file of walk(dir).filter((f) => f.endsWith('.uc'))) {
    for (const block of readFileSync(file, 'utf8').split(/^export function /m).slice(1)) {
      const first = block.split('\n')[0];
      // Einzeiler enden in der ersten Zeile, sonst zählt die erste "}" ganz links.
      const end = first.endsWith('{') ? (block.match(/^\}.*$/m)?.[0] ?? '') : first;
      assert.ok(end.endsWith('};'), `${file}: export function ${block.split('(')[0]} ohne Semikolon`);
    }
  }
});

test('kein innerHTML und Verwandte (fremde Gerätenamen)', () => {
  for (const f of walk(www).filter((f) => f.endsWith('.js')))
    assert.doesNotMatch(readFileSync(f, 'utf8'), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(/, f);
});

test('Prüfung des Assistenten', () => {
  const ok = { mode: 'ap', hostname: 'tppeak', country: 'DE', zone: 'UTC', ssid: 'Beispiel', wifi_key: 'x'.repeat(12), admin_password: 'y'.repeat(12) };
  assert.equal(checkSetup(ok), null);
  assert.equal(checkSetup({ ...ok, admin_password: ok.wifi_key }), 'setup.err_same');
  assert.equal(checkSetup({ ...ok, hostname: 'a b' }), 'setup.err_hostname');
  assert.equal(checkSetup({ ...ok, ssid: 'ä'.repeat(17) }), 'setup.err_ssid');
  assert.equal(checkSetup({ ...ok, wifi_key: 'kurz' }), 'setup.err_wifi_key');
});

test('Oberfläche bleibt unter dem Flash-Budget von 300 KiB', () => {
  const size = walk(www).reduce((n, f) => n + statSync(f).size, 0);
  console.log(`# UI unkomprimiert: ${(size / 1024).toFixed(1)} KiB`);
  assert.ok(size < 300 * 1024);
});

test('Vorprüfung von Sicherungsdateien', () => {
  const ok = { format: 'tppeak-backup', schema: 1, device: 'xiaomi-r4a', version: '0.1.0', created: 1, mode: 'ap', files: {} };
  const check = (change) => inspectBackup(JSON.stringify({ ...ok, ...change }));
  assert.equal(check({}).mode, 'ap');
  for (const bad of [{ device: 'anderes' }, { schema: 2 }, { mode: 'x' }, { format: 'x' }, { files: 'x' }, { pad: 'x'.repeat(50000) }])
    assert.equal(check(bad), null);
  assert.equal(inspectBackup('kein json'), null);
  // verschlüsselte Hülle: Betriebsart und Zeit sind erst nach dem Entschlüsseln bekannt
  const enc = { format: 'tppeak-backup-encrypted', schema: 1, cipher: 'aes-256-cbc', kdf: 'pbkdf2-sha256', iter: 200000, data: 'QUJD' };
  assert.deepEqual(inspectBackup(JSON.stringify(enc)), { mode: null, created: 0, version: '', encrypted: true });
  assert.equal(inspectBackup(JSON.stringify({ ...enc, schema: 2 })), null);
  assert.equal(inspectBackup(JSON.stringify({ ...enc, data: '' })), null);
  assert.equal(inspectBackup(JSON.stringify({ ...enc, data: 'x'.repeat(66000) })), null);
  assert.equal(inspectBackup(JSON.stringify({ ...enc, data: 'x'.repeat(60000) })).encrypted, true);
});

test('Rechenfunktionen der Startseite', () => {
  assert.equal(cpuPercent({ total: 100, busy: 10 }, { total: 300, busy: 60 }), 25);
  assert.equal(cpuPercent({ total: 100, busy: 10 }, { total: 100, busy: 10 }), null);
  assert.equal(memoryPercent({ total: 200, available: 50 }), 75);
  assert.equal(memoryPercent({ total: 0, available: 0 }), null);
  assert.equal(bitRate(1000, 3000, 2), 8000);
  assert.equal(bitRate(3000, 1000, 2), null);
  assert.deepEqual([0, 1000, 1001, 4200000].map((v) => niceMax(v, 1000)), [1000, 1000, 2000, 5000000]);
  assert.equal(formatRate(2500000, 'de'), '2,5 Mbit/s');
  assert.equal(formatRate(0, 'de'), '0 bit/s');
  assert.equal(formatDuration(90061), '1 d 1 h 1 min');
});

test('Anwesenheitsbalken', () => {
  const now = 200000;
  const bars = timeline([[1, 2], [now - 90000, now - 43200], [now - 8640, now], [now, now]], now);
  assert.equal(bars.length, 3);
  assert.equal(bars[0].left, 0);
  assert.equal(bars[0].width, 50);
  assert.deepEqual([bars[1].left, bars[1].width], [90, 10]);
  for (const b of bars) assert.ok(b.left >= 0 && b.left + b.width <= 100.0001 && b.width > 0);
  assert.deepEqual(timeline(undefined, now), []);
});

test('Zeitfenster-Schreibweise', () => {
  assert.equal(encodeWindow({ days: [5, 1, 1], from: '23:00', to: '06:00' }), '15 23:00-06:00');
  assert.deepEqual(decodeWindow('15 23:00-06:00'), { days: [1, 5], from: '23:00', to: '06:00' });
  for (const bad of [{ days: [], from: '01:00', to: '02:00' }, { days: [1], from: '01:00', to: '01:00' }, { days: [8], from: '01:00', to: '02:00' }, { days: [1], from: '24:00', to: '02:00' }, { days: [1], from: '', to: '02:00' }])
    assert.equal(encodeWindow(bad), null);
  assert.equal(decodeWindow('x'), null);
});

test('IP- und MAC-Prüfung', () => {
  for (const ok of ['192.168.1.10', '10.0.0.1', '0.0.0.0', '255.255.255.255']) assert.ok(validIpv4(ok), ok);
  for (const bad of ['', '1.2.3', '1.2.3.4.5', '256.1.1.1', '01.2.3.4', '1.2.3.04', ' 1.2.3.4', '1.2.3.4 ', 'a.b.c.d']) assert.ok(!validIpv4(bad), bad);
  assert.ok(validMac('00:00:5e:00:53:01'));
  assert.ok(!validMac('00:00:5E:00:53:01') && !validMac('00:00:5e:00:53'));
});

test('Netzwerkkarte: Gruppen und Layout', () => {
  const dev = (mac, extra = {}) => ({ mac, online: true, alias: mac, ...extra });
  assert.equal(groupOf(dev('a')), 'lan');
  assert.equal(groupOf(dev('a', { link: '5g' })), '5g');
  assert.equal(groupOf(dev('a', { link: '5g', guest: true })), 'guest');
  assert.equal(groupOf(dev('a', { link: 'seltsam' })), 'lan');
  const devices = [dev('b', { link: '2g' }), dev('a'), dev('c', { online: false }), dev('d', { guest: true })];
  const label = (d) => d.alias;
  assert.deepEqual(groupDevices(devices, label).map((g) => g.key), ['lan', '2g', 'guest']);
  assert.equal(groupDevices(devices, label, true).find((g) => g.key === 'lan').devices.length, 2);
  assert.equal(groupDevices(devices, label, true).find((g) => g.key === 'lan').devices[0].online, true);

  const many = Array.from({ length: 20 }, (_, i) => dev(String(i).padStart(2, '0'), { link: i % 2 ? '5g' : '2g' }));
  for (const width of [320, 600, 900, 1400]) {
    const plan = layout(groupDevices(many.concat(devices), label), width);
    assert.ok(plan.height >= 240);
    for (const g of plan.groups) {
      assert.ok(g.devices.length <= 8);
      for (const p of g.devices) {
        assert.ok(p.x - p.width / 2 >= -0.001 && p.x + p.width / 2 <= width + 0.001, 'Gerät liegt innerhalb der Breite');
        assert.ok(p.y + 18 <= plan.height);
      }
      const ys = g.devices.map((p) => p.y);
      assert.deepEqual(ys, [...ys].sort((x, y) => x - y));
      assert.equal(new Set(ys).size, ys.length);
    }
  }
  assert.deepEqual(layout([], 800).groups, []);
});

test('QR-Code: eingebundene Bibliothek ist unverändert und die Matrix ist stimmig', () => {
  const file = fileURLToPath(new URL('../files/www/tppeak/js/vendor/qrcode-generator/qrcode.js', import.meta.url));
  const source = readFileSync(file);
  assert.equal(createHash('sha256').update(source).digest('hex'), '18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780');
  const mod = { exports: {} };
  new Function('module', 'exports', source.toString('utf8'))(mod, mod.exports);
  const qrcode = mod.exports;

  const config = ['[Interface]', 'PrivateKey = ' + 'A'.repeat(43) + '=', 'Address = 10.200.200.2/32', 'DNS = 192.168.1.1', '', '[Peer]',
    'PublicKey = ' + 'B'.repeat(43) + '=', 'PresharedKey = ' + 'C'.repeat(43) + '=', 'Endpoint = mein-heimnetz.example.org:51820',
    'AllowedIPs = 0.0.0.0/0, ::/0', 'PersistentKeepalive = 25', ''].join('\n');
  const m = buildMatrix(qrcode, config);
  assert.ok(m, 'passt in einen QR-Code');
  assert.equal((m.size - 17) % 4, 0, 'Größe = 17 + 4 * Version');
  assert.ok(m.size <= 177);
  const finder = (r0, c0) => {
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
      const edge = r === 0 || r === 6 || c === 0 || c === 6;
      const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      assert.equal(m.dark(r0 + r, c0 + c), edge || core, `Suchmuster ${r0},${c0} Punkt ${r},${c}`);
    }
  };
  finder(0, 0); finder(0, m.size - 7); finder(m.size - 7, 0);
  // Zeitmuster: abwechselnd dunkel/hell zwischen den Suchmustern
  for (let i = 8; i < m.size - 8; i++) { assert.equal(m.dark(6, i), i % 2 === 0); assert.equal(m.dark(i, 6), i % 2 === 0); }
  assert.equal(buildMatrix(qrcode, 'x'.repeat(5000)), null, 'zu lange Texte werden abgelehnt');
});

test('Zeitpläne: Tage als Kurztext', () => {
  const names = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  assert.equal(formatDays([1, 2, 3, 4, 5], names), 'Mo–Fr');
  assert.equal(formatDays([6, 7], names), 'Sa, So');
  assert.equal(formatDays([1, 3, 4, 5, 7], names), 'Mo, Mi–Fr, So');
  assert.equal(formatDays([5, 1, 1], names), 'Mo, Fr');
  assert.equal(formatDays([1, 2, 3, 4, 5, 6, 7], names), null);
});

test('Peers: Link nur aus privaten IPv4-Adressen', () => {
  assert.equal(peerUrl('192.168.1.21'), 'http://192.168.1.21/');
  assert.equal(peerUrl('10.0.0.5'), 'http://10.0.0.5/');
  assert.equal(peerUrl('172.20.1.1'), 'http://172.20.1.1/');
  for (const bad of ['8.8.8.8', '172.32.0.1', '127.0.0.1', '192.168.001.5', '192.168.1.256', 'example.org', 'javascript:alert(1)', '192.168.1.1/evil', '', null, undefined])
    assert.equal(peerUrl(bad), null, String(bad));
});

test('Updates: Link nur auf das TPPeak-Repo', () => {
  for (const ok of ['https://github.com/Snippe187/TPPeak', 'https://github.com/Snippe187/TPPeak/releases/tag/v0.2.0'])
    assert.equal(safeReleaseUrl(ok), ok);
  for (const bad of ['http://github.com/Snippe187/TPPeak', 'https://github.com/Anderer/TPPeak', 'https://github.com.evil.example/Snippe187/TPPeak',
    'javascript:alert(1)', 'https://github.com/Snippe187/TPPeak2', 'https://github.com/Snippe187/TPPeak/<x>', '', null, undefined])
    assert.equal(safeReleaseUrl(bad), null, String(bad));
});

test('System: Hostname-Prüfung', () => {
  for (const ok of ['tppeak', 'a', 'Buero-2', 'x'.repeat(32)]) assert.ok(validHostname(ok), ok);
  for (const bad of ['', '-a', 'a-', 'a b', 'a_b', 'a.b', 'x'.repeat(33), 'ä', '-', null, undefined]) assert.ok(!validHostname(bad), String(bad));
});

test('Zeitzonen: Oberfläche und Backend haben dieselbe Liste', () => {
  const source = readFileSync(fileURLToPath(new URL('../files/usr/share/ucode/tppeak/zones.uc', import.meta.url)), 'utf8');
  const backend = [...source.matchAll(/^\t'([A-Za-z/]+)':/gm)].map((m) => m[1]);
  assert.deepEqual([...ZONES].sort(), backend.sort());
  assert.equal(checkSetup({ mode: 'ap', hostname: 'tppeak', country: 'DE', zone: 'Mars/Base', ssid: 'x', wifi_key: 'abcdefgh', admin_password: 'abcdefghij1' }), 'setup.err_zone');
  assert.equal(checkSetup({ mode: 'ap', hostname: 'tppeak', country: 'DE', zone: 'UTC', ssid: 'x', wifi_key: 'abcdefgh', admin_password: 'abcdefghij1' }), null);
});

test('Handy: Web-App-Manifest, Symbole und Kopfzeile', () => {
  const html = readFileSync(fileURLToPath(new URL('../files/www/tppeak/index.html', import.meta.url)), 'utf8');
  for (const needle of ['rel="manifest" href="manifest.json"', 'rel="apple-touch-icon"', 'name="theme-color"', 'name="viewport"'])
    assert.ok(html.includes(needle), needle);
  const base = new URL('../files/www/tppeak/', import.meta.url);
  const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('manifest.json', base))));
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.start_url && manifest.scope && manifest.short_name);
  assert.ok(manifest.icons.length >= 1);
  for (const icon of manifest.icons) {
    const png = readFileSync(fileURLToPath(new URL(icon.src, base)));
    assert.equal(png.subarray(1, 4).toString(), 'PNG', icon.src);
    const [w, h] = icon.sizes.split('x').map(Number);
    assert.equal(png.readUInt32BE(16), w, `${icon.src} Breite`);
    assert.equal(png.readUInt32BE(20), h, `${icon.src} Höhe`);
  }
  const touch = readFileSync(fileURLToPath(new URL('img/apple-touch-icon.png', base)));
  assert.equal(touch.readUInt32BE(16), 180);
});

test('Kanalgrafik: Geometrie', () => {
  assert.equal(strength(-20), 1);
  assert.equal(strength(-100), 0);
  assert.equal(strength(-60), 0.5);
  assert.equal(strength(-10), 1);
  assert.equal(strength(-120), 0);
  assert.equal(strength('x'), 0);
  const two = channelLayout({ band: '2g', allowed: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'], aps: [{ channel: 6, signal: -50 }, { channel: 13, signal: -70 }, { channel: 40, signal: -60 }], recommended: '11', current: '6' });
  assert.equal(two.axis.length, 13);
  assert.equal(two.humps.length, 2, 'Kanal 40 gehört nicht auf die 2,4-GHz-Achse');
  assert.ok(Math.abs(two.humps[0].half - 2 * (two.axis[1].x - two.axis[0].x)) < 1e-9, 'Breite: zwei Kanäle je Seite');
  assert.ok(two.recommended.x > two.current.x);
  for (const hmp of two.humps) assert.ok(hmp.height >= 0 && hmp.height <= PLOT && hmp.x - hmp.half >= -1 && hmp.x + hmp.half <= WIDTH + 1);
  const five = channelLayout({ band: '5g', allowed: ['36', '40', '44', '48'], aps: [{ channel: 36, signal: -40 }, { channel: 100, signal: -80 }], recommended: '40', current: 'auto' });
  assert.deepEqual(five.axis.map((a) => a.channel), [36, 40, 44, 48, 100]);
  assert.equal(five.axis.find((a) => a.channel === 100).allowed, false);
  assert.equal(five.current, null);
  assert.equal(channelLayout({ band: '5g', allowed: ['36'], aps: [], recommended: null }).recommended, null);
  // verschiedene Netze bekommen verschiedene Farben
  assert.equal(new Set(COLORS).size, COLORS.length);
  const many = channelLayout({ band: '2g', allowed: ['1', '6', '11'], aps: COLORS.map((_, i) => ({ channel: 1 + i, signal: -50 })), recommended: null });
  assert.equal(new Set(many.humps.map((x) => x.color)).size, COLORS.length);
});

test('Bewegung: Animationen respektieren "weniger Bewegung", Navigation ist auf dem Handy wischbar', () => {
  const css = readFileSync(fileURLToPath(new URL('../files/www/tppeak/css/theme.css', import.meta.url)), 'utf8');
  assert.match(css, /@keyframes rise/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\*,\*::before,\*::after\{animation-duration:\.01ms!important/);
  assert.match(css, /@media\(max-width:760px\)\{\s*nav\{position:sticky/);
  assert.match(css, /min-height:44px/); // Tippflächen auf dem Handy
});

test('Android-App: Seite blendet ihre Navigation aus, wenn die App sie lädt', () => {
  const css = readFileSync(fileURLToPath(new URL('../files/www/tppeak/css/theme.css', import.meta.url)), 'utf8');
  const app = readFileSync(fileURLToPath(new URL('../files/www/tppeak/js/app.js', import.meta.url)), 'utf8');
  assert.match(css, /\.in-app nav\{display:none\}/);
  assert.match(app, /TPPeakApp/);
  assert.match(app, /classList\.add\('in-app'\)/);
});
