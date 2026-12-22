// Genera `costear-comercial.html` a partir del motor de `costear.html`.
//
// El producto se vende por módulos y comparte un solo motor auditado. Este
// script sustituye únicamente dos regiones del archivo maestro:
//
//   1. `PERFIL`      → roles, menú, módulos contratados y textos de la edición.
//   2. `semillaPerfil`→ datos de demostración del giro comercial.
//
// El resto (dominio, reglas, vistas, exportación, seguridad) es el mismo código
// ya auditado. Por eso corregir una regla en costear.html la corrige en las dos
// ediciones al volver a generar.
//
// Ejecutar:  node herramientas/generar-comercial.mjs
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

const perfil = leer('perfiles/perfil-comercial.js').trimEnd();
const semilla = leer('perfiles/semilla-comercial.js').trimEnd();

const MARCA_PERFIL_INI = '// >>> PERFIL:INICIO';
const MARCA_PERFIL_FIN = '// <<< PERFIL:FIN';
const MARCA_SEMILLA_INI = '// >>> SEMILLA:INICIO';
const MARCA_SEMILLA_FIN = '// <<< SEMILLA:FIN';

const rPerfil = region(maestro, MARCA_PERFIL_INI, MARCA_PERFIL_FIN, perfil, 'PERFIL');
const rSemilla = region(maestro, MARCA_SEMILLA_INI, MARCA_SEMILLA_FIN, semilla, 'SEMILLA');

if (!perfil.includes("edicion: 'comercial'")) throw new Error('El perfil comercial no declara su edición');
if (!semilla.includes('Comercial Los Andes')) throw new Error('La semilla comercial no parece comercial');

let salida = maestro
  .replace(rPerfil.reemplazado, MARCA_PERFIL_INI + '\n' + perfil + '\n  ' + MARCA_PERFIL_FIN)
  .replace(rSemilla.reemplazado, MARCA_SEMILLA_INI + '\n' + semilla + '\n  ' + MARCA_SEMILLA_FIN);

// Identidad del archivo: título y aviso de autoría.
salida = salida.replace(
  '<title>Costear · Centro de Control (auditable)</title>',
  '<title>Costear Comercial · Ventas, inventario y caja</title>',
);
salida = salida.replace(
  'Software de gestión para distribuidoras. Autor: Alejandro Carnevali.',
  'Software de gestión para empresas comerciales. Autor: Alejandro Carnevali.',
);

// El maestro es la fuente; este archivo no se edita a mano.
salida = salida.replace(
  '<!doctype html>\n',
  '<!doctype html>\n<!-- Archivo generado por herramientas/generar-comercial.mjs a partir de costear.html.\n' +
  '     No editar a mano: los cambios se pierden al regenerar. -->\n',
);

// Puertas de calidad antes de publicar.
if (salida.includes('Distribuidora El Trigal')) throw new Error('Quedó la empresa de la edición distribución');
if (!salida.includes('Comercial Los Andes, C.A.')) throw new Error('Falta la empresa comercial');
if (salida.includes(MARCA_PERFIL_INI + '\n  const PERFIL')) throw new Error('Perfil duplicado');

const bloque = /<script>([\s\S]*?)<\/script>/.exec(salida);
if (!bloque) throw new Error('El archivo generado no tiene <script>');
new vm.Script(bloque[1], { filename: 'costear-comercial.html' });

writeFileSync(join(RAIZ, 'costear-comercial.html'), salida, 'utf8');

const kb = Math.round(salida.length / 1024);
console.log('costear-comercial.html generado · ' + kb + ' KB · sintaxis válida');
