import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI);
const SALIDA = path.resolve(AQUI, '..');
const PUERTO = Number(process.env.PUERTO || 4192);
const LIMITE = 500 * 1024 * 1024;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.log': 'text/plain; charset=utf-8',
};

function registrar(linea) {
  const texto = new Date().toISOString() + ' ' + linea + '\n';
  process.stdout.write(texto);
  try { fs.appendFileSync(path.join(RAIZ, 'video.log'), texto); } catch { /* sin bitácora */ }
}

function responder(res, codigo, tipo, cuerpo) {
  res.writeHead(codigo, { 'Content-Type': tipo, 'Cache-Control': 'no-store' });
  res.end(cuerpo);
}

const servidor = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');

  if (req.method === 'POST' && url.pathname === '/log') {
    let cuerpo = '';
    req.on('data', (c) => {
      if (cuerpo.length < 200000) cuerpo += c.toString('utf8');
    });
    req.on('end', () => {
      registrar('LOG ' + cuerpo.trim());
      responder(res, 200, 'application/json; charset=utf-8', '{"ok":true}');
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/upload') {
    const nombre = url.searchParams.get('name') || 'Costear-Agricola-2.0-Video-explicativo.mp4';
    if (!/^[A-Za-z0-9._-]+\.mp4$/.test(nombre)) {
      responder(res, 400, 'application/json; charset=utf-8', '{"ok":false,"error":"nombre no permitido"}');
      return;
    }
    const destino = path.join(SALIDA, nombre);
    const temporal = destino + '.part';
    let bytes = 0;
    let cancelado = false;
    const flujo = fs.createWriteStream(temporal);
    req.on('data', (c) => {
      bytes += c.length;
      if (bytes > LIMITE) {
        cancelado = true;
        flujo.destroy();
        req.destroy();
      }
    });
    req.on('aborted', () => {
      cancelado = true;
      flujo.destroy();
      try { fs.unlinkSync(temporal); } catch { /* nada */ }
    });
    flujo.on('error', (e) => {
      registrar('ERROR escritura: ' + e.message);
      if (!res.headersSent) responder(res, 500, 'application/json; charset=utf-8', JSON.stringify({ ok: false, error: e.message }));
    });
    flujo.on('finish', () => {
      if (cancelado) return;
      try {
        fs.renameSync(temporal, destino);
        registrar(`VIDEO guardado: ${nombre} · ${bytes} bytes`);
        responder(res, 200, 'application/json; charset=utf-8', JSON.stringify({ ok: true, bytes, archivo: nombre }));
      } catch (e) {
        registrar('ERROR renombrado: ' + e.message);
        responder(res, 500, 'application/json; charset=utf-8', JSON.stringify({ ok: false, error: e.message }));
      }
    });
    req.pipe(flujo);
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    responder(res, 405, 'text/plain; charset=utf-8', 'Método no permitido');
    return;
  }

  let ruta = decodeURIComponent(url.pathname);
  if (ruta === '/') ruta = '/video.html';
  let absoluta;
  if (ruta.startsWith('/salida/')) {
    const nombre = ruta.slice('/salida/'.length);
    if (!/^[A-Za-z0-9._-]+\.(mp4|json)$/.test(nombre)) {
      responder(res, 400, 'text/plain; charset=utf-8', 'Nombre no permitido');
      return;
    }
    absoluta = path.join(SALIDA, nombre);
  } else {
    absoluta = path.resolve(RAIZ, '.' + ruta);
    if (!(absoluta === RAIZ || absoluta.startsWith(RAIZ + path.sep))) {
      responder(res, 403, 'text/plain; charset=utf-8', 'Ruta no permitida');
      return;
    }
  }
  fs.stat(absoluta, (err, st) => {
    if (err || !st.isFile()) {
      responder(res, 404, 'text/plain; charset=utf-8', 'No encontrado');
      return;
    }
    const tipo = MIME[path.extname(absoluta).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': tipo, 'Content-Length': st.size, 'Cache-Control': 'no-store' });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(absoluta).pipe(res);
  });
});

servidor.listen(PUERTO, '127.0.0.1', () => {
  registrar(`Servidor de video en http://127.0.0.1:${PUERTO}/`);
});
