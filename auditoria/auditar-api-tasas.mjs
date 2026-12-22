// Auditoría del API local de tasas (BCV/USD/EUR y USDT) y de su caché.
// No consulta internet: todo el tráfico se simula. Ejecutar:
//   node auditoria/auditar-api-tasas.mjs
import {
  crearServicioTasas,
  crearServidor,
  FUENTES_TASAS,
  SERVICIO,
  VERSION,
} from '../api-tasas/servidor.mjs';

const pruebas = [];
let fallos = 0;

async function prueba(nombre, fn) {
  try {
    await fn();
    pruebas.push({ nombre, ok: true });
  } catch (error) {
    pruebas.push({ nombre, ok: false, error: error.message });
    fallos += 1;
  }
}

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

function cerca(actual, esperado, tolerancia, mensaje) {
  if (Math.abs(Number(actual) - Number(esperado)) > tolerancia) {
    throw new Error(mensaje + ' — esperado ~' + esperado + ', obtenido ' + actual);
  }
}

function respuestaJson(datos, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return datos;
    },
  };
}

function crearFetch(mapa) {
  const llamadas = [];
  const fetchImpl = async (url) => {
    llamadas.push(url);
    const valor = mapa[url];
    if (valor === undefined) throw new Error('URL no simulada: ' + url);
    if (valor instanceof Error) throw valor;
    if (typeof valor === 'function') return valor();
    if (valor && typeof valor.json === 'function') return valor;
    if (valor && valor.__status) return respuestaJson(valor.__datos, valor.__status);
    return respuestaJson(valor);
  };
  return { fetchImpl, llamadas };
}

const URL_USD = FUENTES_TASAS.usd[0].url;
const URL_EUR = FUENTES_TASAS.eur[0].url;
const URL_USDT = FUENTES_TASAS.usdt[0].url;
const URL_USDT_ALT = FUENTES_TASAS.usdt[1].url;
const URL_OFICIAL_ALT = FUENTES_TASAS.usd[1].url;
const AHORA = Date.parse('2026-12-17T12:00:00.000Z');

const basePrimaria = {
  [URL_USD]: { promedio: 100, fechaActualizacion: '2026-12-17T00:00:00-04:00' },
  [URL_EUR]: { promedio: 110, fechaActualizacion: '2026-12-17T00:00:00-04:00' },
  [URL_USDT]: { ask: 121, bid: 119, time: 1797500000 },
};

await prueba('BCV USD/EUR y USDT P2P: lee las fuentes primarias y calcula el punto medio', async () => {
  const { fetchImpl, llamadas } = crearFetch(basePrimaria);
  const servicio = crearServicioTasas({ fetchImpl, reloj: () => AHORA, ttlMs: 600000 });
  const r = await servicio.consultar({ forzar: true });
  afirmar(r.ok, 'la consulta debe tener éxito');
  afirmar(r.parcial === false, 'no debe ser parcial');
  cerca(r.tasas.usd.valor, 100, 0.0001, 'BCV USD');
  cerca(r.tasas.eur.valor, 110, 0.0001, 'BCV EUR');
  cerca(r.tasas.usdt.valor, 120, 0.0001, 'USDT (punto medio)');
  afirmar(r.tasas.usdt.fuente.includes('Binance'), 'la fuente USDT debe ser Binance P2P');
  afirmar(r.tasas.usd.fuente.includes('BCV'), 'la fuente USD debe ser BCV');
  afirmar(llamadas.length === 3, 'debe consultar exactamente las tres fuentes primarias');
});

await prueba('respaldos: ExchangeRate-API para BCV y Bybit P2P para USDT', async () => {
  const { fetchImpl, llamadas } = crearFetch({
    [URL_USD]: new Error('caído'),
    [URL_EUR]: new Error('caído'),
    [URL_USDT]: new Error('caído'),
    [URL_USDT_ALT]: { ask: 1300, bid: 1290, time: 1797500000 },
    [URL_OFICIAL_ALT]: { rates: { VES: 1000, EUR: 0.8 }, time_last_update_unix: 1797500000 },
  });
  const servicio = crearServicioTasas({ fetchImpl, reloj: () => AHORA, ttlMs: 600000 });
  const r = await servicio.consultar({ forzar: true });
  afirmar(r.ok, 'debe obtener tasas con los respaldos');
  cerca(r.tasas.usd.valor, 1000, 0.0001, 'USD por ExchangeRate-API');
  cerca(r.tasas.eur.valor, 1250, 0.0001, 'EUR derivado de ExchangeRate-API');
  cerca(r.tasas.usdt.valor, 1295, 0.0001, 'USDT por Bybit P2P');
  afirmar(r.tasas.usd.fuente.includes('ExchangeRate-API'), 'fuente USD de respaldo');
  afirmar(r.tasas.eur.fuente.includes('ExchangeRate-API'), 'fuente EUR de respaldo');
  afirmar(r.tasas.usdt.fuente.includes('Bybit'), 'fuente USDT de respaldo');
  afirmar(llamadas.filter((u) => u === URL_OFICIAL_ALT).length === 1, 'ExchangeRate-API se consulta una sola vez');
});

await prueba('caché, consulta forzada y expiración por TTL', async () => {
  let ahora = AHORA;
  const { fetchImpl, llamadas } = crearFetch(basePrimaria);
  const servicio = crearServicioTasas({ fetchImpl, reloj: () => ahora, ttlMs: 600000 });
  await servicio.consultar({ forzar: true });
  afirmar(llamadas.length === 3, 'primera consulta con tres fuentes');
  const cacheada = await servicio.consultar();
  afirmar(cacheada.cacheado === true, 'la segunda consulta debe servirse de la caché');
  afirmar(llamadas.length === 3, 'la caché no debe volver a consultar las fuentes');
  afirmar(cacheada.tasas.usd.cacheado === true, 'la tasa de caché debe indicarlo');
  await servicio.consultar({ forzar: true });
  afirmar(llamadas.length === 6, 'forzar debe ignorar la caché');
  ahora += 600001;
  await servicio.consultar();
  afirmar(llamadas.length === 9, 'al vencer el TTL debe volver a consultar');
});

await prueba('respuesta parcial y fallo total sin caché', async () => {
  const parcial = crearFetch({
    [URL_USD]: { promedio: 100, fechaActualizacion: '2026-12-17T00:00:00-04:00' },
    [URL_EUR]: new Error('sin euro'),
    [URL_USDT]: new Error('sin usdt'),
    [URL_USDT_ALT]: new Error('sin bybit'),
    [URL_OFICIAL_ALT]: new Error('sin erapi'),
  });
  const servicioParcial = crearServicioTasas({ fetchImpl: parcial.fetchImpl, reloj: () => AHORA, ttlMs: 600000 });
  const r = await servicioParcial.consultar({ forzar: true });
  afirmar(r.ok === true, 'debe devolver lo que sí pudo obtener');
  afirmar(r.parcial === true, 'debe marcar la respuesta como parcial');
  afirmar(r.tasas.usd && !r.tasas.eur && !r.tasas.usdt, 'debe faltar EUR y USDT');
  afirmar(r.faltan.includes('eur') && r.faltan.includes('usdt'), 'debe listar los faltantes');
  afirmar(r.avisos.length >= 2, 'debe informar los errores');

  const todoMal = crearFetch({
    [URL_USD]: new Error('sin red'),
    [URL_EUR]: new Error('sin red'),
    [URL_USDT]: new Error('sin red'),
    [URL_USDT_ALT]: new Error('sin red'),
    [URL_OFICIAL_ALT]: new Error('sin red'),
  });
  const servicioMalo = crearServicioTasas({ fetchImpl: todoMal.fetchImpl, reloj: () => AHORA, ttlMs: 600000 });
  const malo = await servicioMalo.consultar({ forzar: true });
  afirmar(malo.ok === false, 'sin fuentes no debe reportar éxito');
  afirmar(malo.faltan.length === 3, 'deben faltar las tres tasas');
});

await prueba('valores inválidos de una fuente hacen pasar al respaldo', async () => {
  const { fetchImpl } = crearFetch({
    [URL_USD]: { promedio: -1 },
    [URL_EUR]: { promedio: 0 },
    [URL_USDT]: { ask: 0, bid: 0 },
    [URL_USDT_ALT]: { ask: 1300, bid: 1290, time: 1797500000 },
    [URL_OFICIAL_ALT]: { rates: { VES: 1000, EUR: 0.8 }, time_last_update_unix: 1797500000 },
  });
  const servicio = crearServicioTasas({ fetchImpl, reloj: () => AHORA, ttlMs: 600000 });
  const r = await servicio.consultar({ forzar: true });
  afirmar(r.ok, 'debe obtener tasas válidas por el respaldo');
  cerca(r.tasas.usd.valor, 1000, 0.0001, 'USD válido por respaldo');
  cerca(r.tasas.eur.valor, 1250, 0.0001, 'EUR válido por respaldo');
  cerca(r.tasas.usdt.valor, 1295, 0.0001, 'USDT válido por respaldo');
});

await prueba('HTTP: /api/tasas responde JSON, caché y CORS; preflight y rutas', async () => {
  const { fetchImpl } = crearFetch(basePrimaria);
  const servicio = crearServicioTasas({ fetchImpl, reloj: () => AHORA, ttlMs: 600000 });
  const servidor = crearServidor({ servicio });
  await new Promise((resolve, reject) => {
    servidor.once('error', reject);
    servidor.listen(0, '127.0.0.1', resolve);
  });
  try {
    const puerto = servidor.address().port;
    const base = `http://127.0.0.1:${puerto}`;
    const r1 = await fetch(base + '/api/tasas');
    afirmar(r1.status === 200, 'la primera consulta debe devolver 200');
    afirmar(r1.headers.get('access-control-allow-origin') === '*', 'CORS debe ser abierto para la app local');
    afirmar(r1.headers.get('access-control-allow-private-network') === 'true', 'debe permitir la red local privada');
    const d1 = await r1.json();
    afirmar(d1.servicio === SERVICIO && d1.version === VERSION, 'identidad del servicio');
    afirmar(d1.ok === true && d1.tasas.usd && d1.tasas.usdt, 'tasas presentes');
    afirmar(d1.tasas.usd.valor === 100, 'valor USD');
    const r2 = await fetch(base + '/api/tasas');
    const d2 = await r2.json();
    afirmar(d2.cacheado === true, 'la segunda petición debe usar caché');
    const preflight = await fetch(base + '/api/tasas', { method: 'OPTIONS' });
    afirmar(preflight.status === 204, 'OPTIONS debe responder 204');
    afirmar(/GET/.test(preflight.headers.get('access-control-allow-methods') || ''), 'debe anunciar GET');
    const malMetodo = await fetch(base + '/api/tasas', { method: 'POST' });
    afirmar(malMetodo.status === 405, 'POST debe rechazarse');
    const salud = await fetch(base + '/api/salud');
    const ds = await salud.json();
    afirmar(salud.status === 200 && ds.servicio === SERVICIO, 'salud del API');
    const malaRuta = await fetch(base + '/api/no-existe');
    afirmar(malaRuta.status === 404, 'ruta desconocida debe responder 404');
  } finally {
    if (typeof servidor.closeAllConnections === 'function') servidor.closeAllConnections();
    await new Promise((resolve) => servidor.close(resolve));
  }
});

const ancho = 56;
console.log('\nAUDITORÍA DE costear/api-tasas\n' + '─'.repeat(ancho));
for (const p of pruebas) {
  console.log((p.ok ? '  ✔ ' : '  ✖ ') + p.nombre + (p.ok ? '' : '\n      → ' + p.error));
}
console.log('─'.repeat(ancho));
console.log(`  ${pruebas.length - fallos}/${pruebas.length} pruebas en verde`);
console.log('─'.repeat(ancho) + '\n');
process.exit(fallos === 0 ? 0 : 1);
