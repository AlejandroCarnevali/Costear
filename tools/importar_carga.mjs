// Revisa e importa el libro devuelto, área por área, como el módulo real.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const base = 'C:\\Users\\aleja\\Desktop\\REA\\timon';
const html = readFileSync(base + '\\timon.html', 'utf8');
const js = /<script>([\s\S]*?)<\/script>/.exec(html)[1];

const mem = new Map();
const sandbox = {
  console, TextEncoder, TextDecoder, Blob, Response, DecompressionStream,
  setTimeout, clearTimeout,
  document: { getElementById: () => null, addEventListener() {}, querySelectorAll: () => [] },
  window: { addEventListener() {}, scrollTo() {}, scrollY: 0 },
  localStorage: {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, v); },
    removeItem: (k) => { mem.delete(k); },
  },
};
vm.createContext(sandbox);
vm.runInContext(js, sandbox, { filename: 'timon.html' });
const T = sandbox.Timon;

const bytes = new Uint8Array(readFileSync(base + '\\pruebas\\carga-llenada.xlsx'));
const hojas = await T.leerXlsx(bytes);
console.log('hojas leídas:', Object.keys(hojas).join(' | '));

const areas = T.analizarAreas(hojas);
console.log('\nREVISIÓN PREVIA (sin tocar el estado)');
for (const a of T.AREAS_CARGA) {
  const r = areas[a.id];
  console.log('  ' + a.etiqueta.padEnd(20) + String(r.items.length).padStart(3) + ' filas' +
    (r.errores.length ? '  ERRORES: ' + r.errores.join(' · ') : ''));
}
console.log('  estado antes: clientes =', T.estado.clientes.length, '· cargas =', T.estado.cargas.length);

// Aplicación por área, en el orden que exige la cartera.
const orden = ['clientes', 'proveedores', 'vendedores', 'usuarios', 'empleados',
  'inventario', 'bancos', 'gastos', 'cxc', 'cxp'];
console.log('\nAPLICACIÓN POR ÁREA');
for (const id of orden) {
  // La cartera se vuelve a analizar cuando clientes y proveedores ya existen.
  const items = (id === 'cxc' || id === 'cxp')
    ? T.analizarAreas({ [id]: hojas[id] })[id].items
    : areas[id].items;
  const r = T.aplicarAreaSuelta(id, items, false);
  console.log('  ' + id.padEnd(12) + (r.ok ? 'OK  ' + r.resumen : 'ERROR ' + r.error));
}

console.log('\nRESULTADO');
console.log('  clientes:', T.estado.clientes.map((c) => c.codigo).join(', '));
console.log('  proveedores:', T.estado.proveedores.map((p) => p.nombre).join(', '));
console.log('  vendedores:', T.estado.vendedores.map((v) => v.nombre).join(', '));
console.log('  usuarios:', T.estado.usuarios.map((u) => u.nombre + '/' + u.rol).join(', '));
console.log('  empleados:', T.estado.empleados.map((e) => e.nombre).join(', '));
console.log('  inventario:', T.estado.productos.map((p) => p.sku + '=' + T.Consultas.stockDe(p.id)).join(' · '));
console.log('  cuentas:', T.estado.cuentas.map((c) => c.nombre + '=' + (c.saldo_inicial_cents / 100)).join(' · '));
console.log('  gastos fijos:', T.estado.gastos_fijos.map((g) => g.descripcion).join(', '));

const cxc = T.Consultas.cxcPorVencimiento();
const cxp = T.Consultas.cxpPorVencimiento();
console.log('  cartera total:', (cxc.total / 100).toFixed(2), '· por pagar:', (cxp.total / 100).toFixed(2));
console.log('  aperturas:', T.estado.facturas.filter((f) => f.apertura).length,
  'facturas ·', T.estado.compras.filter((c) => c.apertura).length, 'compras');
console.log('  ventas del mes (sin aperturas):', (T.Consultas.ventasDelMes(T.estado.hoy.slice(0, 7)) / 100).toFixed(2));
console.log('  historial de cargas:', T.estado.cargas.length);

const arranque = T.estadoArranque();
console.log('  verificación:', arranque.listos + '/' + arranque.total);
console.log('  módulo renderiza:', T.Vistas.carga().includes('Carga masiva por área') ? 'sí' : 'NO');
process.exit(0);
