// Genera `costear-completo-3d/costear-3d.html` y su auditoría a partir de
// `costear.html`. La capa visual 3D (estilo `tema-3d-profundo`) se conserva;
// las mejoras visuales comunes viven en el maestro después de la marca
// `lateral en 4D` y se vuelven a colocar después de la capa 3D para que ganen
// en cascada.
//
// Ejecutar desde costear/:  node herramientas/generar-3d.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const COSTEAR = join(aqui, '..');
const TRES_D = join(COSTEAR, '..', 'costear-completo-3d');

const leer = (ruta) => readFileSync(ruta, 'utf8');
const MARCA = '/* ------------------------------------------------------- lateral en 4D';

const maestro = leer(join(COSTEAR, 'costear.html'));
const actual3d = leer(join(TRES_D, 'costear-3d.html'));

const bloqueMd = maestro.indexOf(MARCA);
const cierreMd = maestro.indexOf('</style>', bloqueMd);
if (bloqueMd < 0 || cierreMd < 0) {
  throw new Error('No se encontró el bloque de mejoras visuales en costear.html');
}
const mejoras = maestro.slice(bloqueMd, cierreMd);

const extra = /<style id="tema-3d-profundo">([\s\S]*?)<\/style>/.exec(actual3d);
if (!extra) throw new Error('No se encontró la capa tema-3d-profundo en costear-3d.html');
let capa3d = extra[1];
const marcaEn3d = capa3d.indexOf(MARCA);
if (marcaEn3d >= 0) capa3d = capa3d.slice(0, marcaEn3d);
capa3d = capa3d.replace(/\s+$/, '');
if (!capa3d.length) throw new Error('La capa 3D quedó vacía');

const titulo = (/<title>([\s\S]*?)<\/title>/.exec(actual3d) || [])[1];
if (!titulo) throw new Error('No se encontró el título de costear-3d.html');

let base = maestro.slice(0, bloqueMd) + maestro.slice(cierreMd);
base = base.replace(/<title>[\s\S]*?<\/title>/, '<title>' + titulo + '</title>');

const cierreBase = base.indexOf('</style>');
if (cierreBase < 0) throw new Error('costear.html no tiene cierre de estilo');
const estilo3d = '<style id="tema-3d-profundo">\n' + capa3d + '\n' + mejoras + '\n</style>';
const salida = base.slice(0, cierreBase + '</style>'.length) + '\n' + estilo3d + base.slice(cierreBase + '</style>'.length);

writeFileSync(join(TRES_D, 'costear-3d.html'), salida, 'utf8');

const auditoria = leer(join(COSTEAR, 'auditoria', 'auditar-costear.mjs'))
  .replaceAll('costear.html', 'costear-3d.html');
writeFileSync(join(TRES_D, 'auditoria', 'auditar-costear-3d.mjs'), auditoria, 'utf8');

console.log('costear-3d.html regenerado · ' + Math.round(salida.length / 1024) + ' KB · auditoría 3D sincronizada');
