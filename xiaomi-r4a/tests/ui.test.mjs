// node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import modules from '../files/www/tppeak/js/modules/registry.js';
import core from '../files/www/tppeak/js/i18n/core.js';
import wizard from '../files/www/tppeak/js/setup/wizard.js';
import { checkSetup } from '../files/www/tppeak/js/core/validate.js';
import { inspectBackup } from '../files/www/tppeak/js/core/backupfile.js';

const www = fileURLToPath(new URL('../files/www/tppeak', import.meta.url));
const walk = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

test('Deutsch und Englisch haben dieselben Schlüssel', () => {
  for (const s of [core, wizard.strings, ...modules.map((m) => m.strings)])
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
  const ok = { mode: 'ap', hostname: 'tppeak', country: 'DE', ssid: 'Beispiel', wifi_key: 'x'.repeat(12), admin_password: 'y'.repeat(12) };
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
});
