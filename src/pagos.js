// Costear — pasarela de pagos del servidor.
//
// Soporta Stripe Checkout, MercadoPago Checkout Pro, transferencia bancaria y
// un modo de prueba. No usa dependencias: habla con las APIs por HTTPS y firma
// los webhooks con HMAC-SHA256. Las claves secretas viven solo en el entorno.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const PLANES = {
  basico: { nombre: 'Básico', precio_cents: 1900 },
  profesional: { nombre: 'Profesional', precio_cents: 3900 },
  empresa: { nombre: 'Empresa', precio_cents: 7900 },
};

// Mismos precios que el catálogo del producto de un solo archivo.
export const MODULOS = {
  ventas: 900, pedidos: 900, clientes: 400, vendedores: 400,
  cobranza: 500, inventario: 500, compras: 700, proveedores: 300,
  caja: 500, devoluciones: 300, finanzas: 600, gastos: 500,
  libros: 600, reportes: 500, relaciones: 400, nomina: 800,
  flota: 600, carga: 400, tareas: 300, mensajes: 300,
};

export const PROVEEDORES = ['stripe', 'mercadopago', 'transferencia', 'sandbox'];

export function configPagos(env = process.env) {
  return {
    modo: env.PAGOS_MODO === 'live' ? 'live' : 'test',
    baseUrl: (env.PAGOS_BASE_URL || 'http://127.0.0.1:4173').replace(/\/+$/, ''),
    moneda: 'USD',
    origenes: String(env.PAGOS_ORIGENES || '').split(',').map((x) => x.trim()).filter(Boolean),
    stripe: {
      secreto: env.STRIPE_SECRET_KEY || '',
      webhook: env.STRIPE_WEBHOOK_SECRET || '',
      base: (env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/+$/, ''),
    },
    mercadopago: {
      token: env.MP_ACCESS_TOKEN || '',
      webhook: env.MP_WEBHOOK_SECRET || '',
      base: (env.MP_API_BASE || 'https://api.mercadopago.com').replace(/\/+$/, ''),
    },
  };
}

const ahora = () => new Date().toISOString();
const hoy = () => new Date().toISOString().slice(0, 10);
const seguro = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
const hash = (texto) => createHash('sha256').update(String(texto)).digest('hex');

function fila(db, sql, ...args) { return db.prepare(sql).get(...args); }
function filas(db, sql, ...args) { return db.prepare(sql).all(...args); }

function evento(db, pagoId, tipo, detalle, eventoId = null) {
  if (eventoId) {
    const repetido = fila(db, 'SELECT id FROM pagos_eventos WHERE pago_id = ? AND evento_id = ?', pagoId, eventoId);
    if (repetido) return false;
  }
  db.prepare('INSERT INTO pagos_eventos (pago_id,tipo,evento_id,detalle,creado_en) VALUES (?,?,?,?,?)')
    .run(pagoId, tipo, eventoId, String(detalle || '').slice(0, 300), ahora());
  return true;
}

function auditar(db, empresaId, usuarioId, accion, entidad, entidadId, detalle) {
  db.prepare('INSERT INTO auditoria (empresa_id,usuario_id,accion,entidad,entidad_id,detalle,creado_en) VALUES (?,?,?,?,?,?,?)')
    .run(empresaId, usuarioId || null, accion, entidad, entidadId || null, detalle || '', ahora());
}

export function permitirOrigen(origin, cfg = configPagos()) {
  if (!origin) return false;
  if (origin === 'null') return true; // archivo local: el producto se abre con doble clic
  if (cfg.origenes.includes(origin)) return true;
  try {
    const u = new URL(origin);
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '::1';
  } catch { return false; }
}

export function cabecerasCors(origin, cfg = configPagos()) {
  if (!permitirOrigen(origin, cfg)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'content-type,x-costear-api-key,x-timon-api-key',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

// ------------------------------------------------------------ claves de API

export function crearClaveApi(db, empresaId, usuarioId, nombre = 'Costear') {
  const prefijo = configPagos().modo === 'live' ? 'tk_live' : 'tk_test';
  const clave = prefijo + '_' + randomBytes(24).toString('hex');
  const id = Number(fila(db, 'SELECT COALESCE(MAX(id),0)+1 AS id FROM pagos_claves').id);
  db.prepare('INSERT INTO pagos_claves (id,empresa_id,nombre,hash,creado_por,creado_en,activo) VALUES (?,?,?,?,?,?,1)')
    .run(id, empresaId, String(nombre).slice(0, 80), hash(clave), usuarioId || null, ahora());
  auditar(db, empresaId, usuarioId, 'pagos.clave.creada', 'pagos_clave', id, String(nombre).slice(0, 80));
  return { id, clave };
}

export function autenticarApiKey(db, req) {
  const crudo = String(req.headers['x-costear-api-key'] || req.headers['x-timon-api-key'] || '').trim();
  if (!crudo) return null;
  const encontrada = fila(db,
    'SELECT c.id, c.empresa_id FROM pagos_claves c JOIN empresas e ON e.id = c.empresa_id WHERE c.hash = ? AND c.activo = 1',
    hash(crudo));
  return encontrada ? { claveId: encontrada.id, empresaId: encontrada.empresa_id } : null;
}

// ------------------------------------------------------------ órdenes

function normalizarMonto(datos) {
  let plan = null;
  let modulos = [];
  let monto = 0;
  let concepto = '';

  if (datos.plan) {
    if (!PLANES[datos.plan]) throw new Error('Plan desconocido');
    plan = datos.plan;
    monto = PLANES[plan].precio_cents;
    concepto = 'Plan ' + PLANES[plan].nombre + ' · 30 días';
  } else {
    modulos = (Array.isArray(datos.modulos) ? datos.modulos : []).map(String)
      .filter((id, i, arr) => MODULOS[id] && arr.indexOf(id) === i);
    if (!modulos.length) throw new Error('La licencia necesita al menos un módulo');
    monto = modulos.reduce((s, id) => s + MODULOS[id], 0);
    concepto = 'Licencia de ' + modulos.length + ' módulo(s)';
  }
  if (!monto || monto <= 0) throw new Error('Monto inválido');
  if (datos.monto_cents != null && Number(datos.monto_cents) !== monto) {
    throw new Error('El monto no coincide con el precio del catálogo');
  }
  return { plan, modulos, monto, concepto };
}

function precioProveedor(proveedor, cfg) {
  if (!PROVEEDORES.includes(proveedor)) throw new Error('Pasarela desconocida');
  if (proveedor === 'sandbox' && cfg.modo === 'live') throw new Error('El modo de prueba está deshabilitado');
  if (proveedor === 'stripe' && !cfg.stripe.secreto) throw new Error('Falta STRIPE_SECRET_KEY');
  if (proveedor === 'mercadopago' && !cfg.mercadopago.token) throw new Error('Falta MP_ACCESS_TOKEN');
}

async function sesionStripe(orden, cfg) {
  const retorno = orden.url_retorno || (cfg.baseUrl + '/pago/ok');
  const cuerpo = new URLSearchParams({
    mode: 'payment',
    success_url: retorno + (retorno.includes('?') ? '&' : '?') + 'ref=' + encodeURIComponent(orden.referencia),
    cancel_url: cfg.baseUrl + '/pago/error?ref=' + encodeURIComponent(orden.referencia),
    client_reference_id: orden.referencia,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(orden.monto_cents),
    'line_items[0][price_data][product_data][name]': orden.concepto,
    'metadata[referencia]': orden.referencia,
    'payment_intent_data[metadata][referencia]': orden.referencia,
  });
  const res = await fetch(cfg.stripe.base + '/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + cfg.stripe.secreto, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: cuerpo.toString(),
  });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Stripe rechazó la sesión: ' + (datos.error?.message || res.status));
  if (!datos.id || !datos.url) throw new Error('Stripe no devolvió la sesión');
  return { externo_id: datos.id, url: datos.url };
}

async function sesionMercadoPago(orden, cfg) {
  const retorno = orden.url_retorno || (cfg.baseUrl + '/pago/ok');
  const cuerpo = {
    items: [{
      title: orden.concepto, quantity: 1, currency_id: 'USD',
      unit_price: orden.monto_cents / 100,
    }],
    external_reference: orden.referencia,
    back_urls: { success: retorno, failure: cfg.baseUrl + '/pago/error', pending: retorno },
    auto_return: 'approved',
    notification_url: cfg.baseUrl + '/api/pagos/webhook/mercadopago',
    metadata: { referencia: orden.referencia },
  };
  const res = await fetch(cfg.mercadopago.base + '/checkout/preferences', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + cfg.mercadopago.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('MercadoPago rechazó la preferencia: ' + (datos.message || res.status));
  if (!datos.id || !datos.init_point) throw new Error('MercadoPago no devolvió la preferencia');
  return { externo_id: String(datos.id), url: datos.init_point };
}

/**
 * Crea una orden y, si aplica, la sesión en la pasarela.
 * Es idempotente por `referencia`: reintentar la misma orden devuelve la misma.
 */
export async function crearCheckout(db, { empresaId, usuarioId, datos, cfg = configPagos() }) {
  const proveedor = String(datos.proveedor || '');
  precioProveedor(proveedor, cfg);
  const { plan, modulos, monto, concepto } = normalizarMonto(datos);

  const empresa = fila(db, 'SELECT id, nombre FROM empresas WHERE id = ?', empresaId);
  if (!empresa) throw new Error('Empresa no válida');

  let referencia = String(datos.referencia || '').trim();
  if (referencia) {
    if (!/^PAG-\d{4,}$/.test(referencia)) throw new Error('Referencia inválida');
    const existente = fila(db, 'SELECT * FROM pagos_gateway WHERE empresa_id = ? AND referencia = ?', empresaId, referencia);
    if (existente) {
      if (existente.monto_cents !== monto || existente.proveedor !== proveedor) {
        throw new Error('La referencia ya existe con otro monto o pasarela');
      }
      // Reintento: la orden quedó pendiente sin sesión (falló el proveedor).
      if (existente.estado === 'pendiente' && !existente.url_pago &&
        (proveedor === 'stripe' || proveedor === 'mercadopago')) {
        try {
          const sesion = proveedor === 'stripe'
            ? await sesionStripe({ referencia, concepto: existente.concepto, monto_cents: existente.monto_cents, url_retorno: existente.url_retorno }, cfg)
            : await sesionMercadoPago({ referencia, concepto: existente.concepto, monto_cents: existente.monto_cents, url_retorno: existente.url_retorno }, cfg);
          db.prepare('UPDATE pagos_gateway SET externo_id = ?, url_pago = ? WHERE id = ?')
            .run(sesion.externo_id, sesion.url, existente.id);
          evento(db, existente.id, 'pasarela', 'Sesión reintentada en ' + proveedor);
          auditar(db, empresaId, usuarioId, 'pago.sesion', 'pago', existente.id, referencia + ' · reintento');
          return {
            id: existente.id, referencia, estado: 'pendiente', monto_cents: existente.monto_cents,
            moneda: existente.moneda, proveedor, url: sesion.url, externo_id: sesion.externo_id,
            idempotente: true,
          };
        } catch (err) {
          db.prepare("UPDATE pagos_gateway SET estado = 'rechazado', notas = ? WHERE id = ?")
            .run(String(err.message).slice(0, 240), existente.id);
          evento(db, existente.id, 'proveedor.error', err.message);
          throw err;
        }
      }
      return {
        id: existente.id, referencia: existente.referencia, estado: existente.estado,
        monto_cents: existente.monto_cents, moneda: existente.moneda,
        proveedor: existente.proveedor, url: existente.url_pago, externo_id: existente.externo_id,
        idempotente: true,
      };
    }
  } else {
    const siguiente = Number(fila(db, 'SELECT COALESCE(MAX(id),0)+1 AS id FROM pagos_gateway').id);
    referencia = 'PAG-' + String(siguiente).padStart(4, '0');
  }

  const id = Number(fila(db, 'SELECT COALESCE(MAX(id),0)+1 AS id FROM pagos_gateway').id);
  const urlRetorno = String(datos.url_retorno || '').slice(0, 300);
  db.prepare(`INSERT INTO pagos_gateway
    (id,empresa_id,referencia,proveedor,concepto,plan,modulos,monto_cents,moneda,estado,
     externo_id,url_pago,comprador,email,url_retorno,creado_por,creado_en)
    VALUES (?,?,?,?,?,?,?,?,?, 'pendiente', '', '', ?,?,?,?,?)`)
    .run(id, empresaId, referencia, proveedor, concepto, plan || null, JSON.stringify(modulos),
      monto, 'USD', String(datos.comprador || '').slice(0, 120), String(datos.email || '').slice(0, 120),
      urlRetorno, usuarioId || null, ahora());
  evento(db, id, 'creada', 'Orden ' + referencia + ' por ' + (monto / 100).toFixed(2) + ' USD');
  auditar(db, empresaId, usuarioId, 'pago.creado', 'pago', id, referencia + ' · ' + concepto);

  let sesion = { externo_id: '', url: '' };
  try {
    if (proveedor === 'stripe') sesion = await sesionStripe({ referencia, concepto, monto_cents: monto, url_retorno: urlRetorno }, cfg);
    else if (proveedor === 'mercadopago') sesion = await sesionMercadoPago({ referencia, concepto, monto_cents: monto, url_retorno: urlRetorno }, cfg);
  } catch (err) {
    db.prepare("UPDATE pagos_gateway SET estado = 'rechazado', notas = ? WHERE id = ?")
      .run(String(err.message).slice(0, 240), id);
    evento(db, id, 'proveedor.error', err.message);
    auditar(db, empresaId, usuarioId, 'pago.error', 'pago', id, err.message);
    throw err;
  }

  if (sesion.url) {
    db.prepare('UPDATE pagos_gateway SET externo_id = ?, url_pago = ? WHERE id = ?')
      .run(sesion.externo_id, sesion.url, id);
    evento(db, id, 'pasarela', 'Sesión creada en ' + proveedor);
    auditar(db, empresaId, usuarioId, 'pago.sesion', 'pago', id, referencia + ' · ' + proveedor);
  }

  return {
    id, referencia, estado: 'pendiente', monto_cents: monto, moneda: 'USD',
    proveedor, url: sesion.url, externo_id: sesion.externo_id, idempotente: false,
  };
}

export function estadoPago(db, empresaId, { id, referencia }) {
  const filaPago = id
    ? fila(db, 'SELECT * FROM pagos_gateway WHERE id = ? AND empresa_id = ?', Number(id), empresaId)
    : fila(db, 'SELECT * FROM pagos_gateway WHERE referencia = ? AND empresa_id = ?', String(referencia || ''), empresaId);
  if (!filaPago) return null;
  return {
    id: filaPago.id, referencia: filaPago.referencia, estado: filaPago.estado,
    monto_cents: filaPago.monto_cents, moneda: filaPago.moneda, proveedor: filaPago.proveedor,
    concepto: filaPago.concepto, pagado_en: filaPago.pagado_en, externo_id: filaPago.externo_id,
    url: filaPago.url_pago, recibo: filaPago.recibo,
  };
}

/**
 * Confirma un pago con verificación de monto y moneda. Idempotente por evento.
 * Devuelve { estado, pago } sin lanzar cuando el pago existe pero no coincide.
 */
export function confirmarPago(db, {
  referencia, externoId, proveedor, montoCents, moneda, eventoId, detalle,
}) {
  const pago = referencia
    ? fila(db, 'SELECT * FROM pagos_gateway WHERE referencia = ?', String(referencia))
    : fila(db, 'SELECT * FROM pagos_gateway WHERE externo_id = ? AND proveedor = ?', String(externoId || ''), String(proveedor || ''));
  if (!pago) throw new Error('Pago no encontrado');
  if (proveedor && pago.proveedor !== proveedor) {
    throw new Error('La pasarela del evento no coincide con la orden');
  }

  if (eventoId) {
    const repetido = fila(db, 'SELECT id FROM pagos_eventos WHERE pago_id = ? AND evento_id = ?', pago.id, eventoId);
    if (repetido) return { estado: pago.estado, pago };
  }

  if (pago.estado === 'pagado') {
    evento(db, pago.id, 'repetido', 'Evento repetido ignorado', eventoId);
    return { estado: 'pagado', pago, idempotente: true };
  }
  if (pago.estado === 'rechazado' || pago.estado === 'cancelado') {
    evento(db, pago.id, 'ignorado', 'La orden está ' + pago.estado, eventoId);
    return { estado: pago.estado, pago };
  }

  const monto = montoCents == null ? pago.monto_cents : Math.round(Number(montoCents));
  const monedaFinal = String(moneda || pago.moneda).toUpperCase();
  if (monto !== pago.monto_cents || monedaFinal !== pago.moneda) {
    db.prepare("UPDATE pagos_gateway SET estado = 'revision', notas = ? WHERE id = ?")
      .run('Monto o moneda no coinciden con la orden', pago.id);
    evento(db, pago.id, 'revision', 'Esperado ' + pago.monto_cents + ' ' + pago.moneda +
      ', recibido ' + monto + ' ' + monedaFinal, eventoId);
    auditar(db, pago.empresa_id, null, 'pago.revision', 'pago', pago.id, pago.referencia);
    return { estado: 'revision', pago: fila(db, 'SELECT * FROM pagos_gateway WHERE id = ?', pago.id) };
  }

  const recibo = 'REC-' + pago.referencia;
  db.prepare("UPDATE pagos_gateway SET estado = 'pagado', pagado_en = ?, recibo = ?, notas = ? WHERE id = ?")
    .run(hoy(), recibo, String(detalle || '').slice(0, 240), pago.id);
  evento(db, pago.id, 'pagado', 'Pago confirmado' + (proveedor ? ' por ' + proveedor : ''), eventoId);
  auditar(db, pago.empresa_id, null, 'pago.aprobado', 'pago', pago.id, pago.referencia + ' · ' + (monto / 100).toFixed(2));
  return { estado: 'pagado', pago: fila(db, 'SELECT * FROM pagos_gateway WHERE id = ?', pago.id), recibo };
}

export function verificarTransferencia(db, empresaId, usuarioId, id, aprobar, referencia = '') {
  const pago = fila(db, 'SELECT * FROM pagos_gateway WHERE id = ? AND empresa_id = ?', Number(id), empresaId);
  if (!pago) throw new Error('Pago no encontrado');
  if (pago.proveedor !== 'transferencia') throw new Error('La orden no es por transferencia');
  if (pago.estado === 'pagado') return { estado: 'pagado', pago, idempotente: true };
  if (pago.estado === 'rechazado' || pago.estado === 'cancelado') throw new Error('La orden ya fue cerrada');

  const ref = String(referencia || pago.referencia_banco || '').trim();
  if (aprobar) {
    if (ref.length < 3) throw new Error('Registre la referencia bancaria antes de aprobar');
    db.prepare('UPDATE pagos_gateway SET referencia_banco = ? WHERE id = ?').run(ref.slice(0, 60), pago.id);
    return confirmarPago(db, {
      referencia: pago.referencia, montoCents: pago.monto_cents, moneda: pago.moneda,
      eventoId: 'manual:' + pago.id + ':' + Date.now(), detalle: 'Aprobada por administrador · ' + ref,
    });
  }
  db.prepare("UPDATE pagos_gateway SET estado = 'rechazado', notas = ? WHERE id = ?")
    .run('Transferencia rechazada', pago.id);
  evento(db, pago.id, 'rechazado', 'Transferencia rechazada por el administrador');
  auditar(db, empresaId, usuarioId, 'pago.rechazado', 'pago', pago.id, pago.referencia);
  return { estado: 'rechazado', pago: fila(db, 'SELECT * FROM pagos_gateway WHERE id = ?', pago.id) };
}

export function pagarSandbox(db, empresaId, usuarioId, id, tarjeta, cfg = configPagos()) {
  if (cfg.modo === 'live') throw new Error('El modo de prueba está deshabilitado');
  const pago = fila(db, 'SELECT * FROM pagos_gateway WHERE id = ? AND empresa_id = ?', Number(id), empresaId);
  if (!pago) throw new Error('Pago no encontrado');
  if (pago.proveedor !== 'sandbox') throw new Error('La orden no usa el modo de prueba');
  if (pago.estado !== 'pendiente') throw new Error('La orden ya fue procesada');
  const numero = String(tarjeta || '').replace(/\D/g, '');
  if (numero.startsWith('4242')) {
    return confirmarPago(db, {
      referencia: pago.referencia, montoCents: pago.monto_cents, moneda: pago.moneda,
      eventoId: 'sandbox:' + pago.id, detalle: 'Tarjeta de prueba aprobada',
    });
  }
  if (numero.startsWith('4000')) {
    db.prepare("UPDATE pagos_gateway SET estado = 'rechazado', notas = ? WHERE id = ?")
      .run('Tarjeta de prueba rechazada', pago.id);
    evento(db, pago.id, 'rechazado', 'Tarjeta de prueba rechazada');
    auditar(db, empresaId, usuarioId, 'pago.rechazado', 'pago', pago.id, pago.referencia);
    return { estado: 'rechazado', pago: fila(db, 'SELECT * FROM pagos_gateway WHERE id = ?', pago.id) };
  }
  throw new Error('Tarjeta de prueba no reconocida');
}

// ------------------------------------------------------------ webhooks

export function verificarFirmaStripe(crudo, cabecera, secreto, tolerancia = 300) {
  if (!secreto || !cabecera) return false;
  const partes = {};
  String(cabecera).split(',').forEach((trozo) => {
    const i = trozo.indexOf('=');
    if (i > 0) partes[trozo.slice(0, i).trim()] = trozo.slice(i + 1).trim();
  });
  const t = Number(partes.t);
  if (!Number.isFinite(t) || !partes.v1) return false;
  if (Math.abs(Date.now() / 1000 - t) > tolerancia) return false;
  const esperado = createHmac('sha256', secreto).update(t + '.' + crudo).digest('hex');
  return seguro(esperado, partes.v1);
}

export function verificarFirmaMercadoPago({ cabecera, requestId, secreto, dataId }) {
  if (!secreto || !cabecera) return false;
  const partes = {};
  String(cabecera).split(',').forEach((trozo) => {
    const i = trozo.indexOf('=');
    if (i > 0) partes[trozo.slice(0, i).trim()] = trozo.slice(i + 1).trim();
  });
  const ts = partes.ts;
  if (!ts || !partes.v1) return false;
  const manifiesto = 'id:' + String(dataId || '').toLowerCase() + ';request-id:' + String(requestId || '') + ';ts:' + ts + ';';
  const esperado = createHmac('sha256', secreto).update(manifiesto).digest('hex');
  return seguro(esperado, partes.v1);
}

export async function consultarPagoMercadoPago(cfg, id) {
  const res = await fetch(cfg.mercadopago.base + '/v1/payments/' + encodeURIComponent(id), {
    headers: { Authorization: 'Bearer ' + cfg.mercadopago.token },
  });
  if (!res.ok) throw new Error('MercadoPago no devolvió el pago ' + id);
  return res.json();
}

export function datosWebhookStripe(crudo) {
  const evento = JSON.parse(crudo);
  const objeto = evento.data && evento.data.object ? evento.data.object : {};
  const referencia = objeto.client_reference_id
    || (objeto.metadata && objeto.metadata.referencia) || '';
  return {
    tipo: evento.type,
    eventoId: evento.id || '',
    referencia,
    externoId: objeto.id || '',
    montoCents: objeto.amount_total != null ? objeto.amount_total : objeto.amount_received,
    moneda: String(objeto.currency || '').toUpperCase(),
  };
}

export function rechazarPagoRemoto(db, { referencia, eventoId, motivo }) {
  const pago = fila(db, 'SELECT * FROM pagos_gateway WHERE referencia = ?', String(referencia || ''));
  if (!pago) throw new Error('Pago no encontrado');
  if (pago.estado === 'pagado') return { estado: 'pagado', pago };
  if (pago.estado === 'rechazado') return { estado: 'rechazado', pago, idempotente: true };
  db.prepare("UPDATE pagos_gateway SET estado = 'rechazado', notas = ? WHERE id = ?")
    .run(String(motivo || 'Rechazado por la pasarela').slice(0, 240), pago.id);
  evento(db, pago.id, 'rechazado', motivo || 'Rechazado por la pasarela', eventoId);
  auditar(db, pago.empresa_id, null, 'pago.rechazado', 'pago', pago.id, pago.referencia);
  return { estado: 'rechazado', pago: fila(db, 'SELECT * FROM pagos_gateway WHERE id = ?', pago.id) };
}

export function listarPagos(db, empresaId, limite = 50) {
  return filas(db, 'SELECT * FROM pagos_gateway WHERE empresa_id = ? ORDER BY id DESC LIMIT ?', empresaId, limite);
}
