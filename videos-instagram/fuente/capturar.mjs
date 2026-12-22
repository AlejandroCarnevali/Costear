// Captura las pantallas actuales de Costear para los reels de Instagram.
// Usa datos de ejemplo (recetas base/producto final, nómina y precios sugeridos)
// y guarda capturas 1600x1200 @2x en fuente/capturas.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PUERTO = 9361;
const PERFIL = mkdtempSync(join(tmpdir(), 'costear-capturas-'));
const DORMIR = (ms) => new Promise((r) => setTimeout(r, ms));
const AQUI = process.cwd();
const SALIDA = join(AQUI, 'capturas');
mkdirSync(SALIDA, { recursive: true });

async function esperarJson(url, intentos = 80) {
  for (let i = 0; i < intentos; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) {}
    await DORMIR(150);
  }
  throw new Error('CDP no respondió en ' + url);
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
        errores.push('console: ' + msg.params.args.map((a) => a.value || a.description || '').join(' '));
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        errores.push('exc: ' + ((msg.params.exceptionDetails.exception || {}).description || 'excepción'));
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

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--allow-file-access-from-files', '--hide-scrollbars',
  '--window-size=1600,1200', '--remote-debugging-port=' + PUERTO,
  '--user-data-dir=' + PERFIL, 'about:blank',
], { stdio: 'ignore' });

try {
  await esperarJson('http://127.0.0.1:' + PUERTO + '/json/version');
  const destinos = await esperarJson('http://127.0.0.1:' + PUERTO + '/json');
  const pagina = destinos.find((d) => d.type === 'page');
  if (!pagina) throw new Error('No hay pestaña de Chrome');
  const cdp = await conectar(pagina.webSocketDebuggerUrl);
  await cdp.enviar('Runtime.enable'); await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setDeviceMetricsOverride', {
    width: 1600, height: 1200, deviceScaleFactor: 2, mobile: false,
  });
  await cdp.enviar('Page.navigate', { url: 'file:///' + join(AQUI, '..', '..', 'costear.html').replace(/\\/g, '/') });
  await DORMIR(1100);
  const alta = await cdp.enviar('Runtime.evaluate', {
    expression: `JSON.stringify(Costear.registrarCuenta({nombre:'Alejandro',email:'reels@costear.test',clave:'reels1234',confirmar:'reels1234',pregunta:'Empresa',respuesta:'Costear'}))`,
    returnByValue: true,
  });
  console.log('cuenta', alta.result.value);

  const setup = await cdp.enviar('Runtime.evaluate', {
    expression: `JSON.stringify((()=>{
      const C = Costear;
      C.entrarSistema({ email: 'reels@costear.test', clave: 'reels1234' });
      // Ocultar el asistente flotante para capturas limpias.
      const st = document.createElement('style');
      st.textContent = '.asistente-fab{display:none!important}.banner{display:none!important}';
      document.head.appendChild(st);
      const A = C.Acciones;
      const Q = C.Consultas;
      const demo = [
        { producto_id: 6, rendimiento: 10, minutos_mano_obra: 30, tarifa_hora_cents: 600, merma_pct: 1, notas: 'Tueste y envasado del café', items: [{ insumo_id: 1, cantidad_milesimas: 2500000 }, { insumo_id: 2, cantidad_milesimas: 10000 }, { insumo_id: 3, cantidad_milesimas: 10000 }] },
        { producto_id: 11, rendimiento: 12, minutos_mano_obra: 45, tarifa_hora_cents: 600, merma_pct: 1, notas: 'Mezcla y envasado de mayonesa', items: [{ insumo_id: 4, cantidad_milesimas: 4000000 }, { insumo_id: 5, cantidad_milesimas: 600000 }, { insumo_id: 6, cantidad_milesimas: 12000 }] },
        { producto_id: 13, rendimiento: 20, minutos_mano_obra: 20, tarifa_hora_cents: 600, merma_pct: 0, notas: 'Envasado de detergente', items: [{ insumo_id: 7, cantidad_milesimas: 20000000 }, { insumo_id: 8, cantidad_milesimas: 20000 }] },
      ];
      demo.forEach((r) => A.guardarReceta({ producto_id: r.producto_id, rendimiento: r.rendimiento, minutos_mano_obra: r.minutos_mano_obra, tarifa_hora_cents: r.tarifa_hora_cents, cif_extra_cents: 0, merma_pct: r.merma_pct, notas: r.notas, items: r.items }));
      const rbase = A.guardarReceta({ producto_id: 7, rendimiento: 10, minutos_mano_obra: 30, tarifa_hora_cents: 600, cif_extra_cents: 0, merma_pct: 0, notas: 'Producto base para otras recetas', items: [{ insumo_id: 1, cantidad_milesimas: 1000000 }] });
      const pbase = A.crearProduccion({ producto_id: 7, lotes: 1, lote: 'L-BASE', terminar: true });
      const rfinal = A.guardarReceta({ producto_id: 8, rendimiento: 5, minutos_mano_obra: 20, tarifa_hora_cents: 600, cif_extra_cents: 100, merma_pct: 0, notas: 'Receta con producto base', items: [{ tipo: 'base', producto_id: 7, cantidad_milesimas: 2000 }, { insumo_id: 1, cantidad_milesimas: 500000 }] });
      const pfinal = A.crearProduccion({ producto_id: 8, lotes: 1, lote: 'L-FINAL', terminar: true });
      const nomina = A.generarNomina('2026-12');
      // Precios de ejemplo: alrededor del precio sugerido, con márgenes variados y positivos.
      const factores = { 6: 1.00, 7: 1.04, 8: 0.94, 11: 0.98, 13: 1.06 };
      const precios = {};
      Object.keys(factores).forEach(function (id) {
        const n = Number(id);
        const p = Q.productoDe(n);
        const c = Q.calcularReceta(Q.recetaDeProducto(n));
        const precio = Math.max(1, Math.round((c.sugerido || 0) * factores[n]));
        const res = A.actualizarProducto(n, {
          nombre: p.nombre, sku: p.sku, categoria: p.categoria, marca: p.marca, unidad: p.unidad,
          costo_cents: p.costo_cents, precio_cents: precio, factor_pct: p.factor_pct,
          proveedor_id: p.proveedor_id, stock_min: p.stock_min,
        });
        precios[n] = { ok: res.ok, error: res.error || '', precio, sugerido: c.sugerido };
      });
      return { rbase, pbase, rfinal, pfinal, nomina, precios, recetas: (C.estado && C.estado.recetas ? C.estado.recetas.length : 'sin-estado') };
    })())`,
    returnByValue: true,
  });
  console.log('setup', setup.result.value);
  writeFileSync(join(SALIDA, 'datos.json'), setup.result.value, 'utf8');

  const navegar = async (hash) => {
    await cdp.enviar('Runtime.evaluate', { expression: `window.scrollTo(0,0); location.hash='${hash}'; window.dispatchEvent(new Event('hashchange'));` });
    await DORMIR(800);
  };
  const capturar = async (nombre) => {
    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png', fromSurface: true });
    writeFileSync(join(SALIDA, nombre + '.png'), Buffer.from(shot.data, 'base64'));
    const info = await cdp.enviar('Runtime.evaluate', { expression: `JSON.stringify({hash: location.hash, scrollY: window.scrollY, scrollHeight: document.documentElement.scrollHeight, titulo: (document.querySelector('h1,h2') || {}).textContent || ''})`, returnByValue: true });
    console.log('captura', nombre, info.result.value);
  };

  await navegar('#/');
  await capturar('panel');

  await navegar('#/costos');
  await capturar('costeo');

  await navegar('#/recetas/8');
  await capturar('receta');

  // Producción final: se lee del estado para no depender del id de la respuesta.
  const pid = await cdp.enviar('Runtime.evaluate', {
    expression: `JSON.stringify((Costear.Consultas.produccionDe ? Costear.Consultas.produccionDe(4) : null) || (Costear.Consultas.producciones || []).slice(-1)[0] || {})`,
    returnByValue: true,
  });
  let prodId = 4;
  try { const p = JSON.parse(pid.result.value); prodId = p.id || 4; } catch (e) { /* queda 4 */ }
  console.log('produccion-id', prodId);

  await navegar('#/produccion/' + prodId);
  await capturar('produccion');

  await navegar('#/inventarios?clase=materia_prima');
  await capturar('inventario');

  await cdp.enviar('Runtime.evaluate', { expression: `(()=>{const h=[...document.querySelectorAll('h2')].find(x=>x.textContent.includes('Productos base disponibles')); if(h){h.scrollIntoView({block:'start'}); window.scrollBy(0,-100);}})()` });
  await DORMIR(500);
  await capturar('inventario-bases');

  await navegar('#/cif');
  await capturar('cif');

  await cdp.enviar('Runtime.evaluate', { expression: `(()=>{const h=[...document.querySelectorAll('h2')].find(x=>x.textContent.includes('Configuración del CIF')); if(h){h.scrollIntoView({block:'start'}); window.scrollBy(0,-100);}})()` });
  await DORMIR(500);
  await capturar('cif-config');

  await navegar('#/inventario');
  await capturar('inventario-mercancia');

  await navegar('#/contabilidad');
  await capturar('contabilidad');

  await navegar('#/gerencia');
  await capturar('gerencia');

  await navegar('#/modulos');
  await capturar('modulos');
  await cdp.enviar('Runtime.evaluate', { expression: `(()=>{const m=document.querySelector('[data-modulo="costos"]'); if(m) m.scrollIntoView({block:'center'});})()` });
  await DORMIR(450);
  await capturar('modulos-costos');

  // Costear Agrícola 2.0: la app es independiente y no pide sesión.
  await cdp.enviar('Page.navigate', { url: 'file:///' + join(AQUI, '..', '..', 'costear-agricola.html').replace(/\\/g, '/') });
  await DORMIR(1200);
  await capturar('agricola');
  await cdp.enviar('Runtime.evaluate', { expression: `window.scrollTo(0, Math.max(0, document.querySelector('.app-shell').offsetTop - 80));` });
  await DORMIR(450);
  await capturar('agricola-menu');
  await cdp.enviar('Runtime.evaluate', { expression: `document.querySelector('.tab-btn[data-tab="siembra"]').click(); window.scrollTo(0, Math.max(0, document.querySelector('.app-shell').offsetTop - 40));` });
  await DORMIR(700);
  await capturar('agricola-siembra');

  const estado = await cdp.enviar('Runtime.evaluate', { expression: `JSON.stringify({costos: (Costear.Consultas.costosConfig ? Costear.Consultas.costosConfig() : null), productos: (Costear.Consultas.productos || []).length})`, returnByValue: true });
  console.log('estado', estado.result.value);
  console.log('errores', JSON.stringify(cdp.errores));
  cdp.cerrar();
} catch (e) {
  console.error('FALLO', e.message);
  process.exitCode = 1;
} finally {
  chrome.kill();
  await DORMIR(500);
  try { rmSync(PERFIL, { recursive: true, force: true }); } catch (e) {}
}
