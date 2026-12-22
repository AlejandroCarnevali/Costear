// Auditoría de Costear Agrícola: archivo autónomo, datos, fórmulas y figuras.
// Ejecutar: node auditoria/auditar-costear-agricola.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const aqui = dirname(fileURLToPath(import.meta.url));
const RUTA = join(aqui, '..', 'costear-agricola.html');
const html = readFileSync(RUTA, 'utf8');
const pruebas = [];
let fallos = 0;

function prueba(nombre, fn) {
  try {
    fn();
    pruebas.push({ nombre, ok: true });
  } catch (err) {
    pruebas.push({ nombre, ok: false, error: err.message });
    fallos += 1;
  }
}

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

function igual(actual, esperado, mensaje) {
  if (actual !== esperado) throw new Error(mensaje + ' — esperado ' + esperado + ', obtenido ' + actual);
}

function cerca(actual, esperado, tolerancia, mensaje) {
  if (Math.abs(Number(actual) - Number(esperado)) > tolerancia) {
    throw new Error(mensaje + ' — esperado ~' + esperado + ', obtenido ' + actual);
  }
}

const bloque = /<script>([\s\S]*?)<\/script>/.exec(html);
if (!bloque) {
  console.error('No se encontró el bloque <script> en costear-agricola.html');
  process.exit(1);
}

const memoria = new Map();
const sandbox = {
  console,
  Intl,
  structuredClone,
  setTimeout,
  clearTimeout,
  URL,
  TextEncoder,
  Blob: class {},
  document: {
    addEventListener: function () {},
    getElementById: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function () { return { click: function () {}, style: {}, appendChild: function () {} }; },
    body: { appendChild: function () {}, removeChild: function () {}, addEventListener: function () {} },
    execCommand: function () {},
  },
  window: { addEventListener: function () {} },
  localStorage: {
    getItem: function (k) { return memoria.has(k) ? memoria.get(k) : null; },
    setItem: function (k, v) { memoria.set(k, String(v)); },
    removeItem: function (k) { memoria.delete(k); },
  },
};

vm.createContext(sandbox);
try {
  vm.runInContext(bloque[1], sandbox, { filename: 'costear-agricola.html' });
} catch (e) {
  console.error('Error de sintaxis/ejecución: ' + e.message);
  process.exit(1);
}
const A = sandbox.CostearAgricola;
if (!A) {
  console.error('No se expuso globalThis.CostearAgricola');
  process.exit(1);
}

prueba('el archivo es autónomo y de una sola pieza', () => {
  afirmar(/^<!doctype html>/i.test(html.trim()), 'empieza con doctype');
  afirmar(html.includes('</html>'), 'cierra html');
  afirmar(!/<script[^>]+src=/i.test(html), 'sin scripts externos');
  afirmar(!/<link[^>]+href=["']https?:/i.test(html), 'sin hojas externas');
  afirmar(!/<img[^>]+src=["']https?:/i.test(html), 'sin imágenes externas');
  const urls = html.match(/https?:\/\/[^\s"'`)]+/g) || [];
  // Se admiten los namespaces XML de los libros XLSX y los únicos extremos de
  // red previstos: la API local de tasas y sus fuentes públicas de BCV y USDT.
  const permitidas = /w3\.org|schema\.org|schemas\.openxmlformats\.org|schemas\.microsoft\.com|purl\.org|^http:\/\/127\.0\.0\.1:4178\/api\/tasas$|^https:\/\/ve\.dolarapi\.com\/v1\/(dolares|euros)\/oficial$|^https:\/\/criptoya\.com\/api\/(binancep2p|bybitp2p)\/usdt\/ves\/1$|^https:\/\/open\.er-api\.com\/v6\/latest\/USD$/;
  const externas = urls.filter((u) => !permitidas.test(u));
  afirmar(externas.length === 0, 'URLs externas: ' + externas.slice(0, 3).join(', '));
});

prueba('la identidad es Costear Agrícola, no otra marca', () => {
  afirmar(html.includes('<title>Costear Agrícola'), 'título propio');
  afirmar(html.includes('<h1>Costear Agrícola</h1>'), 'marca en el encabezado');
  afirmar(!/AgroSoft/i.test(html), 'sin la marca anterior');
  afirmar(!/Lerdon/i.test(html), 'sin referencias de marca externas');
  igual(A.producto, 'Costear Agrícola', 'API del producto');
});

prueba('la semilla trae las tres líneas productivas, gestión y balance', () => {
  const e = A.estado;
  igual(e.siembraLotes.length, 3, 'lotes de siembra');
  igual(e.engordeLotes.length, 3, 'lotes de engorde');
  igual(e.ordenoHatos.length, 2, 'hatos de ordeño');
  igual(e.compras.length, 4, 'compras');
  igual(e.gastos.length, 4, 'gastos');
  igual(e.ventas.length, 3, 'ventas');
  igual(e.inventario.length, 5, 'insumos de inventario');
  igual(e.maquinaria.length, 3, 'equipos');
  igual(e.fxRate, 46.5, 'BCV USD');
  igual(e.fxEur, 50.5, 'BCV EUR');
  igual(e.fxUsdt, 48.83, 'USDT');
  afirmar(e.balance && e.balance.capPropio > 0, 'balance con capital propio');
});

prueba('tasas BCV y USDT convierten y muestran la diferencia', () => {
  const t = A.tasasInfo();
  igual(t.usd, 46.5, 'tasa USD');
  igual(t.eur, 50.5, 'tasa EUR');
  igual(t.usdt, 48.83, 'tasa USDT');
  cerca(t.difEur, 8.60215, 0.001, 'diferencia EUR');
  cerca(t.difUsdt, 5.01075, 0.001, 'diferencia USDT');

  const original = A.estado.currency;
  A.estado.currency = 'VES';
  igual(A.conv(100), 4650, 'conversión a bolívares');
  A.estado.currency = 'EUR';
  cerca(A.conv(100), 92.0792, 0.001, 'conversión a euros');
  A.estado.currency = 'USDT';
  cerca(A.conv(100), 95.2283, 0.001, 'conversión a USDT');
  A.estado.currency = 'USD';
  igual(A.conv(100), 100, 'conversión a dólares');
  A.estado.currency = original;
});

prueba('tasas automáticas: aplica BCV/USDT, conserva faltantes y valida entradas', () => {
  A.reiniciarDemo();
  const r = A.aplicarTasasApi({
    actualizado: '2026-12-17T12:00:00.000Z',
    parcial: false,
    resumen: 'USD: BCV · DolarApi · EUR: BCV · DolarApi · USDT: Binance P2P · CriptoYa',
    tasas: {
      usd: { valor: 939.9151, fuente: 'BCV · DolarApi' },
      eur: { valor: 1005.041817, fuente: 'BCV · DolarApi' },
      usdt: { valor: 1055.2995, fuente: 'Binance P2P · CriptoYa' }
    }
  }, { fuente: 'api' });
  afirmar(r.ok, 'debe aplicar la respuesta');
  igual(r.aplicadas.length, 3, 'las tres tasas');
  cerca(A.estado.fxRate, 939.9151, 0.000001, 'BCV USD aplicado');
  cerca(A.estado.fxEur, 1005.041817, 0.000001, 'BCV EUR aplicado');
  cerca(A.estado.fxUsdt, 1055.2995, 0.000001, 'USDT aplicado');
  igual(A.estado.config.tasas.fuente, 'api', 'origen API');
  igual(A.estado.config.tasas.ultima, '2026-12-17T12:00:00.000Z', 'marca de tiempo');
  afirmar(A.estado.config.tasas.detalle.includes('Binance'), 'guarda el detalle de fuentes');

  const anteriorUsdt = A.estado.fxUsdt;
  const parcial = A.aplicarTasasApi({ tasas: { usd: { valor: 1000 } } }, { fuente: 'directa' });
  afirmar(parcial.ok, 'acepta una actualización parcial');
  igual(parcial.aplicadas.length, 1, 'solo actualiza USD');
  igual(A.estado.fxRate, 1000, 'nuevo USD');
  igual(A.estado.fxUsdt, anteriorUsdt, 'conserva la tasa USDT existente');
  afirmar(A.estado.config.tasas.parcial === true, 'marca la actualización como parcial');

  const invalido = A.aplicarTasasApi({ tasas: { usd: { valor: -5 }, eur: { valor: 0 }, usdt: { valor: 'x' } } });
  afirmar(!invalido.ok, 'rechaza tasas inválidas');
  igual(A.estado.fxRate, 1000, 'no cambia el USD con datos inválidos');
  A.reiniciarDemo();
});

prueba('tasas automáticas: configuración segura, controles y respaldo en la URL', () => {
  const base = A.prepararEstadoNuevo();
  igual(base.config.tasas.auto, true, 'auto activo por defecto');
  igual(base.config.tasas.url, 'http://127.0.0.1:4178/api/tasas', 'URL de la API por defecto');
  igual(base.config.tasas.fuente, 'manual', 'origen inicial');

  const malo = A.normalizarEstado({ config: { tasas: { auto: false, url: 'javascript:alert(1)', ultima: 'no-es-fecha', fuente: 'otra', parcial: true } }, siembraLotes: [] });
  igual(malo.config.tasas.url, 'http://127.0.0.1:4178/api/tasas', 'rechaza URL insegura');
  igual(malo.config.tasas.auto, false, 'respeta la preferencia de auto');
  igual(malo.config.tasas.ultima, '', 'descarta fecha inválida');
  igual(malo.config.tasas.fuente, 'manual', 'normaliza origen desconocido');

  const bueno = A.normalizarEstado({ config: { tasas: { auto: true, url: 'https://mi-api.local/tasas', ultima: '2026-12-17T12:00:00.000Z', fuente: 'api', parcial: true, detalle: 'x' } } });
  igual(bueno.config.tasas.url, 'https://mi-api.local/tasas', 'acepta URL http(s) válida');
  igual(bueno.config.tasas.fuente, 'api', 'acepta origen conocido');
  igual(bueno.config.tasas.parcial, true, 'conserva el estado parcial');

  ['btn-tasas-actualizar', 'btn-tasas-refrescar', 'tasa-auto-in', 'tasa-api-in', 'tasas-estado', 'tasas-api-estado', 'tasas-fuente'].forEach((id) => {
    afirmar(html.includes('id="' + id + '"'), 'falta el control ' + id);
  });
  afirmar(html.includes('Tasas automáticas (BCV y USDT)'), 'ayuda de tasas automáticas');
  afirmar(html.includes('https://criptoya.com/api/binancep2p/usdt/ves/1'), 'fuente USDT directa');
  afirmar(html.includes('https://ve.dolarapi.com/v1/dolares/oficial'), 'fuente BCV directa');
  A.reiniciarDemo();
});

prueba('compras calcula pagos, pendientes y proveedores', () => {
  const c = A.calcCompras();
  igual(c.count, 4, 'compras');
  igual(c.total, 25660, 'total compras');
  igual(c.pagado, 2680, 'pagado');
  igual(c.pendiente, 22980, 'pendiente');
  igual(c.proveedores, 3, 'proveedores');
  cerca(c.porCategoria.Insumos, 1360, 0.01, 'compras de insumos');
});

prueba('gastos y ventas calculan margen y cartera', () => {
  const g = A.calcGastos();
  igual(g.total, 2430, 'total gastos');
  igual(g.pagado, 2050, 'gastos pagados');
  igual(g.pendiente, 380, 'gastos pendientes');
  igual(g.mayor[0], 'Alquiler', 'categoría mayor');

  const v = A.calcVentas();
  igual(v.total, 23320, 'total ventas');
  igual(v.costo, 15500, 'costo de ventas');
  igual(v.margen, 7820, 'margen bruto');
  cerca(v.margenPct, 33.5334, 0.001, 'margen porcentual');
  igual(v.cobrado, 14320, 'cobrado');
  igual(v.pendiente, 9000, 'por cobrar');
});

prueba('gerencia consolida caja, resultado y equilibrio', () => {
  const g = A.calcGestion();
  igual(g.flujo, 9590, 'flujo de caja');
  igual(g.resultado, 5390, 'resultado de gestión');
  igual(g.porCobrar, 9000, 'cuentas por cobrar');
  igual(g.porPagar, 23360, 'cuentas por pagar');
  cerca(g.equilibrio, 7246.2, 1, 'punto de equilibrio');
});

prueba('las diez secciones y las figuras del agro están presentes', () => {
  ['tab-siembra', 'tab-engorde', 'tab-ordeno', 'tab-resultados', 'tab-liquidez',
    'tab-gerencia', 'tab-compras', 'tab-gastos', 'tab-ventas', 'tab-saas'].forEach((id) => {
    afirmar(html.includes('id="' + id + '"'), 'falta ' + id);
  });
  afirmar(html.includes('class="agro-hero"'), 'hero agrícola');
  afirmar((html.match(/class="agro-mod"/g) || []).length >= 10, 'diez figuras de módulo');
  afirmar(html.includes('agro-art'), 'ilustración del paisaje');
  afirmar(html.includes('agro-chip'), 'chips de líneas productivas');
});

prueba('los controles y exportaciones existen', () => {
  ['currency-select', 'fx-rate', 'margin-target', 'btn-export-csv', 'btn-export-json', 'btn-reset-demo']
    .forEach((id) => afirmar(html.includes('id="' + id + '"'), 'falta ' + id));
  ['form-compra', 'form-gasto', 'form-venta', 'tbody-compras', 'tbody-gastos', 'tbody-ventas',
    'chart-compras', 'chart-gastos', 'chart-ventas', 'chart-estructura-costos'].forEach((id) => {
    afirmar(html.includes('id="' + id + '"'), 'falta ' + id);
  });
  ['tasas-strip', 'panel-tasas', 'tasa-usd-in', 'tasa-eur-in', 'tasa-usdt-in', 'tasa-brecha-in']
    .forEach((clase) => afirmar(html.includes(clase), 'falta ' + clase));
  afirmar(html.includes('<option value="EUR">') && html.includes('<option value="USDT">'), 'monedas EUR y USDT');
  afirmar(html.includes('Costear_Agricola_Consolidado.csv'), 'exportación CSV renombrada');
  afirmar(html.includes('Costear_Agricola_Respaldo.json'), 'respaldo JSON renombrado');
  afirmar(html.includes("'Gestion,Total (USD)'"), 'el CSV incluye la gestión');
});

prueba('siembra calcula hectáreas, costo por kilo y precio sugerido', () => {
  const s = A.calcSiembra();
  igual(s.totalHa, 38, 'hectáreas');
  igual(s.costoTotal, 31800, 'costo total');
  igual(s.prodTotalKg, 440000, 'producción estimada');
  cerca(s.costoHa, 836.8421, 0.01, 'costo por hectárea');
  cerca(s.costoKg, 0.0722727, 0.000001, 'costo por kilo');
  cerca(s.precioSug, 0.0939545, 0.00001, 'precio sugerido');
  igual(s.ingresoBruto, 185520, 'ingreso bruto');
});

prueba('engorde calcula cabezas, GMD, costo y margen', () => {
  const e = A.calcEngorde();
  igual(e.totalCabezas, 135, 'cabezas');
  igual(e.kgGanadosTotal, 12885, 'kilos ganados');
  cerca(e.gmdProm, 0.86533, 0.001, 'ganancia media diaria');
  cerca(e.costoCompraTotal, 40461.75, 0.01, 'compra de semovientes');
  cerca(e.costoTotalEngorde, 57111.75, 0.01, 'costo total');
  cerca(e.valorVentaProy, 76078.8, 0.01, 'venta proyectada');
  cerca(e.margenProy, 18967.05, 0.01, 'margen proyectado');
});

prueba('ordeño calcula litros, costo por litro y margen', () => {
  const o = A.calcOrdeno();
  igual(o.litrosTotales, 33300, 'litros totales');
  igual(o.litrosComerciales, 31700, 'litros comerciales');
  cerca(o.costoTotalLeche, 11260, 0.01, 'costo total');
  cerca(o.costoLitro, 0.338138, 0.00001, 'costo por litro');
  cerca(o.ingresoBrutoLeche, 18426, 0.01, 'ingreso por leche');
  cerca(o.margenLitro, 0.215195, 0.0001, 'margen por litro');
});

prueba('consolidado suma las tres líneas y deja resultado positivo', () => {
  const c = A.calcConsolidado();
  cerca(c.ingresoBrutoTotal, 280024.8, 0.01, 'ingreso bruto total');
  afirmar(c.resultadoOperacional > 0, 'resultado operacional positivo');
  afirmar(c.beneficioDespuesImp > 0, 'beneficio después de impuestos');
  afirmar(c.activoTotal > 0, 'activo total');
  cerca(c.costosVariables, 88574.55, 0.01, 'costos variables');
});

prueba('el estado se persiste y se puede restaurar', () => {
  A.estado.marginTarget = 35;
  A.saveState();
  afirmar(memoria.has('costear.agricola.v1'), 'clave de almacenamiento propia');
  const guardado = JSON.parse(memoria.get('costear.agricola.v1'));
  igual(guardado.marginTarget, 35, 'margen guardado');
  A.estado.marginTarget = 30;
});

prueba('la semilla 2.0 trae fincas, fichas, recetas, personal y kardex', () => {
  A.reiniciarDemo();
  const e = A.estado;
  igual(A.version, '2.0', 'versión de la API');
  igual(e.version, 2, 'versión del esquema');
  igual(e.fincas.length, 1, 'finca inicial');
  igual(e.animales.length, 135, 'fichas individuales');
  igual(e.recetas.length, 2, 'recetas de aplicación');
  igual(e.trabajadores.length, 3, 'trabajadores');
  igual(e.kardex.length, 5, 'kardex de apertura');
  igual(e.config.fincaActivaId, 'ALL', 'filtro de finca');
});

prueba('las fincas aíslan la información y se pueden filtrar', () => {
  A.reiniciarDemo();
  const r = A.guardarFinca({ nombre: 'Finca Dos', ubicacion: 'Zulia', responsable: 'Encargado' });
  afirmar(r.ok, r.error);
  A.estado.config.fincaActivaId = r.finca.id;
  igual(A.calcVentas().total, 0, 'ventas de la finca nueva');
  igual(A.calcSiembra().lotes.length, 0, 'lotes de la finca nueva');
  igual(A.calcCompras().total, 0, 'compras de la finca nueva');
  A.estado.config.fincaActivaId = 'ALL';
  afirmar(A.calcVentas().total > 0, 'la finca original conserva sus ventas');
  A.reiniciarDemo();
});

prueba('inventario: entrada, salida, ajuste y kardex sin negativos', () => {
  A.reiniciarDemo();
  const e = A.estado;
  const inv = e.inventario.find((i) => i.id === 'INV2');
  const k0 = e.kardex.length;
  let r = A.movimientoInventario({ itemId: 'INV2', tipo: 'Entrada', cantidad: 2, costoUnit: 30, fecha: '2026-12-01', nota: 'Prueba' });
  afirmar(r.ok, r.error);
  igual(inv.stock, 20, 'stock tras la entrada');
  cerca(inv.costoUnit, (18 * 29 + 2 * 30) / 20, 0.001, 'costo promedio');
  igual(e.kardex.length, k0 + 1, 'movimiento de kardex');
  r = A.movimientoInventario({ itemId: 'INV2', tipo: 'Salida', cantidad: 5, fecha: '2026-12-02', nota: 'Prueba' });
  afirmar(r.ok, r.error);
  igual(inv.stock, 15, 'stock tras la salida');
  r = A.movimientoInventario({ itemId: 'INV2', tipo: 'Salida', cantidad: 999, fecha: '2026-12-02', nota: 'Exceso' });
  afirmar(!r.ok, 'rechaza salida mayor que la existencia');
  igual(inv.stock, 15, 'el stock no cambia al fallar');
  r = A.movimientoInventario({ itemId: 'INV2', tipo: 'Ajuste', cantidad: 14, fecha: '2026-12-03', nota: 'Conteo físico' });
  afirmar(r.ok, r.error);
  igual(inv.stock, 14, 'stock ajustado al conteo');
  afirmar(e.kardex.some((k) => k.tipo === 'Ajuste'), 'kardex conserva el ajuste');
  A.reiniciarDemo();
});

prueba('aplicar receta descuenta insumos, carga costo y no hace consumo parcial', () => {
  A.reiniciarDemo();
  const e = A.estado;
  const inv1 = e.inventario.find((i) => i.id === 'INV1');
  const inv2 = e.inventario.find((i) => i.id === 'INV2');
  const sm0 = e.siembraMovs.length;
  let r = A.aplicarReceta({ recetaId: 'R1', loteId: 'S1', aplicaciones: 2, fecha: '2026-12-01', labor: 10, rubro: 'Fertilizantes', etapa: 'Mantenimiento' });
  afirmar(r.ok, r.error);
  cerca(r.total, 58.5, 0.001, 'costo de la aplicación');
  cerca(inv1.stock, 41, 0.001, 'consumo de NPK');
  cerca(inv2.stock, 17.5, 0.001, 'consumo de urea');
  igual(e.siembraMovs.length, sm0 + 1, 'movimiento de siembra');
  const mov = e.siembraMovs[e.siembraMovs.length - 1];
  cerca(mov.monto, 58.5, 0.001, 'monto en la bitácora');
  igual(mov.etapa, 'Mantenimiento', 'etapa');
  igual(mov.origen, 'receta', 'origen del movimiento');
  afirmar(Array.isArray(mov.insumosAplicados) && mov.insumosAplicados.length === 2, 'guarda los insumos aplicados');
  inv1.stock = 0.1;
  const sm1 = e.siembraMovs.length;
  r = A.aplicarReceta({ recetaId: 'R1', loteId: 'S1', aplicaciones: 2, fecha: '2026-12-01', labor: 0, rubro: 'Fertilizantes', etapa: 'Mantenimiento' });
  afirmar(!r.ok, 'rechaza receta sin existencias');
  igual(e.siembraMovs.length, sm1, 'no crea costo si falla');
  A.reiniciarDemo();
});

prueba('cosecha real reemplaza la proyección e ingresa al inventario', () => {
  A.reiniciarDemo();
  const e = A.estado;
  const inv0 = e.inventario.length;
  const r = A.registrarCosecha({ loteId: 'S1', fecha: '2026-12-10', producto: 'Maíz en grano', cantidadKg: 100000, calidad: 'Primera', precioKg: 0.4, costoUnit: 0.06, ingresarInventario: true });
  afirmar(r.ok, r.error);
  igual(e.inventario.length, inv0 + 1, 'nuevo producto en inventario');
  const item = e.inventario.find((i) => i.id === r.item.id);
  igual(item.tipo, 'Cosecha', 'tipo cosecha');
  igual(item.stock, 100000, 'existencia de la cosecha');
  cerca(item.costoUnit, 0.06, 0.0001, 'costo unitario de cosecha');
  igual(A.calcProduccion().totalReal, 100000, 'producción real');
  const s = A.calcSiembra();
  cerca(s.prodTotalKg, 436000, 0.01, 'producción considerada');
  cerca(s.costoKg, 31800 / 436000, 0.000001, 'costo por kilo con producción real');
  A.reiniciarDemo();
});

prueba('transformación / beneficio prorratea costo y descuenta el origen', () => {
  A.reiniciarDemo();
  const e = A.estado;
  let r = A.registrarCosecha({ loteId: 'S1', fecha: '2026-12-10', producto: 'Café cereza', cantidadKg: 1000, costoUnit: 1, ingresarInventario: true });
  afirmar(r.ok, r.error);
  const srcId = r.item.id;
  r = A.transformar({ origenId: srcId, cantidadOrigen: 1000, nombreSalida: 'Café oro', unidadSalida: 'kg', cantidadSalida: 800, costoProceso: 100, fecha: '2026-12-11' });
  afirmar(r.ok, r.error);
  const src = e.inventario.find((i) => i.id === srcId);
  const dst = e.inventario.find((i) => i.tipo === 'Transformado' && i.nombre === 'Café oro');
  igual(src.stock, 0, 'origen consumido');
  igual(dst.stock, 800, 'producto terminado');
  cerca(dst.costoUnit, 1.375, 0.0001, 'costo unitario de salida');
  igual(e.transformaciones.length, 1, 'transformación registrada');
  A.reiniciarDemo();
});

prueba('fichas individuales sincronizan peso, bajas y costos del corral', () => {
  A.reiniciarDemo();
  const e = A.estado;
  const a = e.animales.find((x) => x.loteId === 'E1');
  let r = A.registrarEventoAnimal({ animalId: a.id, tipo: 'Pesaje', fecha: '2026-12-01', detalle: 'Pesaje de prueba', peso: 400, monto: 0 });
  afirmar(r.ok, r.error);
  const lote = e.engordeLotes.find((l) => l.id === 'E1');
  cerca(lote.pesoAct, (44 * 392 + 400) / 45, 0.01, 'peso promedio del corral');
  igual(lote.cabezas, 45, 'cabezas tras el pesaje');
  r = A.registrarEventoAnimal({ animalId: a.id, tipo: 'Venta', fecha: '2026-12-02', detalle: 'Venta de prueba', monto: 0 });
  afirmar(r.ok, r.error);
  igual(a.estado, 'Vendido', 'estado del animal');
  igual(lote.cabezas, 44, 'cabezas tras la venta');
  cerca(lote.pesoAct, 392, 0.001, 'peso promedio sin el animal vendido');
  igual(A.calcEngorde().totalCabezas, 134, 'cabezas consolidadas');
  const movs0 = e.engordeMovs.length;
  const a2 = e.animales.find((x) => x.loteId === 'E2');
  r = A.registrarEventoAnimal({ animalId: a2.id, tipo: 'Sanidad', fecha: '2026-12-03', detalle: 'Vacuna', monto: 25 });
  afirmar(r.ok, r.error);
  igual(e.engordeMovs.length, movs0 + 1, 'costo del evento al corral');
  A.reiniciarDemo();
});

prueba('generar fichas de corral evita duplicados de arete', () => {
  A.reiniciarDemo();
  const e = A.estado;
  let r = A.generarAnimalesLote('E1');
  afirmar(r.ok, r.error);
  igual(r.creados, 0, 'corral ya completo');
  e.engordeLotes.push({ id: 'E9', nombre: 'Corral nuevo', especie: 'Vacuno', etapa: 'Engorde', cabezas: 3, pesoIni: 200, pesoAct: 250, dias: 60, precioCompraKg: 1.8, precioVentaKg: 2.1, fincaId: 'F1' });
  r = A.generarAnimalesLote('E9');
  afirmar(r.ok, r.error);
  igual(r.creados, 3, 'fichas generadas');
  igual(e.animales.filter((x) => x.loteId === 'E9').length, 3, 'tres fichas');
  r = A.generarAnimalesLote('E9');
  igual(r.creados, 0, 'no duplica fichas');
  r = A.crearAnimal({ loteId: 'E9', arete: e.animales.find((x) => x.loteId === 'E9').arete, peso: 260 });
  afirmar(!r.ok, 'rechaza arete repetido');
  A.reiniciarDemo();
});

prueba('nómina prorratea por días, descuenta adelantos y paga', () => {
  A.reiniciarDemo();
  const e = A.estado;
  let r = A.registrarAdelanto({ trabajadorId: 'T3', fecha: '2026-11-01', monto: 50, concepto: 'Adelanto de prueba' });
  afirmar(r.ok, r.error);
  const malo = A.calcNomina({ desde: '2026-11-10', hasta: '2026-11-01', frecuencia: 'Semanal' });
  afirmar(!malo.ok, 'rechaza período invertido');
  const calc = A.calcNomina({ desde: '2026-11-01', hasta: '2026-11-07', frecuencia: 'Semanal', fecha: '2026-11-07' });
  afirmar(calc.ok, calc.error);
  igual(calc.lineas.length, 1, 'solo trabajadores semanales');
  igual(calc.lineas[0].trabajadorId, 'T3', 'trabajador semanal');
  cerca(calc.lineas[0].bruto, 320 * 7 / 30, 0.01, 'salario prorrateado');
  cerca(calc.lineas[0].descuento, 50, 0.001, 'adelanto descontado');
  cerca(calc.lineas[0].neto, 320 * 7 / 30 - 50, 0.01, 'neto');
  const g0 = e.gastos.length;
  r = A.generarNomina({ desde: '2026-11-01', hasta: '2026-11-07', frecuencia: 'Semanal', fecha: '2026-11-07' });
  afirmar(r.ok, r.error);
  igual(e.gastos.length, g0 + 1, 'gasto de nómina devengado');
  const gastoNomina = e.gastos[e.gastos.length - 1];
  igual(gastoNomina.categoria, 'Personal', 'categoría de personal');
  igual(gastoNomina.estado, 'Pendiente', 'gasto pendiente hasta el pago');
  cerca(gastoNomina.monto, calc.totales.neto, 0.001, 'neto devengado');
  const adv = e.adelantos.find((a) => a.trabajadorId === 'T3');
  igual(adv.saldo, 0, 'saldo del adelanto');
  igual(adv.estado, 'Aplicado', 'estado del adelanto');
  r = A.generarNomina({ desde: '2026-11-01', hasta: '2026-11-07', frecuencia: 'Semanal', fecha: '2026-11-07' });
  afirmar(!r.ok, 'no duplica la misma nómina');
  const nom = e.nomina[0];
  const countGastos = e.gastos.length;
  r = A.pagarNomina(nom.id, '2026-11-07');
  afirmar(r.ok, r.error);
  igual(nom.estado, 'Pagada', 'nómina pagada');
  igual(e.gastos.length, countGastos, 'el pago no duplica el gasto');
  igual(gastoNomina.estado, 'Pagado', 'gasto de nómina pagado');
  A.reiniciarDemo();
});

prueba('centros de costo: UAB, distribución del pool y NIC 41', () => {
  A.reiniciarDemo();
  const c = A.calcCentrosCosto();
  cerca(c.totalUAB, 77.2, 0.001, 'UAB totales');
  cerca(c.pool, 2430, 0.001, 'pool de gastos');
  igual(c.cultivos.length, 3, 'centros agrícolas');
  igual(c.ganado.length, 3, 'centros ganaderos');
  cerca(c.cultivos.reduce((s, x) => s + x.indirecto, 0) + c.ganado.reduce((s, x) => s + x.indirecto, 0), 2430, 0.01, 'pool distribuido completo');
  const e1 = c.ganado.find((g) => g.lote.id === 'E1');
  cerca(e1.uab, 45 * 392 / 450, 0.001, 'UAB del corral 1');
  cerca(e1.directo, 45 * 275 * 1.85 + 6970, 0.01, 'costo directo del corral 1');
  cerca(c.totalFV, 185520 + 76078.8, 0.01, 'valor razonable');
  cerca(c.totalDirecto, 31800 + 57111.75, 0.01, 'costo directo total');
  cerca(c.totalDiferencia, c.totalFV - c.totalCosto, 0.01, 'diferencia NIC 41');
  A.reiniciarDemo();
});

prueba('tablero integra ingresos, resultado, caja, deuda y avisos', () => {
  A.reiniciarDemo();
  const t = A.calcTablero('todo');
  igual(t.ingresos, 23320, 'ingresos por ventas');
  cerca(t.resultado, 5390, 0.01, 'resultado del período');
  cerca(t.caja, 9590, 0.01, 'caja del período');
  cerca(t.porCobrar, 9000, 0.01, 'cuentas por cobrar');
  cerca(t.porPagar, 23360, 0.01, 'cuentas por pagar');
  afirmar(t.alertas.length > 0, 'genera avisos con los datos de ejemplo');
  afirmar(t.pasos.length >= 5, 'incluye primeros pasos');
});

prueba('respaldo: importación validada, normalización y escape de HTML', () => {
  afirmar(!A.importarRespaldo('{"hola":1}').ok, 'rechaza un JSON ajeno');
  afirmar(!A.importarRespaldo('{no-es-json').ok, 'rechaza un JSON inválido');
  A.reiniciarDemo();
  const texto = A.respaldoJSON();
  const parsed = JSON.parse(texto);
  igual(parsed.producto, 'Costear Agrícola', 'marca en el respaldo');
  igual(parsed.version, 2, 'versión en el respaldo');
  A.reiniciarDemo();
  const r = A.importarRespaldo(texto);
  afirmar(r.ok, r.error);
  igual(A.calcVentas().total, 23320, 'datos restaurados');
  const malo = A.normalizarEstado({ siembraLotes: 'x', compras: null, config: { fincaActivaId: 'NO' }, version: 99 });
  igual(malo.producto, 'Costear Agrícola', 'producto normalizado');
  afirmar(Array.isArray(malo.siembraLotes), 'siembraLotes queda como arreglo');
  igual(malo.config.fincaActivaId, 'ALL', 'filtro de finca inseguro se restablece');
  afirmar(A.esc('<img src=x onerror=1>').indexOf('<img') === -1, 'escapa etiquetas');
  // Un respaldo de la versión 1.0 (sin colecciones nuevas) sigue siendo válido.
  const legado = JSON.parse(JSON.stringify(A.DEFAULT_DATA));
  ['version', 'producto', 'fincas', 'config', 'animales', 'animalEventos', 'cosechas', 'transformaciones', 'kardex', 'recetas', 'trabajadores', 'nomina', 'adelantos'].forEach((k) => { delete legado[k]; });
  const rlegado = A.importarRespaldo(JSON.stringify(legado));
  afirmar(rlegado.ok, rlegado.error);
  igual(A.calcVentas().total, 23320, 'respaldo 1.0 conserva ventas');
  igual(A.estado.fincas.length, 1, 'respaldo 1.0 recibe una finca');
  igual(A.estado.animales.length, 0, 'no inventa fichas sobre datos reales');
  A.reiniciarDemo();
});

prueba('reportes XLSX y PDF se generan sin librerías externas', () => {
  A.reiniciarDemo();
  const docX = A.construirReporte('resumen', 'xlsx');
  afirmar(docX, 'documento Excel');
  const xlsx = A.crearXlsxDocumento(docX);
  afirmar(xlsx.length > 1000, 'XLSX con contenido');
  igual(xlsx[0], 0x50, 'firma PK del ZIP');
  igual(xlsx[1], 0x4b, 'firma PK del ZIP');
  const pdf = A.crearPdfDocumento(A.construirReporte('resumen', 'pdf'));
  igual(String.fromCharCode(pdf[0], pdf[1], pdf[2], pdf[3], pdf[4]), '%PDF-', 'firma PDF');
  const comp = A.construirReporte('completo', 'xlsx');
  afirmar(comp && comp.hojas.length >= 10, 'libro completo con hojas');
  igual(A.construirReporte('completo', 'pdf'), null, 'libro completo solo en Excel');
  A.reiniciarDemo();
});

prueba('la interfaz 2.0 conserva las secciones previas y suma las nuevas', () => {
  ['tab-tablero', 'tab-animales', 'tab-produccion', 'tab-inventario', 'tab-nomina', 'tab-costos', 'tab-reportes', 'tab-config'].forEach((id) => {
    afirmar(html.includes('id="' + id + '"'), 'falta ' + id);
  });
  ['form-animal', 'form-cosecha', 'form-transformacion', 'form-inventario-item', 'form-inventario-mov', 'form-nomina', 'form-aplicar-receta', 'file-import-json', 'btn-tema', 'finca-select'].forEach((id) => {
    afirmar(html.includes('id="' + id + '"'), 'falta ' + id);
  });
  afirmar(html.includes('data-reporte="completo"'), 'reporte completo');
  afirmar(html.includes('app-shell') && html.includes('app-side'), 'navegación lateral');
  [
    '--lateral-4d-fondo:', '--lateral-4d-sombra:', '--placa-4d-fondo:',
    '--placa-4d-sombra:', '--placa-4d-sombra-activa:',
  ].forEach((clave) => afirmar(html.includes(clave), 'falta la base 4D ' + clave));
  afirmar(html.includes('var(--lateral-4d-fondo)') &&
    html.includes('box-shadow: var(--lateral-4d-sombra)'), 'el lateral del menú usa fondo y sombra 4D');
  afirmar(html.includes('var(--placa-4d-sombra)') &&
    html.includes('box-shadow: var(--placa-4d-sombra)'), 'las áreas del menú son placas 4D');
  ['Panel', 'Producción', 'Costos y resultado', 'Gestión', 'Almacén y campo', 'Análisis y sistema'].forEach((grupo) => {
    afirmar(html.includes('data-grupo="' + grupo + '"'), 'área con identidad 4D: ' + grupo);
    afirmar(html.includes('.side-group[data-grupo="' + grupo + '"]'), 'color 4D para ' + grupo);
  });
  igual((html.match(/<details class="side-group"/g) || []).length, 6, 'seis módulos desplegables');
  igual((html.match(/<summary class="side-title"/g) || []).length, 6, 'seis disparadores de módulo');
  afirmar(/<details class="side-group" data-grupo="Panel" open>/.test(html), 'el módulo activo arranca desplegado');
  afirmar(html.includes("btn.closest('details.side-group')") && html.includes('grupo.open = true'),
    'al activar una pestaña se abre su módulo');
  afirmar(html.includes('© 2026 Alejandro Carnevali'), 'aviso de autoría');
});

const ancho = 56;
console.log('\nAUDITORÍA DE costear-agricola.html\n' + '─'.repeat(ancho));
for (const p of pruebas) {
  console.log((p.ok ? '  ✔ ' : '  ✖ ') + p.nombre + (p.ok ? '' : '\n      → ' + p.error));
}
console.log('─'.repeat(ancho));
console.log(`  ${pruebas.length - fallos}/${pruebas.length} pruebas en verde`);
console.log('  Tamaño del archivo: ' + Math.round(html.length / 1024) + ' KB');
console.log('─'.repeat(ancho) + '\n');

process.exit(fallos === 0 ? 0 : 1);
