// Prueba de integración: descarga las tres tasas reales y las aplica con el
// mismo código del navegador. También informa si hay CORS.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const base = 'C:\\Users\\aleja\\Desktop\\REA\\timon';
const html = readFileSync(base + '\\timon.html', 'utf8');
const js = /<script>([\s\S]*?)<\/script>/.exec(html)[1];

const mem = new Map();
const sandbox = {
  console, TextEncoder, URLSearchParams, setTimeout, clearTimeout,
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

const urls = T.estado.empresa.fuentes;
const datos = {};
for (const cual of ['usd', 'eur', 'usdt']) {
  try {
    const r = await fetch(urls[cual], { headers: { Accept: 'application/json' } });
    const cors = r.headers.get('access-control-allow-origin');
    const json = await r.json();
    datos[cual] = json;
    console.log(`${cual.toUpperCase().padEnd(4)} HTTP ${r.status} · CORS: ${cors || '(no expuesto)'} · promedio=${json.promedio ?? json.price}`);
  } catch (e) {
    console.log(`${cual.toUpperCase().padEnd(4)} ERROR ${e.message}`);
  }
}

const antes = T.tasasDelDia().map((t) => `${t.etiqueta} ${(t.valor / 100).toFixed(2)}`).join(' · ');
const r = T.aplicarTasas(datos);
const despues = T.tasasDelDia().map((t) => `${t.etiqueta} ${(t.valor / 100).toFixed(2)}`).join(' · ');

console.log('\nantes:  ' + antes);
console.log('después: ' + despues);
console.log('aplicadas:', r.aplicadas.join(', ') || '(ninguna)', '· fallos:', r.fallos.join(', ') || '(ninguno)');
console.log('origen USD:', T.estado.empresa.tasa_fuente);
