// node --test tests/ui.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import modules from '../files/www/tppeak/js/modules/registry.js';
import core from '../files/www/tppeak/js/i18n/core.js';
import wizard from '../files/www/tppeak/js/setup/wizard.js';
import windowStrings from '../files/www/tppeak/js/i18n/windows.js';
import { checkSetup } from '../files/www/tppeak/js/core/validate.js';
import { inspectBackup } from '../files/www/tppeak/js/core/backupfile.js';
import { rpc, info } from '../dev/mock-api.mjs';

const www = fileURLToPath(new URL('../files/www/tppeak', import.meta.url));
const walk = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const scripts = walk(www).filter((f) => f.endsWith('.js'));
const source = (f) => readFileSync(f, 'utf8');
const all = [core, wizard.strings, windowStrings, ...modules.map((m) => m.strings)];

test('Deutsch und Englisch haben dieselben Schlüssel', () => {
  for (const s of all) assert.deepEqual(Object.keys(s.de).sort(), Object.keys(s.en).sort());
});

test('genau die Module, die das Gerät tragen soll', () => {
  const ids = modules.map((m) => m.id).sort();
  assert.deepEqual(ids, ['backup', 'devices', 'guest', 'home', 'netmap', 'peers', 'radios', 'schedules', 'security', 'system']);
  assert.deepEqual(readdirSync(join(www, 'js/modules'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort(), ids);
});

test('alle Importe zeigen auf vorhandene Dateien', () => {
  for (const f of scripts)
    for (const m of source(f).matchAll(/(?:from|import\()\s*'(\.[^']+)'/g)) assert.ok(statSync(resolve(dirname(f), m[1])).isFile(), `${f}: ${m[1]}`);
});

test('jeder fest geschriebene Textschlüssel existiert', () => {
  const strings = { core, setup: wizard.strings, windows: windowStrings, ...Object.fromEntries(modules.map((m) => [m.id, m.strings])) };
  for (const f of scripts)
    for (const m of source(f).matchAll(/\bt\('([a-z]+)\.([A-Za-z0-9_]+)'/g)) assert.ok(strings[m[1]]?.de[m[2]] !== undefined, `${f}: ${m[1]}.${m[2]}`);
});

test('jede Methode, die die Oberfläche aufruft, kennt das Mock-Backend', () => {
  info.configured = true;
  const [, login] = rpc(['0', 'session', 'login', {}]);
  const calls = new Set();
  for (const f of scripts)
    for (const m of source(f).matchAll(/\.call\('(tppeak[.a-z]*)', '([a-z_]+)'/g)) calls.add(`${m[1]} ${m[2]}`);
  assert.ok(calls.size > 20);
  for (const c of calls) {
    const [object, method] = c.split(' ');
    assert.notEqual(rpc([login.ubus_rpc_session, object, method, {}])[0], 3, c);
  }
});

test('Mock: ein Funkmodul, kein Router-Modus, Grenzen im Repeater-Modus', () => {
  const [, { ubus_rpc_session: s }] = rpc(['0', 'session', 'login', {}]);
  const call = (object, method, args = {}) => rpc([s, object, method, args])[1];
  assert.equal(rpc(['falsch', 'tppeak.system', 'get', {}])[0], 6);
  assert.deepEqual(call('tppeak.radios', 'get').radios.map((r) => r.band), ['2g']);
  assert.equal(call('tppeak', 'set_mode', { mode: 'router' }).error, 'invalid');
  assert.equal(call('tppeak', 'set_mode', { mode: 'repeater' }).error, 'invalid');
  assert.ok(call('tppeak', 'set_mode', { mode: 'repeater', upstream_ssid: 'Beispiel', upstream_key: 'x'.repeat(8) }).ok);
  assert.equal(call('tppeak.guest', 'set', { enabled: true }).error, 'invalid');
  assert.equal(call('tppeak.radios', 'set_channel', { radio: 'radio0', channel: '6' }).error, 'invalid');
  assert.ok(call('tppeak', 'set_mode', { mode: 'ap' }).ok);
});

test('Prüfung des Assistenten', () => {
  const ok = { mode: 'ap', hostname: 'tppeak', country: 'DE', zone: 'UTC', ssid: 'Beispiel', wifi_key: 'x'.repeat(12), admin_password: 'y'.repeat(12) };
  assert.equal(checkSetup(ok), null);
  assert.equal(checkSetup({ ...ok, mode: 'router' }), 'setup.err_mode');
  const rep = { ...ok, mode: 'repeater', upstream_ssid: 'Heim', upstream_key: 'z'.repeat(10) };
  assert.equal(checkSetup(rep), null);
  assert.equal(checkSetup({ ...rep, upstream_ssid: '' }), 'setup.err_upstream_ssid');
  assert.equal(checkSetup({ ...rep, upstream_key: 'kurz' }), 'setup.err_upstream_key');
  assert.equal(checkSetup({ ...rep, upstream_key: ok.admin_password }), 'setup.err_same');
});

test('Sicherungen: nur die eigenen, unverschlüsselt', () => {
  const ok = { format: 'tppeak-backup', schema: 1, device: 'tl-wa850re', mode: 'repeater', files: {} };
  const check = (change) => inspectBackup(JSON.stringify({ ...ok, ...change }));
  assert.equal(check({}).mode, 'repeater');
  for (const bad of [{ device: 'xiaomi-r4a' }, { mode: 'router' }, { format: 'tppeak-backup-encrypted' }, { pad: 'x'.repeat(50000) }]) assert.equal(check(bad), null);
});

test('keine Reste weggefallener Funktionen und kein innerHTML', () => {
  for (const f of scripts) {
    assert.doesNotMatch(source(f), /tppeak\.(qos|wireguard|parental|adblock|leases|mesh|speedtest|update)\b|mode_router\b|5 GHz/, f);
    assert.doesNotMatch(source(f), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(/, f);
  }
});

test('Größe der Oberfläche (4 MB Flash)', () => {
  const files = walk(www);
  const size = files.reduce((n, f) => n + statSync(f).size, 0);
  const packed = files.reduce((n, f) => n + gzipSync(readFileSync(f)).length, 0);
  console.log(`# UI: ${(size / 1024).toFixed(1)} KiB, je Datei gepackt ${(packed / 1024).toFixed(1)} KiB`);
  assert.ok(size < 150 * 1024);
});
