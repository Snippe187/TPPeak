// Entwicklungsserver ohne Gerät: liefert die Oberfläche aus und simuliert /ubus.
// Aufruf: node dev/server.mjs [--configured]   (nur auf 127.0.0.1)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, normalize, extname, sep } from 'node:path';
import { rpc, info } from './mock-api.mjs';

const root = fileURLToPath(new URL('../files/www/tppeak/', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
info.configured = process.argv.includes('--configured');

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
}).listen(Number(process.env.PORT) || 8088, '127.0.0.1', function () { console.log(`http://127.0.0.1:${this.address().port}`); });
