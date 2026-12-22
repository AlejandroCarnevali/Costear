// Captura la vista inicial y la landing completa en escritorio y móvil.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PUERTO = 9348;
const DORMIR = (ms) => new Promise((r) => setTimeout(r, ms));
const VISTAS = [
  { id: 'escritorio', width: 1440, height: 1000 },
  { id: 'movil', width: 390, height: 844 },
];
const PERFIL = mkdtempSync(join(tmpdir(), 'costear-landing-view-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--allow-file-access-from-files', '--window-size=1440,1000',
  '--remote-debugging-port=' + PUERTO, '--user-data-dir=' + PERFIL, 'about:blank',
], { stdio: 'ignore' });

async function esperarJson(url, intentos = 80) {
  for (let i = 0; i < intentos; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) {}
    await DORMIR(150);
  }
  throw new Error('CDP no respondió');
}
function conectar(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pendientes = new Map(); let id = 0; const errores = [];
    ws.addEventListener('open', () => resolve({ enviar, cerrar, errores }));
    ws.addEventListener('error', (e) => reject(new Error('WebSocket: ' + e.message)));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pendientes.has(msg.id)) {
        const { ok, fallo } = pendientes.get(msg.id); pendientes.delete(msg.id);
        if (msg.error) fallo(new Error(msg.error.message)); else ok(msg.result);
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        errores.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        errores.push((msg.params.exceptionDetails.exception || {}).description || 'excepción');
      }
    });
    function enviar(method, params) {
      const mio = ++id;
      return new Promise((ok, fallo) => { pendientes.set(mio, { ok, fallo }); ws.send(JSON.stringify({ id: mio, method, params: params || {} })); });
    }
    function cerrar() { ws.close(); }
  });
}

let cdp = null;
try {
  await esperarJson('http://127.0.0.1:' + PUERTO + '/json/version');
  const destinos = await esperarJson('http://127.0.0.1:' + PUERTO + '/json');
  const pagina = destinos.find((d) => d.type === 'page');
  cdp = await conectar(pagina.webSocketDebuggerUrl);
  await cdp.enviar('Runtime.enable'); await cdp.enviar('Page.enable');
  await cdp.enviar('Page.navigate', { url: 'file:///' + join(RAIZ, 'index.html').replace(/\\/g, '/') });
  await DORMIR(1200);
  // Vistas iniciales con la cabecera fija y el plugin de WhatsApp visibles.
  for (const v of VISTAS) {
    await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: v.width, height: v.height, deviceScaleFactor: 1, mobile: v.width < 600 });
    await cdp.enviar('Runtime.evaluate', { expression: `window.scrollTo(0, 0)` });
    await DORMIR(350);
    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const archivo = join(RAIZ, 'pruebas', 'visual-landing-' + v.id + '-inicio.png');
    writeFileSync(archivo, Buffer.from(shot.data, 'base64'));
    console.log(archivo, v.width + 'x' + v.height);
  }
  // Los elementos fijos se duplican al capturar más allá del viewport; para la
  // captura completa se neutralizan sin cambiar el CSS del producto.
  await cdp.enviar('Runtime.evaluate', { expression: `(()=>{const s=document.createElement('style');s.textContent='header.nav{position:static!important}.wa-flotante{display:none!important}';document.head.appendChild(s);})()` });

  for (const v of VISTAS) {
    await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: v.width, height: v.height, deviceScaleFactor: 1, mobile: v.width < 600 });
    await cdp.enviar('Runtime.evaluate', { expression: `window.scrollTo(0, document.body.scrollHeight)` });
    await DORMIR(700);
    await cdp.enviar('Runtime.evaluate', { expression: `window.scrollTo(0, 0)` });
    await DORMIR(300);
    const desborde = await cdp.enviar('Runtime.evaluate', {
      expression: `JSON.stringify((()=>{const w=window.innerWidth;const off=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>w+1;}).map(e=>({tag:e.tagName.toLowerCase(),cls:e.className&&String(e.className).slice(0,60),right:Math.round(e.getBoundingClientRect().right),w:Math.round(e.getBoundingClientRect().width)})).slice(0,8);return {innerWidth:w,scrollWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,off};})())`,
      returnByValue: true,
    });
    console.log('viewport', v.id, desborde.result.value);
    const alto = await cdp.enviar('Runtime.evaluate', { expression: `document.body.scrollHeight`, returnByValue: true });
    const shot = await cdp.enviar('Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width: v.width, height: alto.result.value, scale: 1 },
      captureBeyondViewport: true,
    });
    const archivo = join(RAIZ, 'pruebas', 'visual-landing-' + v.id + '.png');
    writeFileSync(archivo, Buffer.from(shot.data, 'base64'));
    console.log(archivo, v.width + 'x' + alto.result.value);
  }
  if (cdp.errores.length) console.log('ERRORES:', cdp.errores);
  else console.log('Sin errores de consola');
} catch (e) {
  console.error('FALLO:', e.message);
  process.exitCode = 1;
} finally {
  try { if (cdp) cdp.cerrar(); } catch (e) {}
  try { chrome.kill(); } catch (e) {}
  await DORMIR(500);
  try { rmSync(PERFIL, { recursive: true, force: true }); } catch (e) {}
}
