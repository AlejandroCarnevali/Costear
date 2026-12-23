// Prueba de integracion del modo empresa en linea.
// Usa la API real de api/nube.mjs con un archivo libSQL temporal y simula dos
// navegadores distintos ejecutando costear.html en contextos VM separados.

import { readFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import vm from 'node:vm';

const RAIZ = join(import.meta.dirname, '..');
const html = readFileSync(join(RAIZ, 'costear.html'), 'utf8');
const script = /<script>([\s\S]*?)<\/script>/.exec(html);
if (!script) throw new Error('No se encontro el script de costear.html');
const appScript = script[1];

const dir = mkdtempSync(join(tmpdir(), 'costear-nube-'));
const dbFile = join(dir, 'nube.db').replace(/\\/g, '/');
process.env.TURSO_DATABASE_URL = 'file:' + dbFile;
delete process.env.TURSO_AUTH_TOKEN;

const { default: handler } = await import(pathToFileURL(join(RAIZ, 'api', 'nube.mjs')).href);
const servidor = createServer((req, res) => handler(req, res));
await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
const puerto = servidor.address().port;
const apiUrl = `http://127.0.0.1:${puerto}/api/nube`;

function crearApp(entradasIniciales) {
  const memoria = new Map(entradasIniciales || []);
  const sandbox = {
    console,
    TextEncoder,
    TextDecoder,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    fetch: (url, opciones) => fetch(url === '/api/nube' ? apiUrl : url, opciones),
    document: {
      getElementById: () => null,
      addEventListener: () => {},
      querySelectorAll: () => [],
    },
    window: {
      addEventListener: () => {},
      scrollTo: () => {},
      scrollY: 0,
      confirm: () => true,
      alert: () => {},
    },
    localStorage: {
      getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
      setItem: (k, v) => { memoria.set(k, String(v)); },
      removeItem: (k) => { memoria.delete(k); },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(appScript, sandbox, { filename: 'costear.html' });
  return { Costear: sandbox.Costear, memoria };
}

async function llamarApi(cuerpo, token) {
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(cuerpo),
  });
  return { status: res.status, datos: await res.json() };
}

let fallos = 0;
let pasos = 0;
function afirmar(condicion, mensaje) {
  pasos += 1;
  if (!condicion) {
    fallos += 1;
    console.error('FALLO:', mensaje);
  }
}

try {
  const admin = crearApp();
  const A = admin.Costear;

  const registro = A.registrarCuenta({
    nombre: 'Administrador Prueba',
    email: 'racarnevalig@gmail.com',
    clave: 'claveAdmin1',
    confirmar: 'claveAdmin1',
    plan: 'empresa',
    pregunta: 'Pregunta de prueba',
    respuesta: 'Respuesta de prueba',
  });
  afirmar(registro && registro.ok, 'el administrador debe registrarse');

  const campos = A.datosFormulario({
    querySelectorAll: function () {
      return [
        { name: 'nombre', type: 'text', value: 'Ana', checked: false },
        { name: 'master', type: 'checkbox', value: '1', checked: false },
        { name: 'recordar', type: 'checkbox', value: '1', checked: true },
        { name: 'radio', type: 'radio', value: 'a', checked: false },
        { name: 'radio', type: 'radio', value: 'b', checked: true },
      ];
    },
  });
  afirmar(campos.nombre === 'Ana', 'los campos de texto deben leerse');
  afirmar(campos.master === undefined, 'un checkbox desmarcado no debe viajar como activo');
  afirmar(campos.recordar === '1', 'un checkbox marcado debe viajar con su valor');
  afirmar(campos.radio === 'b', 'solo el radio marcado debe viajar');

  const alta = A.crearUsuarioAdmin({
    nombre: 'Empleado Prueba',
    email: 'empleado@prueba.local',
    clave: 'claveEmp1',
    confirmar: 'claveEmp1',
    rol: 'vendedor',
    master: campos.master,
  });
  afirmar(alta && alta.ok, 'el administrador debe crear el usuario empleado');
  const cuentaEmpleado = A.estado.accesos.find(function (c) { return c.email === 'empleado@prueba.local'; });
  afirmar(cuentaEmpleado && !cuentaEmpleado.master, 'un usuario con el checkbox desmarcado no debe quedar master');
  A.estado.marcaNube = 'compartida-123';

  const vista = A.Vistas.entrar(new URLSearchParams('empleado=1'));
  afirmar(vista.includes('data-form="nube-entrar"'), 'la vista de empleado debe incluir el formulario en linea');
  afirmar(html.includes('data-accion="nube-publicar"'), 'la vista de usuarios debe incluir el boton de publicar');
  afirmar(A.Nube && typeof A.Nube.publicar === 'function', 'el objeto Nube debe estar exportado');

  const publicada = await A.Nube.publicar();
  afirmar(publicada && publicada.ok, 'la empresa debe publicarse en linea: ' + (publicada && publicada.error));
  const codigo = publicada && publicada.codigo;
  afirmar(Boolean(codigo) && codigo.length === 10, 'debe devolverse un codigo de empresa');

  A.estado.marcaAuto = 'auto-999';
  A.setRol('admin');
  await new Promise((resolve) => setTimeout(resolve, 2000));

  const empleado = crearApp();
  const E = empleado.Costear;
  const entrada = await E.Nube.entrar({
    empresa: codigo,
    email: 'empleado@prueba.local',
    clave: 'claveEmp1',
  });
  afirmar(entrada && entrada.ok, 'el empleado debe entrar con el codigo: ' + (entrada && entrada.error));
  afirmar(E.estado.sesion && E.estado.sesion.cuenta_id, 'el empleado debe tener sesion local');
  afirmar(E.estado.rol === 'vendedor', 'el rol del empleado debe ser vendedor');
  afirmar(E.estado.marcaNube === 'compartida-123', 'el empleado debe recibir los datos compartidos');
  afirmar(E.estado.marcaAuto === 'auto-999', 'los cambios del administrador deben sincronizarse automaticamente');
  afirmar((E.estado.accesos || []).some((c) => c.email === 'racarnevalig@gmail.com'), 'el empleado debe ver la cuenta administradora');
  afirmar(E.Nube.activo() && E.Nube.activo().codigo === codigo, 'la sesion en linea debe quedar activa');

  const recarga = crearApp(empleado.memoria);
  const R = recarga.Costear;
  await R.Nube.iniciar();
  afirmar(R.estado.marcaNube === 'compartida-123', 'al recargar debe mantenerse el estado remoto');
  afirmar(R.estado.sesion && R.estado.sesion.cuenta_id, 'al recargar debe conservarse la sesion local');
  afirmar(R.Nube.activo() && R.Nube.activo().codigo === codigo, 'al recargar debe reconectarse la empresa');

  const malLogin = await llamarApi({ accion: 'entrar', codigo, email: 'empleado@prueba.local', clave: 'incorrecta' });
  afirmar(malLogin.status === 401, 'una clave incorrecta debe rechazarse');

  const loginApi = await llamarApi({ accion: 'entrar', codigo, email: 'empleado@prueba.local', clave: 'claveEmp1' });
  afirmar(loginApi.status === 200 && loginApi.datos.token, 'la API debe entregar un token de sesion');
  const token = loginApi.datos.token;
  const estadoApi = await llamarApi({ accion: 'estado', codigo }, token);
  afirmar(estadoApi.status === 200, 'la API debe entregar el estado con un token valido');
  const primera = await llamarApi({
    accion: 'guardar', codigo, version: estadoApi.datos.version, estado: estadoApi.datos.estado,
  }, token);
  afirmar(primera.status === 200 && primera.datos.version === estadoApi.datos.version + 1,
    'la API debe guardar una version nueva');
  const repetida = await llamarApi({
    accion: 'guardar', codigo, version: estadoApi.datos.version, estado: estadoApi.datos.estado,
  }, token);
  afirmar(repetida.status === 409 && repetida.datos.conflicto, 'una version vieja debe devolver conflicto');

  console.log(`${pasos - fallos}/${pasos} comprobaciones en verde`);
} catch (err) {
  fallos += 1;
  console.error(err && err.stack ? err.stack : err);
} finally {
  await new Promise((resolve) => servidor.close(resolve));
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* el archivo puede seguir abierto */ }
  process.exit(fallos ? 1 : 0);
}
