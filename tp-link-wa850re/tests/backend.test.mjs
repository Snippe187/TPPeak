// node --test tests/backend.test.mjs – prüft die Shell-Bibliothek gegen ein nachgestelltes `uci` (kein echtes Gerät, kein jshn).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const fwd = (p) => p.split('\\').join('/');
const lib = fwd(fileURLToPath(new URL('../files/usr/lib/tppeak/netmode.sh', import.meta.url)));
const dir = mkdtempSync(join(tmpdir(), 'tppeak-'));
const unixPath = (p) => fwd(p).replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);
const out = fwd(join(dir, 'batch.txt'));
writeFileSync(join(dir, 'uci'), `#!/bin/sh\ncat >> "${out}"\n`);
chmodSync(join(dir, 'uci'), 0o755);
const sh = (code) => execFileSync('sh', ['-c', `PATH="${unixPath(dir)}:$PATH"; . "${lib}"; ${code}`], { encoding: 'utf8' });
const ok = (code) => { try { sh(code); return true; } catch { return false; } };
const batch = (args) => { rmSync(out, { force: true }); sh(`tp_write_mode ${args}`); return readFileSync(out, 'utf8').split('\n'); };
test.after(() => rmSync(dir, { recursive: true, force: true }));

test('Prüfungen wie in der Oberfläche', () => {
  assert.ok(ok(`tp_valid_ssid 'Mein WLAN'`) && !ok(`tp_valid_ssid ''`) && !ok(`tp_valid_ssid '${'a'.repeat(33)}'`));
  assert.ok(ok(`tp_valid_key 'abcdefgh'`) && !ok(`tp_valid_key 'kurz'`) && !ok(`tp_valid_key '${'a'.repeat(64)}'`));
  assert.ok(ok(`tp_valid_admin_pw '0123456789'`) && !ok(`tp_valid_admin_pw '123456789'`));
  assert.ok(ok(`tp_valid_hostname tppeak`) && !ok(`tp_valid_hostname '-x'`) && !ok(`tp_valid_hostname 'a b'`));
  assert.ok(ok(`tp_valid_country DE`) && !ok(`tp_valid_country de`));
});

test('Zeitzonen: feste Liste', () => {
  assert.equal(sh('tp_tz Europe/Berlin').trim(), 'CET-1CEST,M3.5.0,M10.5.0/3');
  assert.equal(ok('tp_tz "Mars/Base"'), false);
});

test('Anführungszeichen im Passwort bleiben erhalten', () => {
  assert.equal(sh(`tp_q "it's"`), ["'it'", String.fromCharCode(92), "''s'"].join(""));
});

test('Access Point: DHCP-Client, kein Relay, kein Haupt-WLAN', () => {
  const b = batch(`ap 'Heim' 'geheim123' '' '' DE`);
  assert.ok(b.includes('set network.lan.proto=dhcp'));
  assert.ok(b.includes('delete wireless.tppeak_sta') && b.includes('delete network.stabridge'));
  assert.ok(b.includes(`set wireless.tppeak_ap.ssid='Heim'`) && b.includes(`set wireless.radio0.country='DE'`));
  assert.ok(!b.some((l) => l.includes('mode=sta')));
});

test('Repeater: Station auf frei gewähltes Haupt-WLAN, Relay über lan und wwan', () => {
  const b = batch(`repeater 'Heim-Repeater' 'geheim123' 'Nachbar WLAN' 'nachbar-key' DE`);
  assert.ok(b.includes(`set wireless.tppeak_sta.ssid='Nachbar WLAN'`) && b.includes(`set wireless.tppeak_sta.key='nachbar-key'`));
  assert.ok(b.includes('set network.stabridge.proto=relay') && b.includes('add_list network.stabridge.network=wwan'));
  assert.ok(b.includes('set network.lan.proto=static') && b.includes(`set tppeak.main.mode='repeater'`));
});

test('Plugins: Syntax, ACL und Paketliste passen zusammen', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  for (const f of ['files/usr/libexec/rpcd/tppeak', 'files/usr/libexec/rpcd/tppeak.status', 'files/usr/libexec/rpcd/tppeak.upstream', 'files/usr/lib/tppeak/netmode.sh', 'build/build.sh'])
    execFileSync('sh', ['-n', join(root, f)]);
  const acl = JSON.parse(readFileSync(join(root, 'files/usr/share/rpcd/acl.d/tppeak.json'), 'utf8')).tppeak;
  assert.deepEqual(acl.read.ubus['tppeak.upstream'], ['scan_admin']);
  assert.ok(acl.write.ubus.tppeak.includes('set_mode'));
  const pk = readFileSync(join(root, 'build/packages.txt'), 'utf8');
  for (const p of ['relayd', 'rpcd-mod-iwinfo']) assert.match(pk, new RegExp(`^${p}$`, 'm'));
});
