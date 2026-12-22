// Paso 1: genera la plantilla de carga inicial.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import vm from 'node:vm';

const base = 'C:\\Users\\aleja\\Desktop\\REA\\timon';
const html = readFileSync(base + '\\timon.html', 'utf8');
const js = /<script>([\s\S]*?)<\/script>/.exec(html)[1];

const mem = new Map();
const sandbox = {
  console, TextEncoder, TextDecoder, setTimeout, clearTimeout,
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
const bytes = T.generarXlsx(T.plantillaCargaInicial());
writeFileSync(base + '\\pruebas\\carga-inicial.xlsx', Buffer.from(bytes));
console.log('plantilla escrita:', bytes.length, 'bytes');
