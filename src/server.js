// Costear — servidor HTTP. Sin framework, sin dependencias, sin paso de compilación.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

import { openDb, tx } from './db.js';
import { antiguedad, parseMonto } from './domain.js';
import {
  verificarPassword, bloqueado, registrarIntento, limpiarIntentos, minutosDeBloqueo,
} from './auth.js';
import * as repo from './repo.js';
import * as pagos from './pagos.js';
import { loginPage } from './ui/layout.js';
import {
  paginaCentro, paginaPedidos, paginaPedidoNuevo, paginaPedidoDetalle,
  paginaCobranza, paginaInventario, paginaClientes, paginaClienteDetalle,
  paginaVendedores, paginaAjustes, paginaClienteForm, paginaProductoForm,
  paginaVendedorForm, paginaUsuarioForm,
} from './ui/pages.js';

const here = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(here, '..', 'public');

export const COOKIE = 'costear_sid';
const DURACION_MS = 1000 * 60 * 60 * 12;

const CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

const CABECERAS_BASE = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': CSP,
};

// ------------------------------------------------------------ utilidades

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function enviarHtml(res, html, status = 200, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    ...CABECERAS_BASE,
    ...headers,
  });
  res.end(html);
}

function enviarJson(res, datos, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CABECERAS_BASE });
  res.end(JSON.stringify(datos));
}

function redirigir(res, ubicacion, headers = {}) {
  res.writeHead(303, { Location: ubicacion, ...CABECERAS_BASE, ...headers });
  res.end();
}

async function leerCuerpo(req, limite = 1_000_000) {
  const partes = [];
  let tamaño = 0;
  for await (const trozo of req) {
    tamaño += trozo.length;
    if (tamaño > limite) throw new Error('Cuerpo de la petición demasiado grande');
    partes.push(trozo);
  }
  return Buffer.concat(partes).toString('utf8');
}

async function cuerpo(req) {
  const tipo = req.headers['content-type'] || '';
  const texto = (await leerCuerpo(req)).replace(/^\uFEFF/, '');
  if (tipo.includes('application/json')) {
    try { return JSON.parse(texto || '{}'); } catch { throw new Error('JSON inválido'); }
  }
  return Object.fromEntries(new URLSearchParams(texto).entries());
}

const conFlash = (html, mensaje, tipo = 'ok') => {
  if (!mensaje) return html;
  const bloque = `<div class="toast toast--${tipo}" role="status">${String(mensaje)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>`;
  return html.replace('<script src="/assets/app.js"', `${bloque}<script src="/assets/app.js"`);
};

function leerFlash(url) {
  const ok = url.searchParams.get('ok');
  const error = url.searchParams.get('error');
  if (ok) return { mensaje: ok, tipo: 'ok' };
  if (error) return { mensaje: error, tipo: 'error' };
  return null;
}

const aplicarFlash = (html, url) => {
  const f = leerFlash(url);
  return f ? conFlash(html, f.mensaje, f.tipo) : html;
};

const q = (s) => encodeURIComponent(String(s));

// ------------------------------------------------------------ aplicación

export function createApp({ db, pagosCfg = pagos.configPagos() }) {
  // --- sesiones -----------------------------------------------------------

  function leerCookies(req) {
    const out = {};
    for (const parte of (req.headers.cookie || '').split(';')) {
      const i = parte.indexOf('=');
      if (i > 0) out[parte.slice(0, i).trim()] = decodeURIComponent(parte.slice(i + 1).trim());
    }
    return out;
  }

  function crearSesion(usuario) {
    const token = randomBytes(24).toString('hex');
    db.prepare('INSERT INTO sesiones (token,usuario_id,creado_en,expira_en) VALUES (?,?,?,?)')
      .run(token, usuario.id, new Date().toISOString(), Date.now() + DURACION_MS);
    return token;
  }

  function usuarioDe(req) {
    const token = leerCookies(req)[COOKIE];
    if (!token) return null;
    const sesion = db.prepare('SELECT * FROM sesiones WHERE token = ?').get(token);
    if (!sesion) return null;
    if (sesion.expira_en < Date.now()) {
      db.prepare('DELETE FROM sesiones WHERE token = ?').run(token);
      return null;
    }
    const u = repo.getUsuario(db, sesion.usuario_id);
    return u && u.activo ? u : null;
  }

  // --- CSRF -------------------------------------------------------------
  // Cookie SameSite=Strict + comprobación de Origin/Referer en toda mutación.
  // Sin cabecera de origen se asume cliente no-navegador (curl, pruebas) y la
  // cookie solo viaja si ya se obtuvo la sesión legítimamente.
  function origenValido(req) {
    const origen = req.headers.origin || req.headers.referer;
    if (!origen || origen === 'null') return true;
    try {
      const u = new URL(origen);
      return u.host === req.headers.host;
    } catch { return false; }
  }

  function autorizadoPago(req) {
    const usuario = usuarioDe(req);
    if (usuario) return { empresaId: usuario.empresa_id, usuario, via: 'sesion' };
    const clave = pagos.autenticarApiKey(db, req);
    if (clave) return { empresaId: clave.empresaId, usuario: null, via: 'clave' };
    return null;
  }

  const rutas = [];
  const ruta = (metodo, patron, fn) => {
    const claves = [];
    const regex = new RegExp(`^${patron.replace(/:([a-z]+)/g, (_, k) => { claves.push(k); return '([^/]+)'; })}$`);
    rutas.push({ metodo, regex, claves, fn });
  };

  function contexto(req) {
    const usuario = usuarioDe(req);
    if (!usuario) return null;
    const empresa = repo.getEmpresa(db, usuario.empresa_id);
    return { usuario, empresa };
  }

  const guardia = (fn) => async (req, res, url, params) => {
    const ctx = contexto(req);
    if (!ctx) {
      if (url.pathname.startsWith('/api/')) {
        return enviarJson(res, { error: 'Sesión expirada. Vuelva a entrar.' }, 401);
      }
      return redirigir(res, '/entrar');
    }
    return fn(req, res, url, params, ctx);
  };

  const mutacion = (fn) => async (req, res, url, params, ctx) => {
    if (!origenValido(req)) {
      return enviarHtml(res, '<p>Origen no permitido.</p>', 403);
    }
    return fn(req, res, url, params, ctx);
  };

  // --- autorización por rol ---------------------------------------------
  const ROLES = {
    catalogo: ['admin', 'administracion'],
    cobranza: ['admin', 'administracion'],
    usuarios: ['admin'],
    despacho: ['admin', 'administracion', 'despacho'],
  };

  function denegar(res, ctx, permitidos) {
    if (permitidos.includes(ctx.usuario.rol)) return false;
    enviarHtml(res, `<!doctype html><meta charset="utf-8"><title>Sin permiso</title>
      <div style="font-family:system-ui;padding:2.5rem">
        <h1 style="font-size:18px">Su rol no permite esta acción</h1>
        <p style="color:#667085">Rol actual: <strong>${ctx.usuario.rol}</strong>.
        Pida el cambio a un administrador.</p>
        <p><a href="/">Volver al centro de control</a></p>
      </div>`, 403);
    return true;
  }

  // --- estáticos -------------------------------------------------------

  async function servirEstatico(res, ruta_) {
    const rel = ruta_.replace(/^\/assets\//, '');
    const destino = join(PUBLIC, normalize(rel).replace(/^(\.\.[/\\])+/, ''));
    if (!destino.startsWith(PUBLIC)) { res.writeHead(403).end('Prohibido'); return; }
    try {
      const datos = await readFile(destino);
      res.writeHead(200, {
        'Content-Type': MIME[extname(destino)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
        ...CABECERAS_BASE,
      });
      res.end(datos);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('No encontrado');
    }
  }

  // --- sesión -----------------------------------------------------------

  ruta('GET', '/entrar', async (req, res, url) => {
    if (usuarioDe(req)) return redirigir(res, '/');
    const f = leerFlash(url);
    enviarHtml(res, loginPage({ error: f?.tipo === 'error' ? f.mensaje : '' }));
  });

  ruta('POST', '/entrar', async (req, res) => {
    if (!origenValido(req)) return enviarHtml(res, '<p>Origen no permitido.</p>', 403);
    const datos = await cuerpo(req);
    const email = String(datos.email || '').toLowerCase().trim();
    const ip = req.socket.remoteAddress || 'desconocida';

    if (bloqueado(email) || bloqueado(ip)) {
      return redirigir(res, '/entrar?error=' + q(
        `Demasiados intentos fallidos. Espere ${minutosDeBloqueo()} minutos o pida a un administrador que revise su acceso.`,
      ));
    }

    const usuario = repo.getUsuarioPorEmail(db, email);
    const claveOk = usuario && verificarPassword(String(datos.password || ''), usuario.password_hash);
    if (!claveOk) {
      registrarIntento(email);
      registrarIntento(ip);
      return redirigir(res, '/entrar?error=' + q('Correo o contraseña incorrectos'));
    }

    limpiarIntentos(email);
    limpiarIntentos(ip);
    db.prepare('DELETE FROM sesiones WHERE expira_en < ?').run(Date.now());
    const token = crearSesion(usuario);
    repo.auditar(db, usuario.empresa_id, usuario.id, 'sesion.iniciada', 'usuario', usuario.id, usuario.email);
    redirigir(res, '/', {
      'Set-Cookie': `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${DURACION_MS / 1000}`,
    });
  });

  ruta('POST', '/salir', async (req, res) => {
    const token = leerCookies(req)[COOKIE];
    if (token) db.prepare('DELETE FROM sesiones WHERE token = ?').run(token);
    redirigir(res, '/entrar', { 'Set-Cookie': `${COOKIE}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0` });
  });

  // --- centro de control ------------------------------------------------

  ruta('GET', '/', guardia(async (req, res, url, _p, ctx) => {
    const resumen = repo.resumenCentro(db, ctx.usuario.empresa_id);
    enviarHtml(res, aplicarFlash(paginaCentro(resumen, ctx.usuario), url));
  }));

  // --- pedidos ----------------------------------------------------------

  ruta('GET', '/pedidos', guardia(async (req, res, url, _p, ctx) => {
    const filtro = url.searchParams.get('estado') || '';
    const lista = repo.pedidos(db, ctx.usuario.empresa_id, { estado: filtro });
    enviarHtml(res, paginaPedidos({ lista, filtro, empresa: ctx.empresa, usuario: ctx.usuario }));
  }));

  ruta('GET', '/pedidos/nuevo', guardia(async (req, res, _u, _p, ctx) => {
    const clientes = repo.clientesConSaldo(db, ctx.usuario.empresa_id);
    const productos = repo.productosConStock(db, ctx.usuario.empresa_id);
    if (!clientes.length) {
      return redirigir(res, '/clientes?error=' + q('Cree al menos un cliente antes de armar un pedido.'));
    }
    if (!productos.length) {
      return redirigir(res, '/inventario?error=' + q('Cree al menos un producto antes de armar un pedido.'));
    }
    enviarHtml(res, paginaPedidoNuevo({ clientes, productos, empresa: ctx.empresa, usuario: ctx.usuario }));
  }));

  ruta('GET', '/pedidos/:id', guardia(async (req, res, url, params, ctx) => {
    const pedido = repo.pedidoDetalle(db, ctx.usuario.empresa_id, Number(params.id));
    if (!pedido) return enviarHtml(res, '<p>Pedido no encontrado.</p>', 404);
    enviarHtml(res, aplicarFlash(paginaPedidoDetalle({ pedido, empresa: ctx.empresa, usuario: ctx.usuario }), url));
  }));

  ruta('POST', '/pedidos/:id/estado', guardia(mutacion(async (req, res, url, params, ctx) => {
    const { estado } = await cuerpo(req);
    try {
      if (denegar(res, ctx, ROLES.despacho)) return;
      tx(db, () => repo.cambiarEstadoPedido(db, ctx.usuario.empresa_id, ctx.usuario.id, Number(params.id), estado));
      redirigir(res, `/pedidos/${params.id}?ok=${q(`Pedido actualizado a ${estado}`)}`);
    } catch (err) {
      redirigir(res, `/pedidos/${params.id}?error=${q(err.message)}`);
    }
  })));

  ruta('POST', '/api/pedidos', guardia(mutacion(async (req, res, _u, _p, ctx) => {
    try {
      const datos = await cuerpo(req);
      const id = tx(db, () => repo.crearPedido(db, ctx.usuario.empresa_id, ctx.usuario.id, datos));
      enviarJson(res, { id, url: `/pedidos/${id}` }, 201);
    } catch (err) {
      enviarJson(res, { error: err.message }, 400);
    }
  })));

  ruta('GET', '/api/precios', guardia(async (req, res, url, _p, ctx) => {
    const clienteId = Number(url.searchParams.get('cliente'));
    const cli = db.prepare('SELECT * FROM clientes WHERE id = ? AND empresa_id = ?')
      .get(clienteId, ctx.usuario.empresa_id);
    const filas = cli
      ? db.prepare(
        `SELECT p.id producto_id,
                COALESCE(pr.precio_cents, p.precio_cents) precio_cents,
                COALESCE((SELECT SUM(s.cantidad) FROM stock s WHERE s.producto_id = p.id),0) stock
           FROM productos p
           LEFT JOIN precios pr ON pr.producto_id = p.id AND pr.tarifa_id = ?
          WHERE p.empresa_id = ? AND p.activo = 1
          ORDER BY p.nombre`,
      ).all(cli.tarifa_id, ctx.usuario.empresa_id)
      : [];
    enviarJson(res, { tarifa: cli?.tarifa_id ?? null, productos: filas });
  }));

  // --- cobranza ---------------------------------------------------------

  ruta('GET', '/cobranza', guardia(async (req, res, url, _p, ctx) => {
    const abiertas = repo.facturasAbiertas(db, ctx.usuario.empresa_id);
    enviarHtml(res, aplicarFlash(paginaCobranza({
      abiertas,
      aging: antiguedad(abiertas),
      pendientes: repo.pagosPorVerificar(db, ctx.usuario.empresa_id),
      empresa: ctx.empresa,
      usuario: ctx.usuario,
    }), url));
  }));

  ruta('POST', '/pagos', guardia(mutacion(async (req, res, _u, _p, ctx) => {
    try {
      const datos = await cuerpo(req);
      if (denegar(res, ctx, ROLES.cobranza)) return;
      tx(db, () => repo.registrarPago(db, ctx.usuario.empresa_id, ctx.usuario.id, {
        factura_id: Number(datos.factura_id),
        moneda: datos.moneda === 'VES' ? 'VES' : 'USD',
        monto_cents: parseMonto(datos.monto),
        referencia: datos.referencia,
        banco: datos.banco,
      }));
      redirigir(res, '/cobranza?ok=' + q('Abono registrado. Queda por verificar.'));
    } catch (err) {
      redirigir(res, '/cobranza?error=' + q(err.message));
    }
  })));

  ruta('POST', '/pagos/:id/verificar', guardia(mutacion(async (req, res, _u, params, ctx) => {
    try {
      const { decision } = await cuerpo(req);
      const aprobar = decision !== 'rechazar';
      if (denegar(res, ctx, ROLES.cobranza)) return;
      tx(db, () => repo.verificarPago(db, ctx.usuario.empresa_id, ctx.usuario.id, Number(params.id), aprobar));
      redirigir(res, '/cobranza?ok=' + q(aprobar ? 'Pago verificado y sumado al banco.' : 'Pago rechazado.'));
    } catch (err) {
      redirigir(res, '/cobranza?error=' + q(err.message));
    }
  })));

  // --- inventario -------------------------------------------------------

  ruta('GET', '/inventario', guardia(async (req, res, url, _p, ctx) => {
    const filtro = url.searchParams.get('filtro') === 'bajos' ? 'bajos' : '';
    const productos = repo.productosConStock(db, ctx.usuario.empresa_id, { soloBajos: filtro === 'bajos' });
    const todos = repo.productosConStock(db, ctx.usuario.empresa_id);
    const { depositos } = repo.listas(db, ctx.usuario.empresa_id);
    enviarHtml(res, paginaInventario({
      productos, filtro, depositos,
      totales: {
        unidades: todos.reduce((s, p) => s + p.stock, 0),
        costo: todos.reduce((s, p) => s + p.stock * p.costo_cents, 0),
        bajos: todos.filter((p) => p.bajo).length,
        depositos: depositos.length,
      },
      empresa: ctx.empresa, usuario: ctx.usuario,
    }));
  }));

  ruta('GET', '/productos/nuevo', guardia(async (req, res, _u, _p, ctx) => {
    enviarHtml(res, paginaProductoForm({ empresa: ctx.empresa, usuario: ctx.usuario }));
  }));

  ruta('POST', '/productos/nuevo', guardia(mutacion(async (req, res, _u, _p, ctx) => {
    try {
      const datos = await cuerpo(req);
      if (denegar(res, ctx, ROLES.catalogo)) return;
      tx(db, () => repo.crearProducto(db, ctx.usuario.empresa_id, ctx.usuario.id, {
        sku: datos.sku,
        nombre: datos.nombre,
        categoria: datos.categoria,
        unidad: datos.unidad,
        costo_cents: parseMonto(datos.costo),
        precio_cents: parseMonto(datos.precio),
        stock_min: datos.stock_min,
        stock_inicial: datos.stock_inicial,
      }));
      redirigir(res, '/inventario?ok=' + q('Producto creado con su precio por tarifa.'));
    } catch (err) {
      redirigir(res, '/productos/nuevo?error=' + q(err.message));
    }
  })));

  ruta('POST', '/inventario/ajuste', guardia(mutacion(async (req, res, _u, _p, ctx) => {
    try {
      const datos = await cuerpo(req);
      if (denegar(res, ctx, ROLES.catalogo)) return;
      const r = tx(db, () => repo.ajustarStock(db, ctx.usuario.empresa_id, ctx.usuario.id, datos));
      redirigir(res, '/inventario?ok=' + q(
        `${r.producto.sku}: ${r.cantidad > 0 ? '+' : ''}${r.cantidad} en ${r.deposito.nombre}. Existencia: ${r.nuevo}.`,
      ));
    } catch (err) {
      redirigir(res, '/inventario?error=' + q(err.message));
    }
  })));

  // --- clientes ---------------------------------------------------------

  ruta('GET', '/clientes', guardia(async (req, res, _u, _p, ctx) => {
    enviarHtml(res, paginaClientes({
      clientes: repo.clientesConSaldo(db, ctx.usuario.empresa_id),
      empresa: ctx.empresa, usuario: ctx.usuario,
    }));
  }));

  ruta('GET', '/clientes/nuevo', guardia(async (req, res, _u, _p, ctx) => {
    const { tarifas, vendedores } = repo.listas(db, ctx.usuario.empresa_id);
    enviarHtml(res, paginaClienteForm({ tarifas, vendedores, empresa: ctx.empresa, usuario: ctx.usuario }));
  }));

  ruta('POST', '/clientes/nuevo', guardia(mutacion(async (req, res, _u, _p, ctx) => {
    try {
      const datos = await cuerpo(req);
      if (denegar(res, ctx, ROLES.catalogo)) return;
      const id = tx(db, () => repo.crearCliente(db, ctx.usuario.empresa_id, ctx.usuario.id, {
        ...datos, limite_credito_cents: parseMonto(datos.limite),
      }));
      redirigir(res, `/clientes/${id}?ok=` + q('Cliente creado.'));
    } catch (err) {
      redirigir(res, '/clientes/nuevo?error=' + q(err.message));
    }
  })));

  ruta('GET', '/clientes/:id/editar', guardia(async (req, res, _u, params, ctx) => {
    const cliente = repo.obtenerClienteEditable(db, ctx.usuario.empresa_id, Number(params.id));
    if (!cliente) return enviarHtml(res, '<p>Cliente no encontrado.</p>', 404);
    const { tarifas, vendedores } = repo.listas(db, ctx.usuario.empresa_id);
    enviarHtml(res, paginaClienteForm({ cliente, tarifas, vendedores, empresa: ctx.empresa, usuario: ctx.usuario }));
  }));

  ruta('POST', '/clientes/:id/editar', guardia(mutacion(async (req, res, _u, params, ctx) => {
    try {
      const datos = await cuerpo(req);
      if (denegar(res, ctx, ROLES.catalogo)) return;
      tx(db, () => repo.actualizarCliente(db, ctx.usuario.empresa_id, ctx.usuario.id, Number(params.id), {
        ...datos, limite_credito_cents: parseMonto(datos.limite),
      }));
      redirigir(res, `/clientes/${params.id}?ok=` + q('Ficha actualizada.'));
    } catch (err) {
      redirigir(res, `/clientes/${params.id}/editar?error=` + q(err.message));
    }
  })));

  ruta('GET', '/clientes/:id', guardia(async (req, res, _u, params, ctx) => {
    const cliente = repo.clienteDetalle(db, ctx.usuario.empresa_id, Number(params.id));
    if (!cliente) return enviarHtml(res, '<p>Cliente no encontrado.</p>', 404);
    enviarHtml(res, paginaClienteDetalle({ cliente, empresa: ctx.empresa, usuario: ctx.usuario }));
  }));

  // --- vendedores -------------------------------------------------------

  ruta('GET', '/vendedores', guardia(async (req, res, _u, _p, ctx) => {
    enviarHtml(res, paginaVendedores({
      vendedores: repo.carteraPorVendedor(db, ctx.usuario.empresa_id),
      empresa: ctx.empresa, usuario: ctx.usuario,
    }));
  }));

  ruta('GET', '/vendedores/nuevo', guardia(async (req, res, _u, _p, ctx) => {
    enviarHtml(res, paginaVendedorForm({ empresa: ctx.empresa, usuario: ctx.usuario }));
  }));

  ruta('POST', '/vendedores/nuevo', guardia(mutacion(async (req, res, _u, _p, ctx) => {
    try {
      const datos = await cuerpo(req);
      if (denegar(res, ctx, ROLES.catalogo)) return;
      tx(db, () => repo.crearVendedor(db, ctx.usuario.empresa_id, ctx.usuario.id, {
        nombre: datos.nombre, telefono: datos.telefono, meta_cents: parseMonto(datos.meta),
      }));
      redirigir(res, '/vendedores?ok=' + q('Vendedor creado.'));
    } catch (err) {
      redirigir(res, '/vendedores/nuevo?error=' + q(err.message));
    }
  })));

  // --- ajustes y usuarios -----------------------------------------------

  ruta('GET', '/ajustes', guardia(async (req, res, url, _p, ctx) => {
    const usuarios = db.prepare('SELECT * FROM usuarios WHERE empresa_id = ? ORDER BY id').all(ctx.usuario.empresa_id);
    enviarHtml(res, aplicarFlash(paginaAjustes({
      empresa: ctx.empresa,
      cuentas: repo.cuentasConSaldo(db, ctx.usuario.empresa_id),
      movimientos: repo.movimientosDe(db, ctx.usuario.empresa_id, 10),
      usuarios,
      usuario: ctx.usuario,
    }), url));
  }));

  ruta('POST', '/ajustes/tasa', guardia(mutacion(async (req, res, _u, _p, ctx) => {
    try {
      if (denegar(res, ctx, ROLES.cobranza)) return;
      const { tasa } = await cuerpo(req);
      const cents = parseMonto(tasa);
      if (cents <= 0) throw new Error('La tasa debe ser mayor que cero');
      if (cents > 100000000) throw new Error('La tasa está fuera de rango');
      repo.actualizarTasa(db, ctx.usuario.empresa_id, cents, ctx.usuario.id);
      redirigir(res, '/?ok=' + q('Tasa del día actualizada'));
    } catch (err) {
      redirigir(res, '/ajustes?error=' + q(err.message));
    }
  })));

  ruta('GET', '/usuarios/nuevo', guardia(async (req, res, _u, _p, ctx) => {
    enviarHtml(res, paginaUsuarioForm({ empresa: ctx.empresa, usuario: ctx.usuario }));
  }));

  ruta('POST', '/usuarios/nuevo', guardia(mutacion(async (req, res, _u, _p, ctx) => {
    try {
      const datos = await cuerpo(req);
      if (denegar(res, ctx, ROLES.usuarios)) return;
      tx(db, () => repo.crearUsuario(db, ctx.usuario.empresa_id, ctx.usuario.id, datos));
      redirigir(res, '/ajustes?ok=' + q('Usuario creado.'));
    } catch (err) {
      redirigir(res, '/usuarios/nuevo?error=' + q(err.message));
    }
  })));

  // --- pasarela de pagos ------------------------------------------------

  ruta('POST', '/api/pagos/checkout', async (req, res) => {
    const quien = autorizadoPago(req);
    if (!quien) return enviarJson(res, { error: 'Sesión o clave de API requerida' }, 401);
    if (quien.via === 'sesion' && !origenValido(req)) return enviarJson(res, { error: 'Origen no permitido' }, 403);
    try {
      const datos = await cuerpo(req);
      const r = await pagos.crearCheckout(db, {
        empresaId: quien.empresaId,
        usuarioId: quien.usuario ? quien.usuario.id : null,
        datos,
        cfg: pagosCfg,
      });
      enviarJson(res, r, 201);
    } catch (err) {
      enviarJson(res, { error: err.message }, 400);
    }
  });

  ruta('GET', '/api/pagos/estado', async (req, res, url) => {
    const quien = autorizadoPago(req);
    if (!quien) return enviarJson(res, { error: 'Sesión o clave de API requerida' }, 401);
    const pago = pagos.estadoPago(db, quien.empresaId, {
      id: url.searchParams.get('id'),
      referencia: url.searchParams.get('referencia'),
    });
    if (!pago) return enviarJson(res, { error: 'Pago no encontrado' }, 404);
    enviarJson(res, pago);
  });

  ruta('POST', '/api/pagos/:id/verificar', async (req, res, _url, params) => {
    const usuario = usuarioDe(req);
    if (!usuario) return enviarJson(res, { error: 'Sesión requerida' }, 401);
    if (usuario.rol !== 'admin') return enviarJson(res, { error: 'Solo el administrador verifica' }, 403);
    if (!origenValido(req)) return enviarJson(res, { error: 'Origen no permitido' }, 403);
    try {
      const datos = await cuerpo(req);
      const r = pagos.verificarTransferencia(
        db, usuario.empresa_id, usuario.id, Number(params.id), datos.aprobar !== false,
        datos.referencia,
      );
      enviarJson(res, r);
    } catch (err) {
      enviarJson(res, { error: err.message }, 400);
    }
  });

  ruta('POST', '/api/pagos/:id/sandbox', async (req, res, _url, params) => {
    const usuario = usuarioDe(req);
    if (!usuario) return enviarJson(res, { error: 'Sesión requerida' }, 401);
    if (usuario.rol !== 'admin') return enviarJson(res, { error: 'Solo el administrador' }, 403);
    if (!origenValido(req)) return enviarJson(res, { error: 'Origen no permitido' }, 403);
    try {
      const datos = await cuerpo(req);
      const r = pagos.pagarSandbox(db, usuario.empresa_id, usuario.id, Number(params.id), datos.tarjeta, pagosCfg);
      enviarJson(res, r);
    } catch (err) {
      enviarJson(res, { error: err.message }, 400);
    }
  });

  ruta('POST', '/api/pagos/claves', async (req, res) => {
    const usuario = usuarioDe(req);
    if (!usuario) return enviarJson(res, { error: 'Sesión requerida' }, 401);
    if (usuario.rol !== 'admin') return enviarJson(res, { error: 'Solo el administrador' }, 403);
    if (!origenValido(req)) return enviarJson(res, { error: 'Origen no permitido' }, 403);
    const datos = await cuerpo(req);
    const r = pagos.crearClaveApi(db, usuario.empresa_id, usuario.id, datos.nombre || 'Costear');
    enviarJson(res, { id: r.id, clave: r.clave }, 201);
  });

  ruta('POST', '/api/pagos/webhook/stripe', async (req, res) => {
    let crudo;
    try { crudo = await leerCuerpo(req, 200_000); } catch { return enviarJson(res, { error: 'Cuerpo inválido' }, 400); }
    if (!pagos.verificarFirmaStripe(crudo, req.headers['stripe-signature'], pagosCfg.stripe.webhook)) {
      return enviarJson(res, { error: 'Firma inválida' }, 400);
    }
    let evento;
    try { evento = pagos.datosWebhookStripe(crudo); } catch { return enviarJson(res, { error: 'Evento inválido' }, 400); }
    if (!evento.referencia) return enviarJson(res, { recibido: true, ignorado: true });
    if (evento.tipo !== 'checkout.session.completed' && evento.tipo !== 'payment_intent.succeeded') {
      return enviarJson(res, { recibido: true, ignorado: true });
    }
    try {
      const r = pagos.confirmarPago(db, {
        referencia: evento.referencia, proveedor: 'stripe', montoCents: evento.montoCents,
        moneda: evento.moneda, eventoId: evento.eventoId, detalle: evento.tipo,
      });
      return enviarJson(res, { recibido: true, estado: r.estado });
    } catch (err) {
      return enviarJson(res, { error: err.message }, 404);
    }
  });

  ruta('POST', '/api/pagos/webhook/mercadopago', async (req, res, url) => {
    let crudo;
    try { crudo = await leerCuerpo(req, 200_000); } catch { return enviarJson(res, { error: 'Cuerpo inválido' }, 400); }
    let aviso = {};
    try { aviso = JSON.parse(crudo || '{}'); } catch { aviso = {}; }
    const dataId = String((aviso.data && aviso.data.id) || url.searchParams.get('data.id') || '');
    if (!dataId) return enviarJson(res, { recibido: true, ignorado: true });
    if (pagosCfg.modo === 'live' && !pagosCfg.mercadopago.webhook) {
      return enviarJson(res, { error: 'Falta MP_WEBHOOK_SECRET en producción' }, 503);
    }
    if (pagosCfg.mercadopago.webhook) {
      const firmaOk = pagos.verificarFirmaMercadoPago({
        cabecera: req.headers['x-signature'],
        requestId: req.headers['x-request-id'],
        secreto: pagosCfg.mercadopago.webhook,
        dataId,
      });
      if (!firmaOk) return enviarJson(res, { error: 'Firma inválida' }, 400);
    }
    try {
      const pago = await pagos.consultarPagoMercadoPago(pagosCfg, dataId);
      const referencia = pago.external_reference;
      if (!referencia) return enviarJson(res, { recibido: true, ignorado: true });
      if (pago.status === 'approved') {
        const r = pagos.confirmarPago(db, {
          referencia, proveedor: 'mercadopago',
          montoCents: Math.round(Number(pago.transaction_amount) * 100),
          moneda: String(pago.currency_id || 'USD').toUpperCase(),
          eventoId: 'mp:' + dataId, detalle: 'MercadoPago aprobado',
        });
        return enviarJson(res, { recibido: true, estado: r.estado });
      }
      if (pago.status === 'rejected' || pago.status === 'cancelled') {
        const r = pagos.rechazarPagoRemoto(db, { referencia, eventoId: 'mp:' + dataId, motivo: 'MercadoPago: ' + pago.status });
        return enviarJson(res, { recibido: true, estado: r.estado });
      }
      return enviarJson(res, { recibido: true, estado: pago.status });
    } catch (err) {
      return enviarJson(res, { error: err.message }, 404);
    }
  });

  ruta('GET', '/pago/ok', async (req, res, url) => {
    const ref = String(url.searchParams.get('ref') || '').replace(/[<>&]/g, '');
    enviarHtml(res, `<!doctype html><meta charset="utf-8"><title>Pago recibido</title>
      <div style="font-family:system-ui;padding:2.5rem;max-width:640px">
        <h1 style="font-size:20px">Pago recibido</h1>
        <p>La pasarela confirmó el pago${ref ? ' de la orden <strong>' + ref + '</strong>' : ''}.</p>
        <p>Vuelva a Costear y pulse <strong>Verificar pago</strong> para activar la licencia.</p>
        <p><a href="/">Volver a Costear</a></p>
      </div>`);
  });

  ruta('GET', '/pago/error', async (req, res) => {
    enviarHtml(res, `<!doctype html><meta charset="utf-8"><title>Pago no completado</title>
      <div style="font-family:system-ui;padding:2.5rem;max-width:640px">
        <h1 style="font-size:20px">El pago no se completó</h1>
        <p>Puede reintentarlo desde la pantalla de suscripción.</p>
        <p><a href="/">Volver a Costear</a></p>
      </div>`);
  });

  // --- servidor ---------------------------------------------------------

  return createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    try {
      if (url.pathname.startsWith('/assets/')) return await servirEstatico(res, url.pathname);
      if (url.pathname === '/favicon.ico') { res.writeHead(204, CABECERAS_BASE).end(); return; }

      if (url.pathname.startsWith('/api/pagos/')) {
        const cors = pagos.cabecerasCors(req.headers.origin, pagosCfg);
        for (const [k, v] of Object.entries(cors)) res.setHeader(k, v);
        if (req.method === 'OPTIONS') { res.writeHead(204, CABECERAS_BASE).end(); return; }
      }

      for (const r of rutas) {
        if (r.metodo !== req.method && !(r.metodo === 'GET' && req.method === 'HEAD')) continue;
        const m = r.regex.exec(url.pathname);
        if (!m) continue;
        const params = Object.fromEntries(r.claves.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        return await r.fn(req, res, url, params);
      }

      enviarHtml(res, `<!doctype html><meta charset="utf-8"><title>No encontrado</title>
        <p style="font-family:system-ui;padding:2rem">Ruta no encontrada: ${url.pathname.replace(/[<>&]/g, '')}
        · <a href="/">Volver al centro de control</a></p>`, 404);
    } catch (err) {
      console.error('[costear]', err);
      if (!res.headersSent) {
        enviarHtml(res, `<!doctype html><meta charset="utf-8"><title>Error</title>
          <p style="font-family:system-ui;padding:2rem">Ocurrió un error: ${String(err.message).replace(/[<>&]/g, '')}
          · <a href="/">Volver</a></p>`, 500);
      } else {
        res.end();
      }
    }
  });
}

export function iniciar({ port = 4173, host = '127.0.0.1', db = openDb() } = {}) {
  const servidor = createApp({ db });
  servidor.listen(port, host, () => {
    console.log(`Costear escuchando en http://${host}:${port}`);
    console.log('Empresa demo: admin@costear.local / demo1234');
  });
  return servidor;
}

const esPrincipal = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (esPrincipal) {
  iniciar({ port: Number(process.env.PORT || 4173), host: process.env.HOST || '127.0.0.1' });
}
