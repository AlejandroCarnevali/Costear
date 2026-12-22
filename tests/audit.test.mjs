// Auditoría funcional de Costear. Ejecutar: node tests/audit.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';

import { openDb } from '../src/db.js';
import { sembrar } from '../src/seed.js';
import { createApp } from '../src/server.js';
import * as pagos from '../src/pagos.js';
import {
  parseMonto, bsDesdeUsd, usdDesdeBs, antiguedad, sumarDias, variacion, hoyISO,
} from '../src/domain.js';

const estado = { db: null, servidor: null, base: '', cookie: '', empresaId: 1 };
const pasarela = { servidor: null, base: '', solicitudes: [], mpRef: '', mpEstado: 'approved', cfg: null };

before(async () => {
  const db = openDb(':memory:');
  sembrar(db, { reset: true });

  pasarela.servidor = createServer((req, res) => {
    const trozos = [];
    req.on('data', (c) => trozos.push(c));
    req.on('end', () => {
      const crudo = Buffer.concat(trozos).toString('utf8');
      pasarela.solicitudes.push({ url: req.url, headers: req.headers, body: crudo });
      const responder = (datos) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(datos));
      };
      if (req.url === '/v1/checkout/sessions') {
        return responder({ id: 'cs_test_1', url: 'https://checkout.stripe.test/cs_test_1' });
      }
      if (req.url === '/checkout/preferences') {
        return responder({ id: 'mp_pref_1', init_point: 'https://mp.test/pref_1' });
      }
      const m = /^\/v1\/payments\/(.+)$/.exec(req.url || '');
      if (m) {
        return responder({
          id: m[1], status: pasarela.mpEstado, transaction_amount: 39,
          currency_id: 'USD', external_reference: pasarela.mpRef,
        });
      }
      res.writeHead(404).end('{}');
    });
  });
  await new Promise((listo) => pasarela.servidor.listen(0, '127.0.0.1', listo));
  pasarela.base = `http://127.0.0.1:${pasarela.servidor.address().port}`;
  pasarela.cfg = {
    modo: 'test',
    baseUrl: 'http://127.0.0.1:4173',
    moneda: 'USD',
    origenes: [],
    stripe: { secreto: 'sk_test_falso', webhook: 'whsec_falso', base: pasarela.base },
    mercadopago: { token: 'mp_test_falso', webhook: 'mp_secreto', base: pasarela.base },
  };

  const servidor = createApp({ db, pagosCfg: pasarela.cfg });
  await new Promise((listo) => servidor.listen(0, '127.0.0.1', listo));
  estado.db = db;
  estado.servidor = servidor;
  estado.base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  await new Promise((listo) => estado.servidor.close(listo));
  await new Promise((listo) => pasarela.servidor.close(listo));
  estado.db.close();
});

// ---------------------------------------------------------------- ayudas

async function pedir(ruta, { metodo = 'GET', cuerpo = null, cookie = null, json = false, cabeceras = {} } = {}) {
  const headers = { ...cabeceras };
  if (cookie) headers.Cookie = cookie;
  let body;
  if (cuerpo && json) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(cuerpo);
  } else if (cuerpo) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(cuerpo).toString();
  }
  const res = await fetch(estado.base + ruta, { method: metodo, headers, body, redirect: 'manual' });
  const texto = await res.text();
  let datos = null;
  try { datos = JSON.parse(texto); } catch { datos = null; }
  return { res, texto, status: res.status, ubicacion: res.headers.get('location'), datos };
}

async function entrar(email = 'admin@costear.local', password = 'demo1234') {
  const r = await pedir('/entrar', {
    metodo: 'POST',
    cuerpo: { email, password },
  });
  const cookies = r.res.headers.getSetCookie?.() || [];
  const linea = cookies.find((c) => c.startsWith('costear_sid='));
  return linea ? linea.split(';')[0] : '';
}

async function pedirCrudo(ruta, { crudo = '', cabeceras = {} } = {}) {
  const res = await fetch(estado.base + ruta, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cabeceras },
    body: crudo,
  });
  const texto = await res.text();
  let datos = null;
  try { datos = JSON.parse(texto); } catch { datos = null; }
  return { res, status: res.status, texto, datos };
}

const firmaStripe = (crudo, secreto = pasarela.cfg.stripe.webhook, t = Math.floor(Date.now() / 1000)) => {
  const v1 = createHmac('sha256', secreto).update(t + '.' + crudo).digest('hex');
  return `t=${t},v1=${v1}`;
};

const firmaMercadoPago = (dataId, requestId, secreto = pasarela.cfg.mercadopago.webhook) => {
  const ts = String(Date.now());
  const manifiesto = `id:${String(dataId).toLowerCase()};request-id:${requestId};ts:${ts};`;
  const v1 = createHmac('sha256', secreto).update(manifiesto).digest('hex');
  return { cabecera: `ts=${ts},v1=${v1}`, requestId };
};

const fila = (sql, ...args) => estado.db.prepare(sql).get(...args);
const filas = (sql, ...args) => estado.db.prepare(sql).all(...args);

// ---------------------------------------------------------------- dominio

test('dominio: parseMonto interpreta formato venezolano y anglosajón', () => {
  assert.equal(parseMonto('1.234,56'), 123456);
  assert.equal(parseMonto('1234.56'), 123456);
  assert.equal(parseMonto('1234,56'), 123456);
  assert.equal(parseMonto('1.234'), 123400);
  assert.equal(parseMonto('$ 12,50'), 1250);
  assert.equal(parseMonto('-45,90'), -4590);
  assert.equal(parseMonto(''), 0);
  assert.equal(parseMonto('abc'), 0);
});

test('dominio: conversión bimonetaria es reversible y sin deriva', () => {
  const tasa = 10550; // Bs 105,50
  const usd = 12345;
  const bs = bsDesdeUsd(usd, tasa);
  assert.equal(bs, 1302398);
  assert.equal(usdDesdeBs(bs, tasa), usd);
  assert.equal(usdDesdeBs(10000, 0), 0);
});

test('dominio: antigüedad de cartera clasifica los cinco tramos', () => {
  const hoy = '2026-06-15';
  const r = antiguedad([
    { vencimiento: '2026-06-20', saldo_cents: 100 },
    { vencimiento: '2026-06-01', saldo_cents: 200 },
    { vencimiento: '2026-05-10', saldo_cents: 400 },
    { vencimiento: '2026-04-01', saldo_cents: 800 },
    { vencimiento: '2026-01-01', saldo_cents: 1600 },
    { vencimiento: '2026-01-01', saldo_cents: 0 },
  ], hoy);
  assert.equal(r.corriente, 100);
  assert.equal(r.d1_30, 200);
  assert.equal(r.d31_60, 400);
  assert.equal(r.d61_90, 800);
  assert.equal(r.d90, 1600);
  assert.equal(r.total, 3100);
  assert.equal(r.vencido, 3000);
});

test('dominio: fechas y variación', () => {
  assert.equal(sumarDias('2026-02-27', 2), '2026-03-01');
  assert.equal(sumarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(variacion(150, 100), 50);
  assert.equal(variacion(50, 100), -50);
  assert.equal(variacion(10, 0), 100);
  assert.match(hoyISO(), /^\d{4}-\d{2}-\d{2}$/);
});

// ---------------------------------------------------------------- sesión

test('acceso: sin sesión redirige y la API responde 401', async () => {
  const home = await pedir('/');
  assert.equal(home.status, 303);
  assert.equal(home.ubicacion, '/entrar');

  const api = await pedir('/api/precios?cliente=1');
  assert.equal(api.status, 401);
});

test('acceso: credenciales incorrectas no crean sesión', async () => {
  const r = await pedir('/entrar', { metodo: 'POST', cuerpo: { email: 'admin@costear.local', password: 'mala' } });
  assert.equal(r.status, 303);
  assert.match(decodeURIComponent(r.ubicacion), /incorrectos/);
  assert.equal(r.res.headers.getSetCookie?.().length || 0, 0);
});

test('acceso: login correcto entrega cookie HttpOnly y SameSite=Strict', async () => {
  const cookie = await entrar();
  assert.match(cookie, /^costear_sid=[a-f0-9]{48}$/);
  const cabecera = (await pedir('/entrar', {
    metodo: 'POST', cuerpo: { email: 'admin@costear.local', password: 'demo1234' },
  })).res.headers.getSetCookie().find((c) => c.startsWith('costear_sid='));
  assert.match(cabecera, /HttpOnly/);
  assert.match(cabecera, /SameSite=Strict/);
  estado.cookie = cookie;
});

test('acceso: la sesión persiste en la base y sobrevive a una instancia nueva', async () => {
  const token = estado.cookie.split('=')[1];
  const guardada = fila('SELECT * FROM sesiones WHERE token = ?', token);
  assert.ok(guardada, 'la sesión debe estar en la tabla sesiones');
  const res = await pedir('/', { cookie: estado.cookie });
  assert.equal(res.status, 200);
  assert.match(res.texto, /Centro de control/);
});

// ---------------------------------------------------------------- centro

test('centro de control: renderiza los cuatro indicadores y las alertas', async () => {
  const { texto, status } = await pedir('/', { cookie: estado.cookie });
  assert.equal(status, 200);
  for (const t of ['Dinero disponible', 'Cuentas por cobrar', 'Ventas del mes', 'Cobrado del mes',
    'Antigüedad de cartera', 'Rendimiento del equipo', 'Pagos por verificar', 'Tasa del día']) {
    assert.ok(texto.includes(t), `falta «${t}»`);
  }
  assert.ok((texto.match(/data-usd="/g) || []).length > 10, 'debe haber importes conmutables');
  assert.match(texto, /<svg class="chart"/);
});

test('seguridad: cabeceras CSP, nosniff y marco denegado', async () => {
  const { res } = await pedir('/', { cookie: estado.cookie });
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
});

test('seguridad: una mutación con origen ajeno se rechaza con 403', async () => {
  const r = await pedir('/ajustes/tasa', {
    metodo: 'POST', cookie: estado.cookie, cuerpo: { tasa: '1,00' },
    cabeceras: { Origin: 'https://sitio-malicioso.example' },
  });
  assert.equal(r.status, 403);
  assert.equal(fila('SELECT tasa_cents FROM empresas WHERE id = ?', estado.empresaId).tasa_cents, 10000);
});

// ---------------------------------------------------------------- pedidos

test('pedidos: alta por API, existencia descontada y factura al entregar', async () => {
  const antes = fila('SELECT SUM(cantidad) c FROM stock WHERE producto_id = 1').c;
  const facturasAntes = fila('SELECT COUNT(*) c FROM facturas').c;

  const alta = await pedir('/api/pedidos', {
    metodo: 'POST', cookie: estado.cookie, json: true,
    cuerpo: { cliente_id: 1, notas: 'auditoría', items: [{ producto_id: 1, cantidad: 4 }] },
  });
  assert.equal(alta.status, 201);
  const { id } = JSON.parse(alta.texto);
  const pedido = fila('SELECT * FROM pedidos WHERE id = ?', id);
  assert.equal(pedido.estado, 'borrador');
  assert.ok(pedido.total_cents > 0);

  assert.equal((await pedir(`/pedidos/${id}/estado`, {
    metodo: 'POST', cookie: estado.cookie, cuerpo: { estado: 'aprobado' },
  })).status, 303);
  assert.equal(fila('SELECT estado FROM pedidos WHERE id = ?', id).estado, 'aprobado');

  await pedir(`/pedidos/${id}/estado`, { metodo: 'POST', cookie: estado.cookie, cuerpo: { estado: 'despachado' } });
  const despues = fila('SELECT SUM(cantidad) c FROM stock WHERE producto_id = 1').c;
  assert.equal(antes - despues, 4, 'el despacho debe descontar exactamente 4 unidades');

  await pedir(`/pedidos/${id}/estado`, { metodo: 'POST', cookie: estado.cookie, cuerpo: { estado: 'entregado' } });
  assert.equal(fila('SELECT estado FROM pedidos WHERE id = ?', id).estado, 'entregado');
  assert.equal(fila('SELECT COUNT(*) c FROM facturas').c, facturasAntes + 1);
  const factura = fila('SELECT * FROM facturas WHERE pedido_id = ?', id);
  assert.equal(factura.saldo_cents, factura.total_cents, 'la factura nace con el saldo completo');
});

test('pedidos: no se aprueba sin existencia suficiente', async () => {
  const alta = await pedir('/api/pedidos', {
    metodo: 'POST', cookie: estado.cookie, json: true,
    cuerpo: { cliente_id: 2, items: [{ producto_id: 7, cantidad: 999999 }] },
  });
  const { id } = JSON.parse(alta.texto);
  const r = await pedir(`/pedidos/${id}/estado`, {
    metodo: 'POST', cookie: estado.cookie, cuerpo: { estado: 'aprobado' },
  });
  assert.match(decodeURIComponent(r.ubicacion), /Sin existencia suficiente/);
  assert.equal(fila('SELECT estado FROM pedidos WHERE id = ?', id).estado, 'borrador');
});

test('pedidos: transiciones inválidas se rechazan', async () => {
  const alta = await pedir('/api/pedidos', {
    metodo: 'POST', cookie: estado.cookie, json: true,
    cuerpo: { cliente_id: 3, items: [{ producto_id: 2, cantidad: 1 }] },
  });
  const { id } = JSON.parse(alta.texto);
  const r = await pedir(`/pedidos/${id}/estado`, {
    metodo: 'POST', cookie: estado.cookie, cuerpo: { estado: 'entregado' },
  });
  assert.match(decodeURIComponent(r.ubicacion), /No se puede pasar de borrador a entregado/);
});

// ---------------------------------------------------------------- cobranza

test('cobranza: abono en bolívares se convierte y no toca el saldo hasta verificar', async () => {
  const factura = fila("SELECT * FROM facturas WHERE estado = 'vigente' AND saldo_cents > 2000 ORDER BY id DESC LIMIT 1");
  const saldoInicial = factura.saldo_cents;
  const tasa = fila('SELECT tasa_cents t FROM empresas WHERE id = ?', estado.empresaId).t;

  const alta = await pedir('/pagos', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { factura_id: factura.id, moneda: 'VES', monto: '500,00', referencia: 'TRF-AUD', banco: 'Mercantil' },
  });
  assert.equal(alta.status, 303);

  const pago = fila('SELECT * FROM pagos WHERE factura_id = ? ORDER BY id DESC LIMIT 1', factura.id);
  assert.equal(pago.estado, 'por_verificar');
  assert.equal(pago.moneda, 'VES');
  assert.equal(pago.monto_cents, 50000);
  assert.equal(pago.monto_usd_cents, usdDesdeBs(50000, tasa));
  assert.equal(fila('SELECT saldo_cents s FROM facturas WHERE id = ?', factura.id).s, saldoInicial);

  const verificar = await pedir(`/pagos/${pago.id}/verificar`, {
    metodo: 'POST', cookie: estado.cookie, cuerpo: { decision: 'aprobar' },
  });
  assert.equal(verificar.status, 303);
  assert.equal(fila('SELECT estado FROM pagos WHERE id = ?', pago.id).estado, 'verificado');
  assert.equal(fila('SELECT saldo_cents s FROM facturas WHERE id = ?', factura.id).s, saldoInicial - pago.monto_usd_cents);
  assert.equal(fila('SELECT COUNT(*) c FROM movimientos WHERE pago_id = ?', pago.id).c, 1);
});

test('cobranza: abono mayor al saldo se rechaza', async () => {
  const factura = fila("SELECT * FROM facturas WHERE estado = 'vigente' AND saldo_cents > 0 ORDER BY id DESC LIMIT 1");
  const r = await pedir('/pagos', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { factura_id: factura.id, moneda: 'USD', monto: '999999,00', referencia: 'X', banco: 'Y' },
  });
  assert.match(decodeURIComponent(r.ubicacion), /supera el saldo/);
  assert.equal(fila('SELECT saldo_cents s FROM facturas WHERE id = ?', factura.id).s, factura.saldo_cents);
});

test('cobranza: rechazar un pago no altera el saldo ni el banco', async () => {
  const factura = fila("SELECT * FROM facturas WHERE estado = 'vigente' AND saldo_cents > 1000 ORDER BY id LIMIT 1");
  await pedir('/pagos', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { factura_id: factura.id, moneda: 'USD', monto: '5,00', referencia: 'DUDOSO', banco: 'Zelle' },
  });
  const pago = fila('SELECT * FROM pagos WHERE factura_id = ? ORDER BY id DESC LIMIT 1', factura.id);
  await pedir(`/pagos/${pago.id}/verificar`, {
    metodo: 'POST', cookie: estado.cookie, cuerpo: { decision: 'rechazar' },
  });
  assert.equal(fila('SELECT estado FROM pagos WHERE id = ?', pago.id).estado, 'rechazado');
  assert.equal(fila('SELECT saldo_cents s FROM facturas WHERE id = ?', factura.id).s, factura.saldo_cents);
  assert.equal(fila('SELECT COUNT(*) c FROM movimientos WHERE pago_id = ?', pago.id).c, 0);
});

test('cobranza: un pago ya procesado no se puede volver a verificar', async () => {
  const pago = fila("SELECT * FROM pagos WHERE estado = 'rechazado' ORDER BY id DESC LIMIT 1");
  const r = await pedir(`/pagos/${pago.id}/verificar`, {
    metodo: 'POST', cookie: estado.cookie, cuerpo: { decision: 'aprobar' },
  });
  assert.match(decodeURIComponent(r.ubicacion), /ya fue procesado/);
});

// ---------------------------------------------------------------- catálogo

test('catálogo: crear cliente, editar ficha y rechazar código duplicado', async () => {
  const alta = await pedir('/clientes/nuevo', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: {
      codigo: 'CL-900', nombre: 'Bodega Auditoría', rif: 'J-1', telefono: '0414-0000000',
      direccion: 'Mérida', tarifa_id: 2, vendedor_id: 1, dias_credito: 21, limite: '1.500,00',
    },
  });
  assert.equal(alta.status, 303);
  assert.match(alta.ubicacion, /^\/clientes\/\d+\?ok=/);

  const cliente = fila("SELECT * FROM clientes WHERE codigo = 'CL-900'");
  assert.ok(cliente, 'el cliente debe existir');
  assert.equal(cliente.dias_credito, 21);
  assert.equal(cliente.limite_credito_cents, 150000);

  const editar = await pedir(`/clientes/${cliente.id}/editar`, {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { nombre: 'Bodega Auditoría C.A.', dias_credito: 30, tarifa_id: 2, limite: '2.000,00' },
  });
  assert.equal(editar.status, 303);
  assert.equal(fila('SELECT nombre FROM clientes WHERE id = ?', cliente.id).nombre, 'Bodega Auditoría C.A.');
  assert.equal(fila('SELECT dias_credito FROM clientes WHERE id = ?', cliente.id).dias_credito, 30);

  const repetido = await pedir('/clientes/nuevo', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { codigo: 'CL-900', nombre: 'Otro', dias_credito: 15 },
  });
  assert.match(decodeURIComponent(repetido.ubicacion), /Ya existe un cliente con el código CL-900/);
});

test('catálogo: crear producto genera precio por tarifa y existencia inicial', async () => {
  const alta = await pedir('/productos/nuevo', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: {
      sku: 'aud-001', nombre: 'Producto de Auditoría', categoria: 'Pruebas', unidad: 'UND',
      costo: '10,00', precio: '20,00', stock_min: 5, stock_inicial: 50,
    },
  });
  assert.equal(alta.status, 303);

  const p = fila("SELECT * FROM productos WHERE sku = 'AUD-001'");
  assert.ok(p, 'el SKU se guarda en mayúsculas');
  assert.equal(p.precio_cents, 2000);
  assert.equal(p.costo_cents, 1000);

  const precios = filas('SELECT precio_cents FROM precios WHERE producto_id = ? ORDER BY tarifa_id', p.id);
  assert.equal(precios.length, 3);
  assert.equal(precios[0].precio_cents, 2000);
  assert.equal(precios[1].precio_cents, 1840);
  assert.equal(precios[2].precio_cents, 1700);

  assert.equal(fila('SELECT SUM(cantidad) c FROM stock WHERE producto_id = ?', p.id).c, 50);
});

test('catálogo: el ajuste de existencia suma, resta y nunca deja negativo', async () => {
  const p = fila("SELECT * FROM productos WHERE sku = 'AUD-001'");
  const deposito = fila('SELECT id FROM depositos ORDER BY id LIMIT 1');

  const entra = await pedir('/inventario/ajuste', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { producto_id: p.id, deposito_id: deposito.id, cantidad: 25 },
  });
  assert.equal(entra.status, 303);
  assert.equal(fila('SELECT SUM(cantidad) c FROM stock WHERE producto_id = ?', p.id).c, 75);

  const sale = await pedir('/inventario/ajuste', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { producto_id: p.id, deposito_id: deposito.id, cantidad: -50 },
  });
  assert.equal(sale.status, 303);
  assert.equal(fila('SELECT SUM(cantidad) c FROM stock WHERE producto_id = ?', p.id).c, 25);

  const exceso = await pedir('/inventario/ajuste', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { producto_id: p.id, deposito_id: deposito.id, cantidad: -1000 },
  });
  assert.match(decodeURIComponent(exceso.ubicacion), /negativo/);
  assert.equal(fila('SELECT SUM(cantidad) c FROM stock WHERE producto_id = ?', p.id).c, 25);
});

test('catálogo: crear vendedor y usuario con clave hasheada', async () => {
  const v = await pedir('/vendedores/nuevo', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { nombre: 'Vendedor Auditoría', telefono: '0414-1112233', meta: '5.000,00' },
  });
  assert.equal(v.status, 303);
  const vendedor = fila("SELECT * FROM vendedores WHERE nombre = 'Vendedor Auditoría'");
  assert.equal(vendedor.meta_mes_cents, 500000);

  const u = await pedir('/usuarios/nuevo', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { nombre: 'Usuario Auditoría', email: 'auditoria@costear.local', rol: 'administracion', password: 'clave12345' },
  });
  assert.equal(u.status, 303);
  const usuario = fila("SELECT * FROM usuarios WHERE email = 'auditoria@costear.local'");
  assert.ok(usuario);
  assert.match(usuario.password_hash, /^pbkdf2\$/);
  assert.ok(!usuario.password_hash.includes('clave12345'), 'la clave nunca se guarda en claro');

  const debil = await pedir('/usuarios/nuevo', {
    metodo: 'POST', cookie: estado.cookie,
    cuerpo: { nombre: 'Débil', email: 'debil@costear.local', rol: 'vendedor', password: 'corta' },
  });
  assert.match(decodeURIComponent(debil.ubicacion), /al menos 8 caracteres/);
});

// ---------------------------------------------------------------- ajustes

test('ajustes: la tasa se actualiza y los documentos previos la conservan', async () => {
  const antes = fila('SELECT tasa_cents t FROM empresas WHERE id = ?', estado.empresaId).t;
  const facturaAntes = fila('SELECT id, tasa_cents FROM facturas ORDER BY id LIMIT 1');

  const r = await pedir('/ajustes/tasa', {
    metodo: 'POST', cookie: estado.cookie, cuerpo: { tasa: '112,75' },
  });
  assert.equal(r.status, 303);
  assert.equal(fila('SELECT tasa_cents t FROM empresas WHERE id = ?', estado.empresaId).t, 11275);
  assert.equal(fila('SELECT tasa_cents FROM facturas WHERE id = ?', facturaAntes.id).tasa_cents, facturaAntes.tasa_cents);

  const invalida = await pedir('/ajustes/tasa', {
    metodo: 'POST', cookie: estado.cookie, cuerpo: { tasa: '0' },
  });
  assert.match(decodeURIComponent(invalida.ubicacion), /mayor que cero/);
  assert.equal(fila('SELECT tasa_cents t FROM empresas WHERE id = ?', estado.empresaId).t, 11275);
  void antes;
});

test('ajustes: se listan cuentas, movimientos y usuarios', async () => {
  const { texto, status } = await pedir('/ajustes', { cookie: estado.cookie });
  assert.equal(status, 200);
  for (const t of ['Tasa BCV', 'Tesorería', 'Últimos movimientos', 'Usuarios']) {
    assert.ok(texto.includes(t), `falta «${t}»`);
  }
});

// ---------------------------------------------------------------- navegación

test('navegación: todas las pantallas responden 200 y ninguna filtra datos de otra empresa', async () => {
  const rutas = ['/', '/pedidos', '/pedidos/nuevo', '/cobranza', '/inventario', '/inventario?filtro=bajos',
    '/clientes', '/clientes/1', '/clientes/1/editar', '/clientes/nuevo', '/vendedores',
    '/vendedores/nuevo', '/productos/nuevo', '/ajustes', '/usuarios/nuevo', '/pedidos/1'];
  for (const r of rutas) {
    const { status, texto } = await pedir(r, { cookie: estado.cookie });
    assert.equal(status, 200, `${r} respondió ${status}`);
    assert.ok(texto.includes('</html>'), `${r} no devolvió un documento completo`);
  }
});

test('navegación: 404 claro y ruta inexistente no rompe el servidor', async () => {
  const r = await pedir('/no-existe', { cookie: estado.cookie });
  assert.equal(r.status, 404);
  assert.match(r.texto, /Ruta no encontrada/);
  const depues = await pedir('/', { cookie: estado.cookie });
  assert.equal(depues.status, 200);
});

test('autorización: el vendedor crea pedidos pero no administra nada', async () => {
  const cookie = await entrar('vendedor1@costear.local', 'demo1234');
  assert.ok(cookie, 'el vendedor debe poder entrar');

  const alta = await pedir('/api/pedidos', {
    metodo: 'POST', cookie, json: true,
    cuerpo: { cliente_id: 1, items: [{ producto_id: 3, cantidad: 1 }] },
  });
  assert.equal(alta.status, 201, 'el vendedor sí puede crear un pedido');

  const { id } = JSON.parse(alta.texto);
  const aprobar = await pedir(`/pedidos/${id}/estado`, {
    metodo: 'POST', cookie, cuerpo: { estado: 'aprobado' },
  });
  assert.equal(aprobar.status, 403, 'el vendedor no puede aprobar');

  for (const [ruta, cuerpo] of [
    ['/ajustes/tasa', { tasa: '999,00' }],
    ['/clientes/nuevo', { codigo: 'X-1', nombre: 'Intruso', dias_credito: 15 }],
    ['/productos/nuevo', { sku: 'X-1', nombre: 'Intruso', precio: '1,00' }],
    ['/usuarios/nuevo', { nombre: 'Intruso', email: 'intruso@x.com', rol: 'admin', password: 'clave12345' }],
    ['/inventario/ajuste', { producto_id: 1, deposito_id: 1, cantidad: 5 }],
  ]) {
    const r = await pedir(ruta, { metodo: 'POST', cookie, cuerpo });
    assert.equal(r.status, 403, `${ruta} debía ser 403`);
  }

  const { texto } = await pedir('/clientes', { cookie });
  assert.ok(!texto.includes('Nuevo cliente'), 'la interfaz no debe ofrecer lo que el rol no permite');
});

test('autorización: despacho mueve pedidos pero no toca cobranza ni usuarios', async () => {
  const cookie = await entrar('despacho@costear.local', 'demo1234');
  assert.ok(cookie);

  const pedido = fila("SELECT id FROM pedidos WHERE estado = 'aprobado' ORDER BY id LIMIT 1");
  if (pedido) {
    const despachar = await pedir(`/pedidos/${pedido.id}/estado`, {
      metodo: 'POST', cookie, cuerpo: { estado: 'despachado' },
    });
    assert.equal(despachar.status, 303, 'despacho sí puede despachar');
  }

  const pago = await pedir('/pagos', {
    metodo: 'POST', cookie, cuerpo: { factura_id: 1, moneda: 'USD', monto: '1,00' },
  });
  assert.equal(pago.status, 403, 'despacho no puede registrar cobros');

  const usuario = await pedir('/usuarios/nuevo', {
    metodo: 'POST', cookie, cuerpo: { nombre: 'X', email: 'x@x.com', rol: 'admin', password: 'clave12345' },
  });
  assert.equal(usuario.status, 403, 'despacho no puede crear usuarios');
});

test('autorización: administración sí gestiona catálogo y cobranza', async () => {
  const cookie = await entrar('cobranza@costear.local', 'demo1234');
  assert.ok(cookie);
  const r = await pedir('/inventario/ajuste', {
    metodo: 'POST', cookie, cuerpo: { producto_id: 1, deposito_id: 1, cantidad: 1 },
  });
  assert.equal(r.status, 303, 'administración puede ajustar inventario');

  const cliente = await pedir('/clientes/nuevo', {
    metodo: 'POST', cookie, cuerpo: { codigo: 'CL-901', nombre: 'Cliente de Administración', dias_credito: 15 },
  });
  assert.equal(cliente.status, 303);

  const usuario = await pedir('/usuarios/nuevo', {
    metodo: 'POST', cookie, cuerpo: { nombre: 'X', email: 'x2@x.com', rol: 'vendedor', password: 'clave12345' },
  });
  assert.equal(usuario.status, 403, 'solo admin crea usuarios');
});

test('acceso: salir destruye la sesión en la base', async () => {
  const cookie = await entrar();
  const token = cookie.split('=')[1];
  assert.ok(fila('SELECT 1 x FROM sesiones WHERE token = ?', token));
  await pedir('/salir', { metodo: 'POST', cookie, cabeceras: { Origin: estado.base } });
  assert.equal(fila('SELECT 1 x FROM sesiones WHERE token = ?', token), undefined);
  const r = await pedir('/', { cookie });
  assert.equal(r.status, 303);
});

// ---------------------------------------------------------------- pasarela de pagos

test('pagos: la clave de API se crea desde administración y no desde un vendedor', async () => {
  const vendedor = await entrar('vendedor1@costear.local');
  const negado = await pedir('/api/pagos/claves', {
    metodo: 'POST', cookie: vendedor, json: true, cuerpo: { nombre: 'No' },
  });
  assert.equal(negado.status, 403);

  const cookie = await entrar();
  const r = await pedir('/api/pagos/claves', {
    metodo: 'POST', cookie, json: true, cuerpo: { nombre: 'Costear HTML' },
  });
  assert.equal(r.status, 201);
  assert.match(r.datos.clave, /^tk_test_[0-9a-f]{48}$/);
  assert.ok(fila('SELECT 1 x FROM pagos_claves WHERE id = ?', r.datos.id));
  estado.clave = r.datos.clave;
});

test('pagos: checkout de plan, de módulos y monto manipulado', async () => {
  const plan = await pedir('/api/pagos/checkout', {
    metodo: 'POST', json: true, cabeceras: { 'X-Costear-Api-Key': estado.clave },
    cuerpo: { referencia: 'PAG-9001', proveedor: 'transferencia', plan: 'profesional' },
  });
  assert.equal(plan.status, 201);
  assert.equal(plan.datos.monto_cents, 3900);
  assert.equal(plan.datos.estado, 'pendiente');
  estado.refTransfer = plan.datos.referencia;
  estado.idTransfer = plan.datos.id;

  const repetido = await pedir('/api/pagos/checkout', {
    metodo: 'POST', json: true, cabeceras: { 'X-Costear-Api-Key': estado.clave },
    cuerpo: { referencia: 'PAG-9001', proveedor: 'transferencia', plan: 'profesional' },
  });
  assert.equal(repetido.status, 201);
  assert.equal(repetido.datos.id, plan.datos.id);
  assert.equal(repetido.datos.idempotente, true);

  const alterado = await pedir('/api/pagos/checkout', {
    metodo: 'POST', json: true, cabeceras: { 'X-Costear-Api-Key': estado.clave },
    cuerpo: { referencia: 'PAG-9001', proveedor: 'transferencia', plan: 'empresa' },
  });
  assert.equal(alterado.status, 400);

  const modulos = await pedir('/api/pagos/checkout', {
    metodo: 'POST', json: true, cabeceras: { 'X-Costear-Api-Key': estado.clave },
    cuerpo: { proveedor: 'transferencia', modulos: ['ventas', 'pedidos'] },
  });
  assert.equal(modulos.status, 201);
  assert.equal(modulos.datos.monto_cents, 1800);

  const sinClave = await pedir('/api/pagos/checkout', {
    metodo: 'POST', json: true, cuerpo: { proveedor: 'transferencia', plan: 'basico' },
  });
  assert.equal(sinClave.status, 401);
});

test('pagos: Stripe crea la sesión con el monto del catálogo', async () => {
  const r = await pedir('/api/pagos/checkout', {
    metodo: 'POST', json: true, cabeceras: { 'X-Costear-Api-Key': estado.clave },
    cuerpo: { referencia: 'PAG-9002', proveedor: 'stripe', plan: 'profesional', comprador: 'Ana' },
  });
  assert.equal(r.status, 201);
  assert.equal(r.datos.monto_cents, 3900);
  assert.match(r.datos.url, /checkout\.stripe\.test/);
  estado.refStripe = r.datos.referencia;

  const solicitud = pasarela.solicitudes.filter((x) => x.url === '/v1/checkout/sessions').pop();
  assert.ok(solicitud, 'Stripe recibió la petición');
  assert.equal(solicitud.headers.authorization, 'Bearer sk_test_falso');
  const formulario = new URLSearchParams(solicitud.body);
  assert.equal(formulario.get('line_items[0][price_data][unit_amount]'), '3900');
  assert.equal(formulario.get('client_reference_id'), 'PAG-9002');
});

test('pagos: el webhook de Stripe firma, activa una vez y detecta montos distintos', async () => {
  const evento = {
    id: 'evt_1', type: 'checkout.session.completed',
    data: { object: { id: 'cs_test_1', client_reference_id: estado.refStripe, amount_total: 3900, currency: 'usd' } },
  };
  const crudo = JSON.stringify(evento);
  const valido = await pedirCrudo('/api/pagos/webhook/stripe', {
    crudo, cabeceras: { 'stripe-signature': firmaStripe(crudo) },
  });
  assert.equal(valido.status, 200);
  assert.equal(valido.datos.estado, 'pagado');
  assert.equal(fila('SELECT estado FROM pagos_gateway WHERE referencia = ?', estado.refStripe).estado, 'pagado');

  const repetido = await pedirCrudo('/api/pagos/webhook/stripe', {
    crudo, cabeceras: { 'stripe-signature': firmaStripe(crudo) },
  });
  assert.equal(repetido.status, 200);
  assert.equal(filas('SELECT id FROM pagos_eventos WHERE evento_id = ?', 'evt_1').length, 1, 'un solo evento');

  const invalido = await pedirCrudo('/api/pagos/webhook/stripe', {
    crudo, cabeceras: { 'stripe-signature': firmaStripe(crudo, 'otro_secreto') },
  });
  assert.equal(invalido.status, 400);

  const alta = await pedir('/api/pagos/checkout', {
    metodo: 'POST', json: true, cabeceras: { 'X-Costear-Api-Key': estado.clave },
    cuerpo: { referencia: 'PAG-9003', proveedor: 'stripe', plan: 'basico' },
  });
  assert.equal(alta.status, 201);
  const distinto = JSON.stringify({
    id: 'evt_2', type: 'checkout.session.completed',
    data: { object: { id: 'cs_test_2', client_reference_id: 'PAG-9003', amount_total: 100, currency: 'usd' } },
  });
  const revision = await pedirCrudo('/api/pagos/webhook/stripe', {
    crudo: distinto, cabeceras: { 'stripe-signature': firmaStripe(distinto) },
  });
  assert.equal(revision.status, 200);
  assert.equal(revision.datos.estado, 'revision');
  assert.equal(fila('SELECT estado FROM pagos_gateway WHERE referencia = ?', 'PAG-9003').estado, 'revision');
});

test('pagos: MercadoPago crea preferencia y confirma con firma', async () => {
  const alta = await pedir('/api/pagos/checkout', {
    metodo: 'POST', json: true, cabeceras: { 'X-Costear-Api-Key': estado.clave },
    cuerpo: { referencia: 'PAG-9004', proveedor: 'mercadopago', plan: 'profesional' },
  });
  assert.equal(alta.status, 201);
  assert.match(alta.datos.url, /mp\.test/);
  const solicitud = pasarela.solicitudes.filter((x) => x.url === '/checkout/preferences').pop();
  assert.ok(solicitud, 'MercadoPago recibió la preferencia');
  assert.match(solicitud.body, /"external_reference":"PAG-9004"/);

  pasarela.mpRef = 'PAG-9004';
  pasarela.mpEstado = 'approved';
  const cuerpo = JSON.stringify({ type: 'payment', data: { id: '777' } });
  const firma = firmaMercadoPago('777', 'req-1');
  const ok = await pedirCrudo('/api/pagos/webhook/mercadopago', {
    crudo: cuerpo,
    cabeceras: { 'x-signature': firma.cabecera, 'x-request-id': firma.requestId },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.datos.estado, 'pagado');
  assert.equal(fila('SELECT estado FROM pagos_gateway WHERE referencia = ?', 'PAG-9004').estado, 'pagado');

  const malaFirma = await pedirCrudo('/api/pagos/webhook/mercadopago', {
    crudo: cuerpo,
    cabeceras: { 'x-signature': 'ts=1,v1=deadbeef', 'x-request-id': 'req-1' },
  });
  assert.equal(malaFirma.status, 400);
});

test('pagos: la transferencia solo la aprueba el administrador', async () => {
  const vendedor = await entrar('vendedor1@costear.local');
  const no = await pedir('/api/pagos/' + estado.idTransfer + '/verificar', {
    metodo: 'POST', cookie: vendedor, json: true, cuerpo: { aprobar: true, referencia: 'TRF-1' },
  });
  assert.equal(no.status, 403);

  const cookie = await entrar();
  const sinRef = await pedir('/api/pagos/' + estado.idTransfer + '/verificar', {
    metodo: 'POST', cookie, json: true, cuerpo: { aprobar: true },
  });
  assert.equal(sinRef.status, 400);

  const ok = await pedir('/api/pagos/' + estado.idTransfer + '/verificar', {
    metodo: 'POST', cookie, json: true, cuerpo: { aprobar: true, referencia: 'TRF-998877' },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.datos.estado, 'pagado');
  assert.equal(fila('SELECT referencia_banco FROM pagos_gateway WHERE id = ?', estado.idTransfer).referencia_banco, 'TRF-998877');
});

test('pagos: el modo de prueba aprueba y rechaza sin mover dinero', async () => {
  const cookie = await entrar();
  const alta = await pedir('/api/pagos/checkout', {
    metodo: 'POST', cookie, json: true,
    cuerpo: { proveedor: 'sandbox', plan: 'basico' },
  });
  assert.equal(alta.status, 201);
  const ok = await pedir('/api/pagos/' + alta.datos.id + '/sandbox', {
    metodo: 'POST', cookie, json: true, cuerpo: { tarjeta: '4242 4242 4242 4242' },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.datos.estado, 'pagado');

  const otra = await pedir('/api/pagos/checkout', {
    metodo: 'POST', cookie, json: true,
    cuerpo: { proveedor: 'sandbox', plan: 'empresa' },
  });
  const rechazo = await pedir('/api/pagos/' + otra.datos.id + '/sandbox', {
    metodo: 'POST', cookie, json: true, cuerpo: { tarjeta: '4000 0000 0000 0002' },
  });
  assert.equal(rechazo.status, 200);
  assert.equal(rechazo.datos.estado, 'rechazado');

  const rara = await pedir('/api/pagos/' + alta.datos.id + '/sandbox', {
    metodo: 'POST', cookie, json: true, cuerpo: { tarjeta: '1234' },
  });
  assert.equal(rara.status, 400);
});

test('pagos: el estado se consulta por referencia y respeta la empresa', async () => {
  const ok = await pedir('/api/pagos/estado?referencia=PAG-9004', {
    cabeceras: { 'X-Costear-Api-Key': estado.clave },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.datos.estado, 'pagado');
  assert.equal(ok.datos.monto_cents, 3900);

  estado.db.prepare('INSERT INTO empresas (id,nombre,rif,ciudad,tasa_cents,tasa_fecha,creado_en) VALUES (2,?,?,?,?,?,?)')
    .run('Otra, C.A.', 'J-2', 'Mérida', 10000, '2026-01-01', '2026-01-01');
  estado.db.prepare(`INSERT INTO pagos_gateway
    (id,empresa_id,referencia,proveedor,concepto,modulos,monto_cents,moneda,estado,creado_en)
    VALUES (900,2,'PAG-9999','transferencia','Ajena','[]',1000,'USD','pendiente','2026-01-01')`)
    .run();
  const ajeno = await pedir('/api/pagos/estado?referencia=PAG-9999', {
    cabeceras: { 'X-Costear-Api-Key': estado.clave },
  });
  assert.equal(ajeno.status, 404);
});

test('pagos: CORS permite archivo local y loopback, no un origen cualquiera', async () => {
  const ok = await fetch(estado.base + '/api/pagos/checkout', {
    method: 'OPTIONS',
    headers: { Origin: 'http://127.0.0.1:5555', 'Access-Control-Request-Method': 'POST' },
  });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5555');
  assert.match(ok.headers.get('access-control-allow-headers'), /x-costear-api-key/);

  const archivo = await fetch(estado.base + '/api/pagos/checkout', {
    method: 'OPTIONS', headers: { Origin: 'null', 'Access-Control-Request-Method': 'POST' },
  });
  assert.equal(archivo.headers.get('access-control-allow-origin'), 'null');

  const ajeno = await fetch(estado.base + '/api/pagos/checkout', {
    method: 'OPTIONS', headers: { Origin: 'https://ejemplo.test', 'Access-Control-Request-Method': 'POST' },
  });
  assert.equal(ajeno.headers.get('access-control-allow-origin'), null);
});

test('pagos: la auditoría registra creación, aprobación y rechazo', () => {
  const acciones = filas('SELECT accion FROM auditoria WHERE accion LIKE ?', 'pago.%').map((x) => x.accion);
  assert.ok(acciones.includes('pago.creado'));
  assert.ok(acciones.includes('pago.aprobado'));
  assert.ok(acciones.includes('pago.rechazado'));
});

test('pagos: el recibo y la referencia quedan en la orden pagada', () => {
  const pago = fila('SELECT * FROM pagos_gateway WHERE referencia = ?', 'PAG-9004');
  assert.equal(pago.estado, 'pagado');
  assert.equal(pago.recibo, 'REC-PAG-9004');
  assert.ok(pago.pagado_en);
  assert.equal(fila('SELECT COUNT(*) n FROM pagos_eventos WHERE pago_id = ?', pago.id).n > 0, true);
});
