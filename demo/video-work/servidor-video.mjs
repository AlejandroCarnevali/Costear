// Servidor del grabador: sirve video-work y recibe el MP4 por POST.
import { createServer } from 'node:http';
import { createWriteStream, existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const PUERTO = 4176;
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const servidor = createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  if (req.method === 'POST' && url.pathname === '/guardar') {
    const pedido = (url.searchParams.get('name') || 'demo-costear.webm')
      .replace(/[^0-9A-Za-z._-]/g, '');
    const esPrueba = url.searchParams.get('test') === '1';
    const salidaRuta = esPrueba ? join(AQUI, pedido) : join(AQUI, '..', pedido);
    const partes = [];
    let bytes = 0;
    req.on('data', (c) => {
      bytes += c.length;
      if (bytes > 220 * 1024 * 1024) { req.destroy(); return; }
      partes.push(c);
    });
    req.on('end', () => {
      try {
        const datos = Buffer.concat(partes);
        if (datos.length < 100000) throw new Error('El video es demasiado pequeño: ' + datos.length);
        const salida = createWriteStream(salidaRuta);
        salida.write(datos);
        salida.end();
        salida.on('finish', () => {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({
            ok: true, archivo: salidaRuta, bytes: datos.length,
          }));
          console.log('Guardado:', salidaRuta, datos.length, 'bytes');
        });
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    });
    return;
  }

  let ruta = decodeURIComponent(url.pathname);
  if (ruta === '/' || ruta === '') ruta = '/record.html';
  const relativa = ruta.replace(/^\/+/, '');
  const destino = normalize(join(AQUI, relativa));
  if (!destino.startsWith(AQUI + sep) && destino !== AQUI) {
    res.writeHead(403); res.end('Fuera'); return;
  }
  if (!existsSync(destino) || !statSync(destino).isFile()) {
    res.writeHead(404); res.end('No encontrado'); return;
  }
  res.writeHead(200, {
    'Content-Type': TIPOS[extname(destino).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  res.end(readFileSync(destino));
});

servidor.on('error', (e) => {
  console.error('Error del servidor:', e.message);
  process.exit(1);
});
servidor.listen(PUERTO, '127.0.0.1', () => {
  console.log('Grabador en http://127.0.0.1:' + PUERTO + '/');
  console.log('Salida: costear/demo/demo-costear.webm');
});
