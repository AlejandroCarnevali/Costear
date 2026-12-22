// Verificación visual real en Chrome (sin dependencias).
// Abre cada edición con un perfil temporal, crea la cuenta de auditoría,
// navega a las pantallas clave, captura PNG y recoge errores de consola.
//
// Ejecutar:  node pruebas/visual.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PUERTO = 9333;

const apps = [
  { id: 'costear', ruta: 'costear.html', pantallas: ['#/modulos', '#/'] },
  { id: 'comercial', ruta: 'costear-comercial.html', pantallas: ['#/ventas', '#/modulos', '#/'] },
  { id: 'basic', ruta: 'costear-basic.html', pantallas: ['#/modulos', '#/ventas', '#/'] },
];

function dormir(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function esperarJson(url, intentos = 40) {
  for (let i = 0; i < intentos; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch (e) { /* todavía no */ }
    await dormir(150);
  }
  throw new Error('CDP no respondió en ' + url);
}

function conectar(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pendientes = new Map();
    let id = 0;
    const errores = [];
    ws.addEventListener('open', () => resolve({ enviar, cerrar, errores }));
    ws.addEventListener('error', (e) => reject(new Error('WebSocket: ' + e.message)));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pendientes.has(msg.id)) {
        const { ok, fallo } = pendientes.get(msg.id);
        pendientes.delete(msg.id);
        if (msg.error) fallo(new Error(msg.error.message));
        else ok(msg.result);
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
      return new Promise((ok, fallo) => {
        pendientes.set(mio, { ok, fallo });
        ws.send(JSON.stringify({ id: mio, method, params: params || {} }));
      });
    }
    function cerrar() { ws.close(); }
  });
}

const perfil = mkdtempSync(join(tmpdir(), 'costear-visual-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--allow-file-access-from-files',
  '--window-size=1440,1000', '--remote-debugging-port=' + PUERTO,
  '--user-data-dir=' + perfil, 'about:blank',
], { stdio: 'ignore' });

let salida = 0;
try {
  await esperarJson('http://127.0.0.1:' + PUERTO + '/json/version');

  for (const app of apps) {
    const destinos = await esperarJson('http://127.0.0.1:' + PUERTO + '/json');
    const pagina = destinos.find((d) => d.type === 'page');
    const cdp = await conectar(pagina.webSocketDebuggerUrl);
    await cdp.enviar('Runtime.enable');
    await cdp.enviar('Page.enable');
    await cdp.enviar('Emulation.setDeviceMetricsOverride', {
      width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false,
    });

    const archivo = 'file:///' + join(process.cwd(), app.ruta).replace(/\\/g, '/');
    await cdp.enviar('Page.navigate', { url: archivo });
    await dormir(900);

    const alta = await cdp.enviar('Runtime.evaluate', {
      expression: `Costear.registrarCuenta({nombre:'Auditoría Visual',email:'visual@${app.id}.test',clave:'auditar123',confirmar:'auditar123',pregunta:'¿Empresa?',respuesta:'xx'})`,
      returnByValue: true,
    });
    if (!alta.result.value || alta.result.value.ok !== true) {
      throw new Error(app.id + ': no se pudo crear la cuenta: ' + JSON.stringify(alta.result.value));
    }

    for (const ruta of app.pantallas) {
      await cdp.enviar('Runtime.evaluate', { expression: `location.hash = '${ruta}'` });
      await dormir(650);
      const estado = await cdp.enviar('Runtime.evaluate', {
        expression: `JSON.stringify({largo: document.querySelector('#app').innerHTML.length, texto: document.body.innerText.slice(0,120)})`,
        returnByValue: true,
      });
      const datos = JSON.parse(estado.result.value);
      if (datos.largo < 2000) throw new Error(app.id + ' ' + ruta + ': pantalla vacía');

      const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
      const nombre = 'pruebas/visual-' + app.id + '-' + ruta.replace(/[#/]/g, '_') + '.png';
      writeFileSync(nombre, Buffer.from(shot.data, 'base64'));
      console.log('✔ ' + app.id + ' ' + ruta + ' · ' + datos.largo + ' caracteres · ' + nombre);
      console.log('   ' + datos.texto.replace(/\n/g, ' | '));
    }

    if (cdp.errores.length) {
      console.log('✖ ' + app.id + ': errores de consola: ' + cdp.errores.slice(0, 3).join(' | '));
      salida = 1;
    } else {
      console.log('✔ ' + app.id + ': 0 errores de consola');
    }
    cdp.cerrar();
  }
} catch (e) {
  console.error('FALLO VISUAL: ' + e.message);
  salida = 1;
} finally {
  chrome.kill();
  await dormir(400);
  try { rmSync(perfil, { recursive: true, force: true }); } catch (e) { /* temporal */ }
}

process.exit(salida);
