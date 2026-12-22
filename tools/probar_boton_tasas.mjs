// Simula el clic en "Consultar API" con la red real y comprueba que la tasa cambia.
process.on('unhandledRejection', () => {});

import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const base = 'C:\\Users\\aleja\\Desktop\\REA\\timon';
const html = readFileSync(base + '\\timon.html', 'utf8');
const js = /<script>([\s\S]*?)<\/script>/.exec(html)[1];

const manejadores = {};
const elementoApp = { innerHTML: '', classList: { toggle() {}, add() {}, remove() {} } };
const mem = new Map();

const sandbox = {
  console,
  TextEncoder,
  URLSearchParams,
  setTimeout,
  clearTimeout,
  fetch,
  AbortController,
  location: { hash: '#/' },
  document: {
    getElementById: (id) => (id === 'app' ? elementoApp : null),
    addEventListener: (tipo, fn) => { manejadores[tipo] = fn; },
    querySelectorAll: () => [],
    body: { classList: { toggle() {} } },
  },
  window: { addEventListener() {}, scrollTo() {}, scrollY: 0, location: { hash: '#/' } },
  localStorage: {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, v); },
    removeItem: (k) => { mem.delete(k); },
  },
};
vm.createContext(sandbox);
vm.runInContext(js, sandbox, { filename: 'timon.html' });
const T = sandbox.Timon;

const fuentes = T.estado.empresa.fuentes;
const campos = {
  '[name="f_usd"]': fuentes.usd,
  '[name="f_eur"]': fuentes.eur,
  '[name="f_usdt"]': fuentes.usdt,
};
const formulario = { querySelector: (sel) => ({ value: campos[sel] || '' }) };
const boton = {
  getAttribute: (n) => (n === 'data-accion' ? 'tasas-remota' : null),
  closest: (sel) => (sel === 'form' ? formulario : boton),
};

const antes = T.tasasDelDia().map((t) => (t.valor / 100).toFixed(2)).join(' · ');
console.log('antes del clic: ', antes, '| origen:', T.estado.empresa.tasa_fuente);

manejadores.click({ target: { closest: () => boton } });

await new Promise((r) => setTimeout(r, 4000));

const despues = T.tasasDelDia().map((t) => (t.valor / 100).toFixed(2)).join(' · ');
console.log('después del clic:', despues, '| origen:', T.estado.empresa.tasa_fuente);
console.log('botones manejados:', Object.keys(manejadores).join(', '));

const cambio = T.estado.empresa.tasa_fuente === 'remota';
console.log(cambio ? '\nRESULTADO: el botón SÍ actualiza la tasa.' : '\nRESULTADO: la tasa no cambió.');
process.exit(cambio ? 0 : 1);
