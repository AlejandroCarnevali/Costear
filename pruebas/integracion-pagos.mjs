// Prueba de integración real: la aplicación de un solo archivo contra el
// servidor de pagos, con un proveedor Stripe falso que habla el mismo contrato.
// No cobra dinero: valida el flujo completo (orden → sesión → webhook → licencia).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';

import { openDb } from '../src/db.js';
import { sembrar } from '../src/seed.js';
import { createApp } from '../src/server.js';
import { crearClaveApi } from '../src/pagos.js';

const html = readFileSync('costear.html', 'utf8');
const bloque = /<script>([\s\S]*?)<\/script>/.exec(html);

// Proveedor falso: responde como Stripe y guarda lo que recibe.
const solicitudes = [];
const proveedor = createServer((req, res) => {
  const trozos = [];
  req.on('data', (c) => trozos.push(c));
  req.on('end', () => {
    solicitudes.push({ url: req.url, body: Buffer.concat(trozos).toString('utf8') });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'cs_integracion', url: 'https://checkout.stripe.test/cs_integracion' }));
  });
});
await new Promise((r) => proveedor.listen(0, '127.0.0.1', r));
const proveedorBase = 'http://127.0.0.1:' + proveedor.address().port;

const db = openDb(':memory:');
sembrar(db, { reset: true });
const cfg = {
  modo: 'test', baseUrl: 'http://127.0.0.1:4173', moneda: 'USD', origenes: [],
  stripe: { secreto: 'sk_test_integracion', webhook: 'whsec_integracion', base: proveedorBase },
  mercadopago: { token: 'mp_test', webhook: 'mp_secret', base: proveedorBase },
};
const app = createApp({ db, pagosCfg: cfg });
await new Promise((r) => app.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.address().port;

const clave = crearClaveApi(db, 1, null, 'integración').clave;

// Carga el producto en un contexto aislado, con fetch real hacia el servidor.
const memoria = new Map();
const sandbox = {
  console, TextEncoder, TextDecoder, setTimeout, clearTimeout, URLSearchParams,
  fetch,
  document: { getElementById: () => null, addEventListener: () => {}, querySelectorAll: () => [] },
  window: { addEventListener: () => {}, scrollTo: () => {}, scrollY: 0, confirm: () => true },
  localStorage: {
    getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
    setItem: (k, v) => memoria.set(k, String(v)),
    removeItem: (k) => memoria.delete(k),
  },
  location: { hash: '#/' },
};
vm.createContext(sandbox);
vm.runInContext(bloque[1], sandbox, { filename: 'costear.html' });
const T = sandbox.Costear;

const ok = (cond, msg) => {
  if (!cond) { console.error('✖ ' + msg); process.exitCode = 1; }
  else console.log('✔ ' + msg);
};

T.setRol('admin');
const config = T.Acciones.guardarConfigPagos({
  proveedor: 'stripe', endpoint: base, clave_api: clave,
  url_retorno: base + '/pago/ok', nota: '',
});
ok(config.ok, 'la app guarda la pasarela');

const alta = T.Acciones.crearOrdenPago({ tipo: 'plan', plan: 'profesional' });
ok(alta.ok, 'la app crea la orden ' + alta.referencia);
ok(T.Pagos.orden(alta.id).monto_cents === 3900, 'monto 39,00 USD');

const sesion = await T.Acciones.iniciarPagoRemoto(alta.id);
ok(sesion.ok, 'el servidor crea la sesión Stripe: ' + (sesion.error || ''));
ok(T.Pagos.orden(alta.id).url_pago.includes('cs_integracion'), 'la URL queda en la orden');
ok(solicitudes.length > 0, 'el proveedor falso recibió la sesión');

// Webhook firmado, como lo enviaría Stripe.
const evento = {
  id: 'evt_integracion', type: 'checkout.session.completed',
  data: { object: {
    id: 'cs_integracion', client_reference_id: alta.referencia,
    amount_total: 3900, currency: 'usd',
  } },
};
const crudo = JSON.stringify(evento);
const t = Math.floor(Date.now() / 1000);
const firma = `t=${t},v1=${createHmac('sha256', cfg.stripe.webhook).update(t + '.' + crudo).digest('hex')}`;
const webhook = await fetch(base + '/api/pagos/webhook/stripe', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'stripe-signature': firma }, body: crudo,
});
const webhookJson = await webhook.json();
ok(webhook.status === 200 && webhookJson.estado === 'pagado', 'el webhook confirma el pago');

const verificacion = await T.Acciones.verificarPagoRemoto(alta.id);
ok(verificacion.ok, 'la app verifica contra el servidor: ' + (verificacion.error || ''));
ok(T.Pagos.orden(alta.id).estado === 'pagado', 'la orden queda pagada en la app');
ok(T.estado.suscripcion && T.estado.suscripcion.plan === 'profesional', 'la licencia se activa');
ok(T.Pagos.orden(alta.id).recibo === 'REC-' + alta.referencia, 'se emite el recibo');

const estado = await fetch(base + '/api/pagos/estado?referencia=' + alta.referencia, {
  headers: { 'X-Costear-Api-Key': clave },
});
const estadoJson = await estado.json();
ok(estado.status === 200 && estadoJson.estado === 'pagado', 'el estado coincide por API');

const repetido = await T.Acciones.confirmarOrdenPago(alta.id, { fuente: 'reintento' });
ok(repetido.ok && repetido.ya, 'confirmar dos veces no duplica la licencia');

await new Promise((r) => app.close(r));
await new Promise((r) => proveedor.close(r));
db.close();
console.log(process.exitCode ? '\nINTEGRACIÓN CON FALLOS\n' : '\nINTEGRACIÓN DE PAGOS EN VERDE\n');
