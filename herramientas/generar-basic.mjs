// Genera `costear-basic.html` a partir del motor de `costear.html`.
//
// La edición Basic comparte el mismo motor auditado; solo cambia el PERFIL
// (roles, menú, módulos contratados y textos) y la semilla de demostración.
//
// Ejecutar:  node herramientas/generar-basic.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const aqui = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(aqui, '..');

const leer = (rel) => readFileSync(join(RAIZ, rel), 'utf8');

const maestro = leer('costear.html');

function region(texto, inicio, fin, contenido, etiqueta) {
  const a = texto.indexOf(inicio);
  const b = texto.indexOf(fin, a + inicio.length);
  if (a < 0 || b < 0) throw new Error('No se encontró la región ' + etiqueta + ' en costear.html');
  return {
    antes: texto.slice(0, a + inicio.length),
    despues: texto.slice(b),
    reemplazado: texto.slice(a, b + fin.length),
  };
}

const perfil = leer('perfiles/perfil-basic.js').trimEnd();
const semilla = leer('perfiles/semilla-basic.js').trimEnd();

const MARCA_PERFIL_INI = '// >>> PERFIL:INICIO';
const MARCA_PERFIL_FIN = '// <<< PERFIL:FIN';
const MARCA_SEMILLA_INI = '// >>> SEMILLA:INICIO';
const MARCA_SEMILLA_FIN = '// <<< SEMILLA:FIN';

const rPerfil = region(maestro, MARCA_PERFIL_INI, MARCA_PERFIL_FIN, perfil, 'PERFIL');
const rSemilla = region(maestro, MARCA_SEMILLA_INI, MARCA_SEMILLA_FIN, semilla, 'SEMILLA');

if (!perfil.includes("edicion: 'basic'")) throw new Error('El perfil Basic no declara su edición');
if (!semilla.includes('Comercial Los Andes')) throw new Error('La semilla Basic no parece Basic');

let salida = maestro
  .replace(rPerfil.reemplazado, MARCA_PERFIL_INI + '\n' + perfil + '\n  ' + MARCA_PERFIL_FIN)
  .replace(rSemilla.reemplazado, MARCA_SEMILLA_INI + '\n' + semilla + '\n  ' + MARCA_SEMILLA_FIN);

// Identidad del archivo: título y aviso de autoría.
salida = salida.replace(
  '<title>Costear · Centro de Control (auditable)</title>',
  '<title>Costear Basic · Ventas, inventario y caja</title>',
);
salida = salida.replace(
  'Software de gestión para distribuidoras. Autor: Alejandro Carnevali.',
  'Software de gestión para empresas que venden, compran y cobran. Autor: Alejandro Carnevali.',
);

// El maestro es la fuente; este archivo no se edita a mano.
salida = salida.replace(
  '<!doctype html>\n',
  '<!doctype html>\n<!-- Archivo generado por herramientas/generar-basic.mjs a partir de costear.html.\n' +
  '     No editar a mano: los cambios se pierden al regenerar. -->\n',
);

// Puertas de calidad antes de publicar.
if (salida.includes('Distribuidora El Trigal')) throw new Error('Quedó la empresa de la edición distribución');
if (!salida.includes('Comercial Los Andes, C.A.')) throw new Error('Falta la empresa Basic');
if (salida.includes(MARCA_PERFIL_INI + '\n  const PERFIL')) throw new Error('Perfil duplicado');

const bloque = /<script>([\s\S]*?)<\/script>/.exec(salida);
if (!bloque) throw new Error('El archivo generado no tiene <script>');
new vm.Script(bloque[1], { filename: 'costear-basic.html' });

writeFileSync(join(RAIZ, 'costear-basic.html'), salida, 'utf8');

const kb = Math.round(salida.length / 1024);
console.log('costear-basic.html generado · ' + kb + ' KB · sintaxis válida');
