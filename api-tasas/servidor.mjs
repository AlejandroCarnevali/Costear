// Costear Tasas · API local de BCV (USD/EUR) y USDT para Costear Agrícola.
//
// No usa dependencias externas. Consulta fuentes públicas, aplica respaldo entre
// proveedores, cachea unos minutos y expone JSON con CORS para la aplicación.
// Ejecutar: node costear/api-tasas/servidor.mjs
import http from 'node:http';
import { pathToFileURL } from 'node:url';

export const VERSION = '1.0.0';
export const SERVICIO = 'Costear Tasas';
export const PUERTO_POR_DEFECTO = 4178;
export const TTL_POR_DEFECTO = 5 * 60 * 1000;
export const TIEMPO_LIMITE_POR_DEFECTO = 6000;
const MAX_VALOR = 1000000000;

/** Convierte una respuesta de CriptoYa (compra/venta) en el punto medio. */
function leerP2P(datos) {
  const ask = numero(datos && (datos.ask != null ? datos.ask : datos.totalAsk));
  const bid = numero(datos && (datos.bid != null ? datos.bid : datos.totalBid));
  if (ask > 0 && bid > 0) return (ask + bid) / 2;
  return ask > 0 ? ask : (bid > 0 ? bid : 0);
}

function numero(valor) {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 && n <= MAX_VALOR ? n : 0;
}

function primeroNumero(...valores) {
  for (const valor of valores) {
    const n = numero(valor);
    if (n > 0) return n;
  }
  return 0;
}

function fechaUnix(segundos) {
  const n = Number(segundos);
  if (!Number.isFinite(n) || n <= 0) return '';
  const d = new Date(n * 1000);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

function fechaDolarApi(datos) {
  const texto = datos && datos.fechaActualizacion;
  if (typeof texto !== 'string' || !texto.trim()) return '';
  return Number.isNaN(new Date(texto).getTime()) ? '' : texto;
}

function redondear(valor) {
  return Math.round(valor * 1000000) / 1000000;
}

/**
 * Cadenas de proveedores por moneda. La primera fuente es la preferida; las
 * siguientes son respaldo si falla la anterior. Los usuarios pueden consultar
 * las fuentes en README.md.
 */
export const FUENTES_TASAS = {
  usd: [
    {
      id: 'bcv-usd-dolarapi',
      proveedor: 'BCV · DolarApi',
      url: 'https://ve.dolarapi.com/v1/dolares/oficial',
      leer: (d) => primeroNumero(d && d.promedio, d && d.venta, d && d.compra),
      fecha: fechaDolarApi,
    },
    {
      id: 'bcv-usd-erapi',
      proveedor: 'ExchangeRate-API (referencia)',
      url: 'https://open.er-api.com/v6/latest/USD',
      leer: (d) => primeroNumero(d && d.rates && d.rates.VES),
      fecha: (d) => fechaUnix(d && d.time_last_update_unix),
    },
  ],
  eur: [
    {
      id: 'bcv-eur-dolarapi',
      proveedor: 'BCV · DolarApi',
      url: 'https://ve.dolarapi.com/v1/euros/oficial',
      leer: (d) => primeroNumero(d && d.promedio, d && d.venta, d && d.compra),
      fecha: fechaDolarApi,
    },
    {
      id: 'bcv-eur-erapi',
      proveedor: 'ExchangeRate-API (referencia)',
      url: 'https://open.er-api.com/v6/latest/USD',
      leer: (d) => {
        const ves = primeroNumero(d && d.rates && d.rates.VES);
        const eur = primeroNumero(d && d.rates && d.rates.EUR);
        return ves && eur ? ves / eur : 0;
      },
      fecha: (d) => fechaUnix(d && d.time_last_update_unix),
    },
  ],
  usdt: [
    {
      id: 'usdt-binance-criptoya',
      proveedor: 'Binance P2P · CriptoYa',
      url: 'https://criptoya.com/api/binancep2p/usdt/ves/1',
      leer: leerP2P,
      fecha: (d) => fechaUnix(d && d.time),
    },
    {
      id: 'usdt-bybit-criptoya',
      proveedor: 'Bybit P2P · CriptoYa',
      url: 'https://criptoya.com/api/bybitp2p/usdt/ves/1',
      leer: leerP2P,
      fecha: (d) => fechaUnix(d && d.time),
    },
  ],
};

function fechaValida(texto, alternativa) {
  if (typeof texto !== 'string' || !texto.trim()) return alternativa;
  return Number.isNaN(new Date(texto).getTime()) ? alternativa : texto.trim();
}

/**
 * Crea un servicio de consulta con su propia caché. Se inyectan `fetchImpl` y
 * `reloj` para poder probarlo sin red.
 */
export function crearServicioTasas(opciones = {}) {
  const {
    fetchImpl = globalThis.fetch,
    reloj = () => Date.now(),
    cadenas = FUENTES_TASAS,
    ttlMs = TTL_POR_DEFECTO,
    timeoutMs = TIEMPO_LIMITE_POR_DEFECTO,
  } = opciones;
  if (typeof fetchImpl !== 'function') {
    throw new Error('Este entorno no tiene fetch para consultar las tasas.');
  }
  const cache = new Map();
  const claves = Object.keys(cadenas);

  async function pedirJson(url) {
    const control = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const temporizador = setTimeout(() => {
      if (control) control.abort();
    }, timeoutMs);
    try {
      const respuesta = await fetchImpl(url, {
        headers: { Accept: 'application/json' },
        signal: control ? control.signal : undefined,
      });
      if (!respuesta || !respuesta.ok) {
        throw new Error('HTTP ' + (respuesta ? respuesta.status : 'sin respuesta'));
      }
      return await respuesta.json();
    } finally {
      clearTimeout(temporizador);
    }
  }

  function presentar(entrada, cacheado) {
    return {
      valor: entrada.valor,
      fuente: entrada.fuente,
      fecha: entrada.fecha,
      obtenido: entrada.obtenido,
      cacheado: !!cacheado,
    };
  }

  function respuesta(tasas, ahora, { cacheado = false, avisos = [], faltan = [], forzado = false } = {}) {
    const parcial = faltan.length > 0;
    return {
      ok: claves.some((clave) => tasas[clave]),
      servicio: SERVICIO,
      version: VERSION,
      moneda: 'VES',
      unidad: 'bolívares por unidad',
      actualizado: new Date(ahora).toISOString(),
      cacheado,
      parcial,
      forzado,
      tasas,
      faltan,
      avisos,
      resumen: Object.entries(tasas)
        .map(([clave, valor]) => clave.toUpperCase() + ': ' + valor.fuente)
        .join(' · '),
    };
  }

  async function consultar({ forzar = false } = {}) {
    const ahora = Number(reloj());
    const cacheCompleta = !forzar && claves.every((clave) => {
      const entrada = cache.get(clave);
      return entrada && (ahora - entrada.obtenidoMs) <= ttlMs;
    });
    if (cacheCompleta) {
      const tasas = {};
      claves.forEach((clave) => { tasas[clave] = presentar(cache.get(clave), true); });
      return respuesta(tasas, ahora, { cacheado: true, forzado: false });
    }

    const avisos = [];
    const respuestas = new Map();

    function bajar(url) {
      if (!respuestas.has(url)) {
        respuestas.set(url, pedirJson(url));
      }
      return respuestas.get(url);
    }

    async function obtenerClave(clave) {
      const cadena = Array.isArray(cadenas[clave]) ? cadenas[clave] : [];
      let ultimoError = 'sin fuentes configuradas';
      for (const fuente of cadena) {
        try {
          const datos = await bajar(fuente.url);
          const valor = redondear(fuente.leer(datos));
          if (!(valor > 0 && valor <= MAX_VALOR)) throw new Error('respuesta sin tasa válida');
          const entrada = {
            valor,
            fuente: fuente.proveedor,
            fecha: fechaValida(fuente.fecha ? fuente.fecha(datos) : '', new Date(ahora).toISOString()),
            obtenido: new Date(ahora).toISOString(),
            obtenidoMs: ahora,
          };
          cache.set(clave, entrada);
          return presentar(entrada, false);
        } catch (error) {
          ultimoError = error && error.message ? error.message : 'error de red';
        }
      }
      const anterior = cache.get(clave);
      if (anterior && (ahora - anterior.obtenidoMs) <= ttlMs) {
        avisos.push(clave.toUpperCase() + ': no se actualizó (' + ultimoError + '); se mantiene la tasa reciente.');
        return presentar(anterior, true);
      }
      avisos.push(clave.toUpperCase() + ': no se pudo actualizar (' + ultimoError + ').');
      return null;
    }

    const resultados = await Promise.all(claves.map(async (clave) => [clave, await obtenerClave(clave)]));
    const tasas = {};
    for (const [clave, valor] of resultados) {
      if (valor) tasas[clave] = valor;
    }
    const faltan = claves.filter((clave) => !tasas[clave]);
    return respuesta(tasas, ahora, { cacheado: false, avisos, faltan, forzado: forzar });
  }

  function salud() {
    const ahora = Number(reloj());
    return {
      ok: true,
      servicio: SERVICIO,
      version: VERSION,
      ttlMs,
      timeoutMs,
      cache: claves.map((clave) => {
        const entrada = cache.get(clave);
        return {
          clave,
          enCache: !!entrada,
          edadMs: entrada ? Math.max(0, ahora - entrada.obtenidoMs) : null,
          fuente: entrada ? entrada.fuente : null,
        };
      }),
    };
  }

  return { consultar, salud };
}

function cabecerasCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function responderJson(res, estado, datos, metodo = 'GET') {
  const cuerpo = JSON.stringify(datos, null, 2);
  res.writeHead(estado, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(cuerpo),
  });
  res.end(metodo === 'HEAD' ? '' : cuerpo);
}

/** Crea el servidor HTTP; recibe el servicio para las pruebas. */
export function crearServidor({ servicio = crearServicioTasas() } = {}) {
  return http.createServer(async (req, res) => {
    try {
      cabecerasCors(res);
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD, OPTIONS');
        responderJson(res, 405, { ok: false, error: 'Método no permitido. Use GET.' }, req.method);
        return;
      }
      if (url.pathname === '/' || url.pathname === '/api' || url.pathname === '/api/') {
        responderJson(res, 200, {
          ok: true,
          servicio: SERVICIO,
          version: VERSION,
          endpoints: {
            tasas: '/api/tasas',
            salud: '/api/salud',
          },
          notas: 'Use ?forzar=1 para omitir la caché. Los valores están en bolívares por unidad.',
        }, req.method);
        return;
      }
      if (url.pathname === '/api/salud' || url.pathname === '/api/salud/') {
        responderJson(res, 200, servicio.salud(), req.method);
        return;
      }
      if (url.pathname === '/api/tasas' || url.pathname === '/api/tasas/') {
        const valor = String(url.searchParams.get('forzar') || '').toLowerCase();
        const forzar = ['1', 'true', 'si', 'sí', 'yes'].includes(valor);
        const resultado = await servicio.consultar({ forzar });
        responderJson(res, resultado.ok ? 200 : 503, resultado, req.method);
        return;
      }
      responderJson(res, 404, {
        ok: false,
        error: 'Ruta no encontrada.',
        endpoints: { tasas: '/api/tasas', salud: '/api/salud' },
      }, req.method);
    } catch (error) {
      if (!res.headersSent) {
        responderJson(res, 500, {
          ok: false,
          error: 'No se pudieron consultar las tasas.',
          detalle: error && error.message ? error.message : 'error desconocido',
        }, req.method);
      } else {
        res.end();
      }
    }
  });
}

function enteroPositivo(texto, defecto) {
  const n = Number(texto);
  return Number.isInteger(n) && n > 0 ? n : defecto;
}

/**
 * Inicia el API. Se ejecuta automáticamente al lanzar este archivo con Node.
 */
export function iniciar() {
  const puerto = enteroPositivo(process.env.COSTEAR_TASAS_PORT, PUERTO_POR_DEFECTO);
  const ttlMs = enteroPositivo(process.env.COSTEAR_TASAS_TTL_MS, TTL_POR_DEFECTO);
  const timeoutMs = enteroPositivo(process.env.COSTEAR_TASAS_TIMEOUT_MS, TIEMPO_LIMITE_POR_DEFECTO);
  const servicio = crearServicioTasas({ ttlMs, timeoutMs });
  const servidor = crearServidor({ servicio });
  servidor.on('error', (error) => {
    if (error && error.code === 'EADDRINUSE') {
      console.error(`El puerto ${puerto} ya está en uso. Probablemente Costear Tasas ya está abierto.`);
    } else {
      console.error('Error del API de tasas:', error && error.message ? error.message : error);
    }
    process.exitCode = 1;
  });
  servidor.listen(puerto, '127.0.0.1', () => {
    console.log(`Costear Tasas API en http://127.0.0.1:${puerto}/api/tasas`);
    console.log('Fuentes: BCV vía DolarApi (USD/EUR) y USDT vía Binance P2P/Bybit P2P (CriptoYa).');
    console.log('Deje esta ventana abierta mientras usa la actualización automática. Ctrl+C para detener.');
  });
  const cerrar = () => {
    servidor.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', cerrar);
  process.on('SIGTERM', cerrar);
}

const esPrincipal = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (esPrincipal) iniciar();
