// Servidor local de la demo: sirve costear/ y abre la guía en la raíz.
// Uso: node demo/servidor.mjs  →  http://127.0.0.1:4175/
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = normalize(join(AQUI, '..'));
const PUERTO = 4175;
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.pdf': 'application/pdf',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
};

const servidor = createServer(function (req, res) {
  try {
    const rutaUrl = decodeURIComponent((req.url || '/').split('?')[0]);
    if (rutaUrl === '/' || rutaUrl === '/demo') {
      res.writeHead(302, { Location: '/demo/' });
      res.end();
      return;
    }
    let relativa = rutaUrl.replace(/^\/+/, '');
    if (relativa.endsWith('/')) relativa += 'index.html';
    const destino = normalize(join(RAIZ, relativa));
    if (!destino.startsWith(RAIZ + sep) && destino !== RAIZ) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Fuera del directorio de la demo');
      return;
    }
    if (!existsSync(destino) || !statSync(destino).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No encontrado: ' + relativa);
      return;
    }
    res.writeHead(200, {
      'Content-Type': TIPOS[extname(destino).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    });
    res.end(readFileSync(destino));
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Error en la demo: ' + e.message);
  }
});

servidor.listen(PUERTO, '127.0.0.1', function () {
  console.log('');
  console.log('  Costear · Demo guiada');
  console.log('  ------------------------------');
  console.log('  Abra: http://127.0.0.1:' + PUERTO + '/');
  console.log('  Cuenta: demo@costear.test / demo1234');
  console.log('');
  console.log('  Ctrl+C para detener.');
  console.log('');
});
