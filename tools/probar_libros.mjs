// Genera los tres libros legales y verifica sus cuadres.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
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

const clave = T.estado.hoy.slice(0, 7);
const anio = Number(T.estado.hoy.slice(0, 4));
const e = (n) => (n / 100).toFixed(2);

const v = T.libroVentas(clave);
const c = T.libroCompras(clave);
const i = T.libroInventario(anio);

console.log('LIBRO DE VENTAS · ' + clave);
console.log('  líneas:', v.filas.length, '| total:', e(v.total), '| base:', e(v.base),
  '| exentas:', e(v.exentas), '| IVA:', e(v.iva));
console.log('  cuadre total = base + exentas + IVA:',
  v.total === v.base + v.exentas + v.iva ? 'OK' : 'FALLA');
if (v.filas[0]) console.log('  primera línea:', JSON.stringify(v.filas[0]));

console.log('\nLIBRO DE COMPRAS · ' + clave);
console.log('  líneas:', c.filas.length, '| total:', e(c.total), '| base:', e(c.base), '| IVA:', e(c.iva));
console.log('  IVA neto a pagar (débito − crédito):', e(Math.max(0, v.iva - c.iva)));

console.log('\nLIBRO DE INVENTARIO · ' + anio);
console.log('  artículos:', i.filas.length, '| unidades finales:', i.unidades,
  '| valor inicial:', e(i.valor_inicial), '| valor final:', e(i.valor_final));
let cuadran = 0;
for (const f of i.filas) if (f.inicial + f.compras - f.ventas === f.final) cuadran++;
console.log('  cuadre inicial + compras − ventas = final:', cuadran + '/' + i.filas.length);
if (i.filas[0]) console.log('  primer artículo:', JSON.stringify(i.filas[0]));

mkdirSync(base + '\\pruebas', { recursive: true });
const guardar = (n, b) => writeFileSync(base + '\\pruebas\\' + n, Buffer.from(b));
guardar('libro-ventas.xlsx', T.generarXlsx(T.docDeLibroVentas()));
guardar('libro-ventas.pdf', T.generarPdf(T.docDeLibroVentas()));
guardar('libro-compras.xlsx', T.generarXlsx(T.docDeLibroCompras()));
guardar('libro-inventario.xlsx', T.generarXlsx(T.docDeLibroInventario()));
guardar('libro-inventario.pdf', T.generarPdf(T.docDeLibroInventario()));
console.log('\narchivos escritos en pruebas/');

const vista = T.Vistas.libroVentas();
console.log('vista del libro de ventas:', vista.includes('Libro de ventas') ? 'OK' : 'FALLA');
console.log('navegación entre áreas:', T.Vistas.carga().includes('Área 1 de 10') ? 'OK' : 'FALLA');
