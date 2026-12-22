import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const ROOT = process.cwd();
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };

createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = url === '/' ? 'costear.html' : url.replace(/^\/+/, '');
  const ruta = normalize(join(ROOT, rel));
  if (!ruta.startsWith(ROOT) || !existsSync(ruta)) {
    res.writeHead(404).end('no encontrado');
    return;
  }
  res.writeHead(200, { 'Content-Type': TIPOS[extname(ruta)] || 'application/octet-stream' });
  res.end(readFileSync(ruta));
}).listen(4174, '127.0.0.1', () => console.log('sirviendo en http://127.0.0.1:4174'));
