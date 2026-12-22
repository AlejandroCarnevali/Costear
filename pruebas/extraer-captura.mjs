import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const origen = process.argv[2];
const destino = process.argv[3];
if (!origen || !destino) {
  console.error('uso: node extraer-captura.mjs <archivo> <png>');
  process.exit(2);
}
if (!existsSync(origen)) throw new Error('no existe ' + origen);

const texto = readFileSync(origen, 'utf8');
const marca = '"data_base64":"';
const i = texto.indexOf(marca);
if (i < 0) throw new Error('no hay captura en el archivo');
const inicio = i + marca.length;
let fin = inicio;
while (fin < texto.length && texto[fin] !== '"') fin += 1;
const base64 = texto.slice(inicio, fin);
const bytes = Buffer.from(base64, 'base64');
if (bytes.length < 5000) throw new Error('captura demasiado pequeña: ' + bytes.length);
writeFileSync(destino, bytes);
console.log('captura escrita: ' + destino + ' · ' + Math.round(bytes.length / 1024) + ' KB');
