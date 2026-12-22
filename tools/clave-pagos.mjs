// Crea una clave de API para que la aplicación de un solo archivo pueda usar el
// servidor de pagos. La clave se muestra UNA sola vez.
//
// Uso:
//   node tools/clave-pagos.mjs --empresa 1 --nombre "Timón HTML"
import { openDb } from '../src/db.js';
import { crearClaveApi, configPagos } from '../src/pagos.js';

const args = process.argv.slice(2);
const valor = (nombre, porDefecto) => {
  const i = args.indexOf('--' + nombre);
  return i >= 0 && args[i + 1] ? args[i + 1] : porDefecto;
};

const empresaId = Number(valor('empresa', '1'));
const nombre = valor('nombre', 'Timón HTML');
const db = openDb();

const empresa = db.prepare('SELECT id, nombre FROM empresas WHERE id = ?').get(empresaId);
if (!empresa) {
  console.error('No existe la empresa ' + empresaId + '. Ejecute primero: node src/seed.js --reset');
  process.exit(1);
}

const { id, clave } = crearClaveApi(db, empresaId, null, nombre);
db.close();

console.log('\nClave de API creada para ' + empresa.nombre + ' (empresa ' + empresaId + ')\n');
console.log('  ' + clave + '\n');
console.log('  id: ' + id + ' · modo: ' + configPagos().modo);
console.log('\nPéguela en Timón → Suscripción y pagos → Pasarela de pagos → Clave de API.');
console.log('Guárdela ahora: no se vuelve a mostrar.\n');
