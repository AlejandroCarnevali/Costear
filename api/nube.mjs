// Costear - empresa en linea. Vercel Function + Turso/libSQL.
//
// Publica el estado de una empresa para que los empleados entren desde otros
// equipos con su correo y su clave. El estado se guarda como una copia JSON
// compartida; las cuentas y los roles siguen viviendo dentro de ese estado.
// Las sesiones se guardan aparte y nunca se incluyen en el estado remoto.

import { createClient } from '@libsql/client';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const LIMITE_ESTADO = 4_000_000;
const DURACION_SESION = 30 * 24 * 60 * 60 * 1000;
const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CUENTA_AUTOR = 'racarnevalig@gmail.com';

const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS nube_empresas (
    codigo TEXT PRIMARY KEY,
    estado TEXT NOT NULL,
    version INTEGER NOT NULL,
    creado_en INTEGER NOT NULL,
    actualizado_en INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS nube_sesiones (
    token_hash TEXT PRIMARY KEY,
    codigo TEXT NOT NULL,
    email TEXT NOT NULL,
    creado_en INTEGER NOT NULL,
    expira_en INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS nube_sesiones_codigo ON nube_sesiones(codigo)`,
];

let db = null;
let inicializacion = null;

function configurado() {
  return Boolean(process.env.TURSO_DATABASE_URL);
}

function cliente() {
  if (!db) {
    db = createClient({
      url: process.env.TURSO_DATABASE_URL,
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    });
  }
  return db;
}

async function listo() {
  if (!inicializacion) {
    inicializacion = (async () => {
      for (const sql of ESQUEMA) await cliente().execute(sql);
    })().catch((err) => {
      inicializacion = null;
      throw err;
    });
  }
  return inicializacion;
}

function sha256(texto) {
  return createHash('sha256').update(String(texto)).digest('hex');
}

function hashClave(clave, salt) {
  return sha256(String(salt) + '|' + String(clave));
}

function igualSeguro(a, b) {
  const uno = Buffer.from(String(a));
  const dos = Buffer.from(String(b));
  return uno.length === dos.length && timingSafeEqual(uno, dos);
}

function normalizarCodigo(valor) {
  return String(valor || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function normalizarEmail(valor) {
  return String(valor || '').trim().toLowerCase();
}

function generarCodigo() {
  let codigo = '';
  for (let i = 0; i < 10; i++) codigo += ALFABETO_CODIGO[randomInt(0, ALFABETO_CODIGO.length)];
  return codigo;
}

function estadoValido(estado) {
  return Boolean(estado) && typeof estado === 'object' && !Array.isArray(estado) && Array.isArray(estado.accesos);
}

function sanitizarEstado(estado) {
  if (!estadoValido(estado)) throw conError('El estado de la empresa no es valido.', 400);
  const copia = JSON.parse(JSON.stringify(estado));
  delete copia.sesion;
  delete copia.rol;
  delete copia.portal_sesion;
  return copia;
}

function tamanoJson(valor) {
  return Buffer.byteLength(JSON.stringify(valor), 'utf8');
}

function cuentaDe(estado, email) {
  const buscado = normalizarEmail(email);
  return (estado.accesos || []).find((cuenta) => normalizarEmail(cuenta.email) === buscado) || null;
}

function esAdmin(cuenta) {
  if (!cuenta) return false;
  return cuenta.rol === 'admin' || cuenta.rol === 'master' ||
    Boolean(cuenta.master) || normalizarEmail(cuenta.email) === CUENTA_AUTOR;
}

function cuentaActiva(cuenta) {
  return Boolean(cuenta) && cuenta.activo !== 0 && !cuenta.suspendida;
}

function conError(mensaje, status) {
  return Object.assign(new Error(mensaje), { status });
}

async function crearSesion(codigo, email) {
  const token = randomBytes(32).toString('hex');
  const ahora = Date.now();
  await cliente().execute({
    sql: 'INSERT INTO nube_sesiones (token_hash, codigo, email, creado_en, expira_en) VALUES (?, ?, ?, ?, ?)',
    args: [sha256(token), codigo, normalizarEmail(email), ahora, ahora + DURACION_SESION],
  });
  return token;
}

async function sesionDe(req) {
  const cabeceras = req.headers || {};
  const cabecera = String(cabeceras.authorization || cabeceras.Authorization || '');
  const token = cabecera.replace(/^Bearer\s+/i, '').trim();
  if (!token) return { error: 'Sesion no enviada.', status: 401 };
  const r = await cliente().execute({
    sql: 'SELECT codigo, email, expira_en FROM nube_sesiones WHERE token_hash = ?',
    args: [sha256(token)],
  });
  const fila = r.rows[0];
  if (!fila) return { error: 'Sesion no valida.', status: 401 };
  if (Number(fila.expira_en) <= Date.now()) {
    await cliente().execute({ sql: 'DELETE FROM nube_sesiones WHERE token_hash = ?', args: [sha256(token)] });
    return { error: 'La sesion vencio. Vuelva a entrar.', status: 401 };
  }
  return { codigo: String(fila.codigo), email: normalizarEmail(fila.email) };
}

async function empresaDe(codigo) {
  const r = await cliente().execute({
    sql: 'SELECT codigo, estado, version FROM nube_empresas WHERE codigo = ?',
    args: [codigo],
  });
  return r.rows[0] || null;
}

async function publicar(body) {
  const estado = sanitizarEstado(body.estado);
  if (tamanoJson(estado) > LIMITE_ESTADO) throw conError('La empresa es demasiado grande para publicarla.', 413);
  const cuenta = cuentaDe(estado, body.adminEmail);
  if (!cuentaActiva(cuenta) || !esAdmin(cuenta)) {
    throw conError('Solo una cuenta administradora activa puede publicar la empresa.', 403);
  }

  let codigo = null;
  for (let intento = 0; intento < 8 && !codigo; intento++) {
    const candidato = generarCodigo();
    const existe = await cliente().execute({
      sql: 'SELECT codigo FROM nube_empresas WHERE codigo = ?',
      args: [candidato],
    });
    if (!existe.rows[0]) codigo = candidato;
  }
  if (!codigo) throw conError('No se pudo generar el codigo de la empresa. Intente de nuevo.', 503);

  const ahora = Date.now();
  await cliente().execute({
    sql: 'INSERT INTO nube_empresas (codigo, estado, version, creado_en, actualizado_en) VALUES (?, ?, 1, ?, ?)',
    args: [codigo, JSON.stringify(estado), ahora, ahora],
  });
  const token = await crearSesion(codigo, cuenta.email);
  return { codigo, token, version: 1, email: normalizarEmail(cuenta.email) };
}

async function entrar(body) {
  const codigo = normalizarCodigo(body.codigo);
  const email = normalizarEmail(body.email);
  const clave = String(body.clave || '');
  if (!codigo || !email || !clave) throw conError('Escriba el codigo de empresa, su correo y su clave.', 400);
  const fila = await empresaDe(codigo);
  if (!fila) throw conError('Codigo, correo o clave incorrectos.', 401);
  let estado;
  try { estado = JSON.parse(fila.estado); } catch { throw conError('La empresa no tiene datos validos.', 500); }
  const cuenta = cuentaDe(estado, email);
  if (!cuentaActiva(cuenta)) throw conError('Codigo, correo o clave incorrectos.', 401);
  if (!cuenta.hash || !cuenta.salt || !igualSeguro(cuenta.hash, hashClave(clave, cuenta.salt))) {
    throw conError('Codigo, correo o clave incorrectos.', 401);
  }
  const token = await crearSesion(codigo, cuenta.email);
  return { codigo, token, version: Number(fila.version), email: normalizarEmail(cuenta.email), estado };
}

async function estadoDeSesion(sesion) {
  const fila = await empresaDe(sesion.codigo);
  if (!fila) throw conError('La empresa ya no existe.', 404);
  const estado = JSON.parse(fila.estado);
  if (!cuentaActiva(cuentaDe(estado, sesion.email))) throw conError('Su cuenta ya no esta activa.', 401);
  return { codigo: fila.codigo, version: Number(fila.version), estado };
}

async function guardar(body, sesion) {
  const estado = sanitizarEstado(body.estado);
  if (tamanoJson(estado) > LIMITE_ESTADO) throw conError('La empresa es demasiado grande para guardarla.', 413);
  const version = Number(body.version);
  if (!Number.isInteger(version) || version < 1) throw conError('Version de la empresa no valida.', 400);

  const fila = await empresaDe(sesion.codigo);
  if (!fila) throw conError('La empresa ya no existe.', 404);
  const actual = JSON.parse(fila.estado);
  if (!cuentaActiva(cuentaDe(actual, sesion.email))) throw conError('Su cuenta ya no esta activa.', 401);

  if (Number(fila.version) !== version) {
    return { conflicto: true, version: Number(fila.version) };
  }
  const resultado = await cliente().execute({
    sql: 'UPDATE nube_empresas SET estado = ?, version = version + 1, actualizado_en = ? WHERE codigo = ? AND version = ?',
    args: [JSON.stringify(estado), Date.now(), sesion.codigo, version],
  });
  if (Number(resultado.rowsAffected) === 0) {
    const despues = await empresaDe(sesion.codigo);
    return { conflicto: true, version: despues ? Number(despues.version) : version };
  }
  return { version: version + 1 };
}

function leerCuerpo(req) {
  return new Promise((resolve, reject) => {
    if (req.body !== undefined && req.body !== null) {
      try {
        if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return resolve(req.body);
        const texto = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body);
        return resolve(texto ? JSON.parse(texto) : {});
      } catch {
        return reject(conError('El cuerpo de la solicitud no es JSON valido.', 400));
      }
    }
    let texto = '';
    let bytes = 0;
    req.on('data', (trozo) => {
      bytes += trozo.length;
      if (bytes > LIMITE_ESTADO + 200_000) {
        reject(conError('La solicitud es demasiado grande.', 413));
        if (typeof req.destroy === 'function') req.destroy();
        return;
      }
      texto += trozo.toString('utf8');
    });
    req.on('end', () => {
      try { resolve(texto ? JSON.parse(texto) : {}); }
      catch { reject(conError('El cuerpo de la solicitud no es JSON valido.', 400)); }
    });
    req.on('error', reject);
  });
}

function responder(res, status, datos) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(datos));
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return responder(res, 405, { error: 'Metodo no permitido.' });
    const body = await leerCuerpo(req);
    const accion = String(body.accion || '');
    if (accion === 'ping') return responder(res, 200, { ok: true, configurado: configurado() });
    if (!configurado()) return responder(res, 503, { error: 'El modo en linea no esta configurado en este servidor.' });

    await listo();
    if (accion === 'publicar') {
      const r = await publicar(body);
      return responder(res, 200, r);
    }
    if (accion === 'entrar') {
      const r = await entrar(body);
      return responder(res, 200, r);
    }
    const sesion = await sesionDe(req);
    if (sesion.error) return responder(res, sesion.status, { error: sesion.error });
    if (accion === 'estado') {
      const r = await estadoDeSesion(sesion);
      return responder(res, 200, r);
    }
    if (accion === 'guardar') {
      const r = await guardar(body, sesion);
      if (r.conflicto) {
        return responder(res, 409, {
          error: 'Otro usuario guardo cambios antes que usted. Recargue la pagina para actualizar.',
          conflicto: true,
          version: r.version,
        });
      }
      return responder(res, 200, r);
    }
    return responder(res, 400, { error: 'Accion no reconocida.' });
  } catch (err) {
    const status = Number(err && err.status) || 500;
    if (status >= 500) console.error('[nube]', err && err.message ? err.message : err);
    return responder(res, status, { error: (err && err.message) || 'No se pudo completar la operacion.' });
  }
}
