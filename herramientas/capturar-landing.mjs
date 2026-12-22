// Capturas limpias para las tarjetas de ediciones de la landing.
// Usa un perfil de Chrome por edición para no mezclar el localStorage entre
// Costear Full, Comercial y Basic. Guarda JPG en landing/capturas: Full con
// encuadre alto (1400x1146) y las otras dos en 1400x875.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const SALIDA = join(RAIZ, 'landing', 'capturas');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const DORMIR = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(SALIDA, { recursive: true });

const EDICIONES = [
  { id: 'full', archivo: 'costear.html', email: 'landing-full@costear.test', alto: 1310 },
  { id: 'comercial', archivo: 'costear-comercial.html', email: 'landing-comercial@costear.test' },
  { id: 'basic', archivo: 'costear-basic.html', email: 'landing-basic@costear.test' },
];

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

async function capturar(app, indice) {
  const puerto = 9341 + indice;
  const perfil = mkdtempSync(join(tmpdir(), 'costear-landing-'));
  const alto = app.alto || 1000;
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--allow-file-access-from-files', '--hide-scrollbars',
    '--window-size=1600,' + alto, '--remote-debugging-port=' + puerto,
    '--user-data-dir=' + perfil, 'about:blank',
  ], { stdio: 'ignore' });
  let cdp = null;
  try {
    await esperarJson('http://127.0.0.1:' + puerto + '/json/version');
    const destinos = await esperarJson('http://127.0.0.1:' + puerto + '/json');
    const pagina = destinos.find((d) => d.type === 'page');
    cdp = await conectar(pagina.webSocketDebuggerUrl);
    await cdp.enviar('Runtime.enable'); await cdp.enviar('Page.enable');
    await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 1600, height: alto, deviceScaleFactor: 0.875, mobile: false });
    const url = 'file:///' + join(RAIZ, app.archivo).replace(/\\/g, '/');
    await cdp.enviar('Page.navigate', { url });
    await DORMIR(1100);
    const alta = await cdp.enviar('Runtime.evaluate', {
      expression: `JSON.stringify(Costear.registrarCuenta({nombre:'Demostración',email:'${app.email}',clave:'landing1234',confirmar:'landing1234',pregunta:'Empresa',respuesta:'Costear'}))`,
      returnByValue: true,
    });
    console.log(app.id, 'registro', alta.result.value);
    if (!JSON.parse(alta.result.value).ok) {
      const entrada = await cdp.enviar('Runtime.evaluate', {
        expression: `JSON.stringify(Costear.entrarSistema({email:'${app.email}',clave:'landing1234'}))`,
        returnByValue: true,
      });
      console.log(app.id, 'entrar', entrada.result.value);
    }
    const entrada = await cdp.enviar('Runtime.evaluate', {
      expression: `JSON.stringify(Costear.entrarSistema({email:'${app.email}',clave:'landing1234'}))`,
      returnByValue: true,
    });
    console.log(app.id, 'login', entrada.result.value);
    // La ruta inicial ya es #/; hay que salir a otra ruta para que el
    // enrutador repinte con la sesión recién iniciada.
    await cdp.enviar('Runtime.evaluate', { expression: `location.hash = '#/modulos'` });
    await DORMIR(350);
    await cdp.enviar('Runtime.evaluate', { expression: `location.hash = '#/'` });
    await DORMIR(750);
    const info = await cdp.enviar('Runtime.evaluate', {
      expression: `JSON.stringify({titulo:document.title,hash:location.hash,largo:document.querySelector('#app').innerHTML.length,texto:document.body.innerText.slice(0,240)})`,
      returnByValue: true,
    });
    console.log(app.id, info.result.value);
    await cdp.enviar('Runtime.evaluate', {
      expression: `(()=>{const s=document.createElement('style');s.textContent='.banner{display:none!important}.asistente-fab{display:none!important}';document.head.appendChild(s);})()`,
    });
    await DORMIR(500);
    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
    const archivo = join(SALIDA, app.id + '.jpg');
    writeFileSync(archivo, Buffer.from(shot.data, 'base64'));
    console.log('guardado', archivo);
    // Dato de control: cuántos módulos activos trae la licencia de esta edición.
    await cdp.enviar('Runtime.evaluate', { expression: `location.hash = '#/modulos'` });
    await DORMIR(500);
    const licencia = await cdp.enviar('Runtime.evaluate', {
      expression: `JSON.stringify((document.body.innerText.match(/\\d+\\s*\\/\\s*26[^\\n]*/) || [document.body.innerText.slice(0,80)])[0])`,
      returnByValue: true,
    });
    console.log(app.id, 'licencia', licencia.result.value);
    if (cdp.errores.length) console.log('errores consola:', cdp.errores.slice(0, 4));
  } finally {
    try { if (cdp) cdp.cerrar(); } catch (e) {}
    try { chrome.kill(); } catch (e) {}
    await DORMIR(500);
    try { rmSync(perfil, { recursive: true, force: true }); } catch (e) {}
  }
}

for (let i = 0; i < EDICIONES.length; i++) {
  try { await capturar(EDICIONES[i], i); }
  catch (e) { console.error('FALLO', EDICIONES[i].id, e.message); process.exitCode = 1; }
}
