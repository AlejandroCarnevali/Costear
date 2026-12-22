// Ejecuta todas las puertas de calidad del proyecto en una sola pasada.
// No sustituye a las auditorías: las llama y resume su resultado.
//
// Ejecutar desde costear/:  node auditoria/auditar-todo.mjs
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const COSTEAR = join(aqui, '..');
const RAIZ = join(COSTEAR, '..');
const NODE = process.execPath;

const pasos = [
  { nombre: 'Costear · maestro', cwd: COSTEAR, args: ['auditoria/auditar-costear.mjs'] },
  { nombre: 'Costear · edición comercial', cwd: COSTEAR, args: ['auditoria/auditar-costear-comercial.mjs'] },
  { nombre: 'Costear · edición Basic', cwd: COSTEAR, args: ['auditoria/auditar-costear-basic.mjs'] },
  { nombre: 'Costear · Agrícola', cwd: COSTEAR, args: ['auditoria/auditar-costear-agricola.mjs'] },
  { nombre: 'Costear · API de tasas', cwd: COSTEAR, args: ['auditoria/auditar-api-tasas.mjs'] },
  { nombre: 'Costear · 3D', cwd: join(RAIZ, 'costear-completo-3d'), args: ['auditoria/auditar-costear-3d.mjs'] },
  { nombre: 'Costear · landing', cwd: COSTEAR, args: ['auditoria/auditar-landing.mjs'] },
  { nombre: 'Costear · backend', cwd: COSTEAR, args: ['tests/audit.test.mjs'] },
  { nombre: 'Costear · integración de pagos', cwd: COSTEAR, args: ['pruebas/integracion-pagos.mjs'] },
  { nombre: 'Predictor · construir', cwd: join(RAIZ, 'predictor'), args: ['build.mjs'] },
  { nombre: 'Predictor · panel', cwd: join(RAIZ, 'predictor'), args: ['auditoria/auditar-predictor.mjs'] },
  { nombre: 'Predictor · páginas', cwd: join(RAIZ, 'predictor'), args: ['auditoria/auditar-paginas.mjs'] },
  { nombre: 'REME · construir', cwd: join(RAIZ, 'reme'), args: ['construir.mjs'] },
  { nombre: 'REME · sistema', cwd: join(RAIZ, 'reme'), args: ['auditoria/auditar-reme.mjs'] },
  { nombre: 'REME · landing', cwd: join(RAIZ, 'reme'), args: ['auditoria/auditar-landing.mjs'] },
];

const resultados = [];
for (const paso of pasos) {
  // stdio heredado: el sandbox de Windows no permite capturar la salida de un
  // proceso hijo por tubería. La auditoría escribe directo en la consola.
  const r = spawnSync(NODE, paso.args, { cwd: paso.cwd, stdio: 'inherit' });
  resultados.push({ nombre: paso.nombre, ok: r.status === 0 });
  console.log((r.status === 0 ? '✔ ' : '✖ ') + paso.nombre);
}

const fallos = resultados.filter((r) => !r.ok).length;
const ancho = 62;
console.log('\n' + '─'.repeat(ancho));
console.log(fallos === 0
  ? '  TODO EN VERDE · ' + resultados.length + ' comprobaciones'
  : '  ' + fallos + ' comprobación(es) en rojo');
console.log('─'.repeat(ancho) + '\n');

process.exit(fallos === 0 ? 0 : 1);
