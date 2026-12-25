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

  const registro = A.registrarEmpresa({
    empresa: 'Empresa de prueba, C.A.',
    rif: 'J-12345678-9',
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

  // Segunda empresa: registro público, base limpia, plan Básico, master único y
  // cupo de 1 empleado adicional. También comprueba que un empleado no puede
  // escalar cuentas, rol, plan ni licencia en la API.
  const duenoB = crearApp();
  const D = duenoB.Costear;
  const registroB = D.registrarEmpresa({
    empresa: 'Empresa B, C.A.',
    rif: 'J-22222222-2',
    nombre: 'Dueño B',
    email: 'duenoB@prueba.local',
    clave: 'claveDuenoB1',
    confirmar: 'claveDuenoB1',
    plan: 'basico',
    pregunta: 'Pregunta B',
    respuesta: 'Respuesta B',
  });
  afirmar(registroB && registroB.ok, 'la segunda empresa debe registrarse');
  const masterB = D.estado.accesos.filter((c) => c.master);
  afirmar(masterB.length === 1 && masterB[0].email === 'duenob@prueba.local',
    'la empresa nueva debe tener un solo master comprador');
  afirmar(D.estado.productos.length === 0 && D.estado.facturas.length === 0,
    'la empresa nueva debe nacer con datos propios y vacios');

  const empB = D.crearUsuarioAdmin({
    nombre: 'Empleado B', email: 'empleadob@prueba.local',
    clave: 'claveEmpB1', confirmar: 'claveEmpB1', rol: 'vendedor',
  });
  afirmar(empB && empB.ok, 'el master debe agregar el primer empleado');
  const empB2 = D.crearUsuarioAdmin({
    nombre: 'Empleado B2', email: 'empleadob2@prueba.local',
    clave: 'claveEmpB2', confirmar: 'claveEmpB2', rol: 'vendedor',
  });
  afirmar(!empB2.ok && /permite 1 empleado/.test(empB2.error),
    'Básico solo permite 1 empleado activo adicional al master');
  afirmar(!D.cambiarRolUsuario(masterB[0].id, 'vendedor').ok &&
    !D.alternarUsuario(masterB[0].id, false).ok,
    'el master comprador no puede cambiarse de rol ni desactivarse');

  const pubB = await D.Nube.publicar();
  afirmar(pubB && pubB.ok && pubB.codigo && pubB.codigo !== codigo,
    'la segunda empresa debe recibir su propio codigo');
  const codigoB = pubB.codigo;

  const loginEmpB = await llamarApi({
    accion: 'entrar', codigo: codigoB, email: 'empleadob@prueba.local', clave: 'claveEmpB1',
  });
  afirmar(loginEmpB.status === 200 && loginEmpB.datos.token, 'el empleado B debe entrar en su empresa');
  const tokenEmpB = loginEmpB.datos.token;
  const estadoB = await llamarApi({ accion: 'estado', codigo: codigoB }, tokenEmpB);
  const baseB = estadoB.datos.estado;
  const versionB = estadoB.datos.version;

  const escalarMiembro = JSON.parse(JSON.stringify(baseB));
  escalarMiembro.accesos.find((c) => c.email === 'empleadob@prueba.local').master = true;
  const intentoMaster = await llamarApi({
    accion: 'guardar', codigo: codigoB, version: versionB, estado: escalarMiembro,
  }, tokenEmpB);
  afirmar(intentoMaster.status === 403, 'un empleado no puede marcarse master');

  const escalarCuenta = JSON.parse(JSON.stringify(baseB));
  escalarCuenta.accesos.push(Object.assign({}, escalarCuenta.accesos.find((c) =>
    c.email === 'empleadob@prueba.local'), { id: 99, email: 'otro@prueba.local', master: false }));
  const intentoCuenta = await llamarApi({
    accion: 'guardar', codigo: codigoB, version: versionB, estado: escalarCuenta,
  }, tokenEmpB);
  afirmar(intentoCuenta.status === 403, 'un empleado no puede agregar cuentas');

  const escalarPlan = JSON.parse(JSON.stringify(baseB));
  escalarPlan.suscripcion.plan = 'empresa';
  const intentoPlan = await llamarApi({
    accion: 'guardar', codigo: codigoB, version: versionB, estado: escalarPlan,
  }, tokenEmpB);
  afirmar(intentoPlan.status === 403, 'un empleado no puede cambiar el plan');

  const loginMasterB = await llamarApi({
    accion: 'entrar', codigo: codigoB, email: 'duenoB@prueba.local', clave: 'claveDuenoB1',
  });
  afirmar(loginMasterB.status === 200 && loginMasterB.datos.token,
    'el master B debe entrar a su empresa');
  const estadoMasterB = await llamarApi({ accion: 'estado', codigo: codigoB }, loginMasterB.datos.token);
  const excesoB = JSON.parse(JSON.stringify(estadoMasterB.datos.estado));
  excesoB.accesos.push(Object.assign({}, excesoB.accesos.find((c) =>
    c.email === 'empleadob@prueba.local'), { id: 100, email: 'tercero@prueba.local', master: false }));
  const intentoExceso = await llamarApi({
    accion: 'guardar', codigo: codigoB, version: estadoMasterB.datos.version, estado: excesoB,
  }, loginMasterB.datos.token);
  afirmar(intentoExceso.status === 403, 'la API debe rechazar exceder el cupo del plan');

  console.log(`${pasos - fallos}/${pasos} comprobaciones en verde`);
} catch (err) {
  fallos += 1;
  console.error(err && err.stack ? err.stack : err);
} finally {
  await new Promise((resolve) => servidor.close(resolve));
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* el archivo puede seguir abierto */ }
  process.exit(fallos ? 1 : 0);
}
