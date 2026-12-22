// Genera los archivos de exportación para validarlos con herramientas reales.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import vm from 'node:vm';

const base = 'C:\\Users\\aleja\\Desktop\\REA\\timon';
const html = readFileSync(base + '\\timon.html', 'utf8');
const js = /<script>([\s\S]*?)<\/script>/.exec(html)[1];

const mem = new Map();
const sandbox = {
  console,
  TextEncoder,
  URLSearchParams,
  setTimeout: () => 0,
  clearTimeout: () => {},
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

mkdirSync(base + '\\pruebas', { recursive: true });
const escribir = (nombre, bytes) => writeFileSync(base + '\\pruebas\\' + nombre, Buffer.from(bytes));

const completo = T.docDeNominaCompleto();
escribir('nomina-completa.xlsx', T.generarXlsx(completo));
escribir('nomina.pdf', T.generarPdf(T.docDeNomina()));

const prest = T.docDePrestaciones();
escribir('prestaciones.xlsx', T.generarXlsx(prest));
escribir('prestaciones.pdf', T.generarPdf(prest));

const rel = T.docDeRelacion();
escribir('relacion.xlsx', T.generarXlsx(rel));
escribir('reportes.pdf', T.generarPdf(T.docDeReportes()));

console.log('hojas del libro completo:', completo.hojas.map((h) => h.nombre).join(' | '));
console.log('nomina-completa.xlsx    ', T.generarXlsx(completo).length, 'bytes');
console.log('prestaciones.xlsx       ', T.generarXlsx(prest).length, 'bytes');
console.log('prestaciones.pdf        ', T.generarPdf(prest).length, 'bytes');
console.log('filas de prestaciones   ', prest.filas.length);
console.log('total prestaciones USD  ', prest.totales[0][7]);
