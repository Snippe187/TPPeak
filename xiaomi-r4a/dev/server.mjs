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
  { mac: '00:00:5e:00:53:01', ip: '192.168.1.10', hostname: 'beispiel-laptop', online: true, alias: '', category: 'computer', policy: 'none' },
  { mac: '00:00:5e:00:53:02', ip: '192.168.1.11', hostname: '<img src=x onerror=alert(1)>', online: true, alias: '', category: 'none', policy: 'none' },
  { mac: '00:00:5e:00:53:03', ip: '', hostname: '', online: false, alias: 'Beispiel-TV', category: 'tv', policy: 'allow' },
];
const SESSION = 'f'.repeat(32);

function rpc([session, object, method, args]) {
  if (object === 'session' && method === 'login') return [0, { ubus_rpc_session: SESSION }];
  if (object === 'tppeak' && method === 'info') return [0, info];
  if (session !== SESSION) return [6];
  if (object === 'tppeak.devices' && method === 'list') return [0, { devices }];
  if (object === 'tppeak.devices' && method === 'set') {
    const d = devices.find((x) => x.mac === args.mac);
    if (d) Object.assign(d, { alias: args.alias, category: args.category, policy: args.policy });
    return [0, d ? { ok: true } : { error: 'invalid' }];
  }
  if (object === 'tppeak' && method === 'setup_apply') { info.configured = true; info.mode = args.mode; return [0, { ok: true }]; }
  if (object === 'tppeak' && ['set_mode', 'set_admin_password'].includes(method)) return [0, { ok: true }];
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
