// Genera estados de demostración ya autenticados para la verificación visual.
// No se usa en producción: solo produce JSON que la prueba carga en localStorage.
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

function estadoDe(archivo, email) {
  const html = readFileSync(archivo, 'utf8');
  const bloque = /<script>([\s\S]*?)<\/script>/.exec(html);
  const memoria = new Map();
  const sandbox = {
    console, TextEncoder, TextDecoder, setTimeout, clearTimeout,
    document: { getElementById: () => null, addEventListener: () => {}, querySelectorAll: () => [] },
    window: { addEventListener: () => {}, scrollTo: () => {}, scrollY: 0, confirm: () => true },
    localStorage: {
      getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
      setItem: (k, v) => memoria.set(k, String(v)),
      removeItem: (k) => memoria.delete(k),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(bloque[1], sandbox, { filename: archivo });
  const r = sandbox.Costear.registrarCuenta({
    nombre: 'Auditoría Visual', email: email, clave: 'auditar123',
    confirmar: 'auditar123', pregunta: '¿Empresa?', respuesta: 'xx',
  });
  if (!r.ok) throw new Error(archivo + ': ' + r.error);
  // La demostración visual usa el modo de prueba, nunca un cobro real.
  sandbox.Costear.Acciones.guardarConfigPagos({
    proveedor: 'sandbox', endpoint: '', clave_api: '', url_retorno: '', nota: '',
  });
  const estado = JSON.parse(memoria.get('costear.estado.v1'));
  if (!estado.sesion) throw new Error(archivo + ': sin sesión');
  return estado;
}

for (const [app, archivo, email] of [
  ['costear', 'costear.html', 'visual@costear.test'],
  ['comercial', 'costear-comercial.html', 'visual@comercial.test'],
  ['basic', 'costear-basic.html', 'visual@basic.test'],
]) {
  const estado = estadoDe(archivo, email);
  writeFileSync('pruebas/estado-' + app + '.json', JSON.stringify(estado), 'utf8');
  console.log(app + ': estado con sesión · ' + Math.round(JSON.stringify(estado).length / 1024) + ' KB');
}
