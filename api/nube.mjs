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
// Empleados activos adicionales al master. Debe coincidir con PLANES del cliente.
const PLANES = { basico: 1, profesional: 5, empresa: 999 };
const CAMPOS_SOLO_MASTER = ['usuarios', 'suscripcion'];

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

function esMaster(cuenta) {
  return Boolean(cuenta && cuenta.master);
}

function cuentaActiva(cuenta) {
  return Boolean(cuenta) && cuenta.activo !== 0 && !cuenta.suspendida;
}

function masterDe(estado) {
  return (estado.accesos || []).filter((cuenta) => cuenta.master) || [];
}

function planEmpresaDe(estado) {
  const master = masterDe(estado)[0];
  if (master && PLANES[master.plan]) return master.plan;
  if (estado.suscripcion && PLANES[estado.suscripcion.plan]) return estado.suscripcion.plan;
  return 'profesional';
}

function empleadosActivos(estado) {
  return (estado.accesos || []).filter((cuenta) =>
    !cuenta.master && cuenta.activo !== 0 && !cuenta.suspendida).length;
}

function validarEmpresa(estado, actual) {
  const maestros = masterDe(estado);
  if (maestros.length !== 1) {
    throw conError('La empresa debe tener un solo master.', 400);
  }
  const master = maestros[0];
  if (!cuentaActiva(master)) {
    throw conError('El master de la empresa debe estar activo.', 403);
  }
  const plan = planEmpresaDe(estado);
  const limite = PLANES[plan] || PLANES.profesional;
  const activos = empleadosActivos(estado);
  const previos = actual ? empleadosActivos(actual) : 0;
  // Cambiar a un plan menor con empleados de mas se rechaza; un estado que ya
  // venia por encima del cupo puede corregirse o seguir trabajando.
  if (actual && plan !== planEmpresaDe(actual) && activos > limite) {
    throw conError('El plan ' + plan + ' permite ' + limite +
      ' empleado(s) activo(s) ademas del master; desactive empleados antes de bajar.', 403);
  }
  if (activos > limite) {
    // Permite corregir un estado que ya venia por encima del cupo (por ejemplo
    // tras bajar de plan), pero no agregar ni reactivar empleados por encima.
    if (!(previos > limite && activos <= previos)) {
      throw conError('El plan ' + plan + ' permite ' + limite +
        ' empleado(s) activo(s) ademas del master.', 403);
    }
  }
  return plan;
}

function accesosPermitidosEmpleado(actuales, nuevos, emailSesion) {
  if (!Array.isArray(actuales) || !Array.isArray(nuevos)) return false;
  if (actuales.length !== nuevos.length) return false;
  const email = normalizarEmail(emailSesion);
  const permitidosPropios = new Set(['hash', 'salt', 'pregunta', 'respuesta', 'ultimo_acceso']);
  for (let i = 0; i < actuales.length; i += 1) {
    const viejo = actuales[i] || {};
    const nuevo = nuevos[i] || {};
    if (normalizarEmail(viejo.email) !== normalizarEmail(nuevo.email)) return false;
    if (viejo.master) {
      // El master no lo modifica un empleado, ni siquiera su licencia o rol.
      if (JSON.stringify(viejo) !== JSON.stringify(nuevo)) return false;
    } else if (normalizarEmail(viejo.email) === email) {
      // Su propia ficha solo admite cambio de clave/recuperación.
      const claves = new Set([...Object.keys(viejo), ...Object.keys(nuevo)]);
      for (const clave of claves) {
        if (permitidosPropios.has(clave)) continue;
        if (JSON.stringify(viejo[clave]) !== JSON.stringify(nuevo[clave])) return false;
      }
    } else if (nuevo.master) {
      // Otro empleado no puede convertirse en master.
      return false;
    }
  }
  return true;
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
  validarEmpresa(estado);
  const cuenta = cuentaDe(estado, body.adminEmail);
  if (!cuentaActiva(cuenta) || !esMaster(cuenta)) {
    throw conError('Solo el master activo puede publicar la empresa.', 403);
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
  const cuentaSesion = cuentaDe(actual, sesion.email);
  if (!cuentaActiva(cuentaSesion)) throw conError('Su cuenta ya no esta activa.', 401);

  if (Number(fila.version) !== version) {
    return { conflicto: true, version: Number(fila.version) };
  }
  if (!esMaster(cuentaSesion)) {
    for (const campo of CAMPOS_SOLO_MASTER) {
      if (JSON.stringify(actual[campo] ?? null) !== JSON.stringify(estado[campo] ?? null)) {
        throw conError('Solo el master puede cambiar usuarios, roles, licencia o plan.', 403);
      }
    }
    if (!accesosPermitidosEmpleado(actual.accesos, estado.accesos, sesion.email)) {
      throw conError('Un empleado solo puede cambiar su propia clave, no cuentas ni permisos.', 403);
    }
  }
  validarEmpresa(estado, actual);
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
