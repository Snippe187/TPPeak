// Prüft die Repo-Dokumentation: Pflichtdateien, Geräte-READMEs nach Vorlage, Versionen, Links, keine offensichtlichen Geheimnisse.
// Ausführen im Wurzelordner: node --test tests/docs.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const SKIP = new Set(['.git', 'node_modules', 'out', 'bin']);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
const files = walk(root);
const markdown = files.filter((f) => f.endsWith('.md') && !f.includes(`${join('js', 'vendor')}`));

// Geräteordner: oberste Ebene mit eigenem README, außer Dokumentation, Tests und GitHub-Dateien
const devices = readdirSync(root).filter((n) => !n.startsWith('.') && !['docs', 'tests', 'node_modules'].includes(n)
  && statSync(join(root, n)).isDirectory() && existsSync(join(root, n, 'README.md')));

test('Pflichtdateien sind vorhanden', () => {
  for (const f of ['README.md', 'LICENSE', 'CHANGELOG.md', 'SECURITY.md', 'CONTRIBUTING.md', '.github/PULL_REQUEST_TEMPLATE.md',
    '.github/ISSUE_TEMPLATE/config.yml', '.github/ISSUE_TEMPLATE/fehler.yml', '.github/ISSUE_TEMPLATE/wunsch.yml', 'docs/GERAETE-README-VORLAGE.md'])
    assert.ok(existsSync(join(root, f)), f);
  assert.match(read('LICENSE'), /^MIT License/);
  assert.ok(devices.length >= 2, `Geräteordner gefunden: ${devices}`);
});

test('Geräte-READMEs folgen der Vorlage (Abschnitte, Reihenfolge, Datum im Status)', () => {
  const sections = [/^## Gerät$/m, /^## Status \(\d{4}-\d{2}-\d{2}\)$/m, /^## Funktionen$/m, /^## Entwickeln ohne Gerät$/m, /^## Bauen$/m,
    /^## Installieren$/m, /^## Weitere Dokumente$/m];
  for (const d of devices) {
    const text = read(`${d}/README.md`);
    let last = -1;
    for (const re of sections) {
      const m = re.exec(text);
      assert.ok(m, `${d}: Abschnitt ${re} fehlt`);
      assert.ok(m.index > last, `${d}: Abschnitt ${re} steht in falscher Reihenfolge`);
      last = m.index;
    }
    assert.match(text.split('\n')[0], /^# TPPeak – /, `${d}: Überschrift`);
  }
});

test('Wurzel-README führt jedes Gerät in der Tabelle und verlinkt den Ordner', () => {
  const readme = read('README.md');
  for (const d of devices) assert.ok(readme.includes(`](${d}/README.md)`), `${d} fehlt in der Geräte-Tabelle`);
  assert.match(readme, /^## Geräte$/m);
});

test('Versionen stimmen überein (VERSION, update.json, CHANGELOG, Wurzel-README)', () => {
  for (const d of devices) {
    if (!existsSync(join(root, d, 'VERSION'))) continue; // Platzhalter ohne Code
    const version = read(`${d}/VERSION`).trim();
    assert.match(version, /^\d+\.\d+\.\d+$/, `${d}/VERSION`);
    assert.ok(read('CHANGELOG.md').includes(`## [${version}]`) || read('CHANGELOG.md').includes(`### [${version}]`), `${d}: ${version} fehlt im CHANGELOG`);
    assert.ok(read('README.md').includes(`| ${version} |`), `${d}: Version ${version} fehlt in der Wurzel-Tabelle`);
    if (existsSync(join(root, d, 'update.json'))) assert.equal(JSON.parse(read(`${d}/update.json`)).version, version, `${d}: update.json und VERSION weichen ab`);
  }
});

test('Funktionstabellen nutzen nur die vereinbarten Werte für Container und Gerät', () => {
  for (const d of devices) {
    const text = read(`${d}/README.md`);
    const table = text.split(/^## Funktionen$/m)[1]?.split(/^## /m)[0] ?? '';
    const header = table.split('\n').find((l) => /^\| *(Nr\.|Funktion)/.test(l));
    if (!header || !/Container/.test(header)) continue; // Platzhalter-Tabellen haben nur die beiden Spalten
    const cols = header.split('|').slice(1, -1).map((c) => c.trim());
    const iContainer = cols.indexOf('Container');
    const iDevice = cols.indexOf('Gerät');
    assert.ok(iContainer >= 0 && iDevice >= 0, `${d}: Spalten Container und Gerät`);
    for (const row of table.split('\n').filter((l) => /^\| *\d+ *\|/.test(l))) {
      const cells = row.split('|').slice(1, -1).map((c) => c.trim());
      assert.ok(['ja', 'teilweise', '–'].includes(cells[iContainer]), `${d}: Container-Wert „${cells[iContainer]}“ in ${row.slice(0, 40)}`);
      assert.ok(['ja', 'teilweise', '–'].includes(cells[iDevice]), `${d}: Gerät-Wert „${cells[iDevice]}“ in ${row.slice(0, 40)}`);
    }
  }
});

test('Relative Links in allen Markdown-Dateien führen zu vorhandenen Dateien', () => {
  const bad = [];
  for (const file of markdown) {
    const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '');
    for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1];
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      const path = decodeURIComponent(target.split('#')[0]);
      if (path && !existsSync(resolve(dirname(file), path))) bad.push(`${relative(root, file)} → ${target}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('Keine offensichtlichen Geheimnisse in Textdateien', () => {
  const patterns = [/BEGIN [A-Z ]*PRIVATE KEY/, /gh[pousr]_[A-Za-z0-9]{20,}/, /192\.168\.(178|31)\./, new RegExp('C:' + String.fromCharCode(92) + 'Users')];
  const hits = [];
  for (const file of files.filter((f) => /\.(md|js|mjs|uc|sh|json|yml|yaml|html|css|txt|svg)$/.test(f) && !f.includes('docs.test.mjs'))) {
    const text = readFileSync(file, 'utf8');
    for (const p of patterns) if (p.test(text)) hits.push(`${relative(root, file)}: ${p}`);
  }
  assert.deepEqual(hits, []);
});
