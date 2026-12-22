// Añade el elemento Duration al Info de un WebM de MediaRecorder.
// Uso: node fix-webm.mjs entrada.webm salida.webm segundos
import { readFileSync, writeFileSync } from 'node:fs';

const [, , entrada, salida, segundosArg] = process.argv;
if (!entrada || !salida || !segundosArg) {
  console.error('Uso: node fix-webm.mjs entrada.webm salida.webm segundos');
  process.exit(2);
}
const buf = readFileSync(entrada);
const segundos = Number(segundosArg);

function longitudVint(b) {
  for (let i = 0; i < 8; i++) if (b & (0x80 >> i)) return i + 1;
  return 0;
}
function leerVint(b, pos, quitarMarca) {
  const len = longitudVint(b[pos]);
  if (!len) throw new Error('VINT inválido en ' + pos);
  let valor = quitarMarca ? (b[pos] & (0xff >> len)) : b[pos];
  let todoUno = (b[pos] & (0xff >> len)) === (0xff >> len);
  for (let i = 1; i < len; i++) {
    valor = valor * 256 + b[pos + i];
    if (b[pos + i] !== 0xff) todoUno = false;
  }
  return { valor, len, desconocido: quitarMarca && todoUno };
}
function idEn(b, pos) {
  const v = leerVint(b, pos, false);
  return { id: v.valor, len: v.len };
}
function tamEn(b, pos) {
  const v = leerVint(b, pos, true);
  return { tam: v.valor, len: v.len, desconocido: v.desconocido };
}
function escribirTam(valor, len) {
  const out = Buffer.alloc(len);
  let v = valor;
  for (let i = len - 1; i >= 0; i--) { out[i] = v & 0xff; v = Math.floor(v / 256); }
  out[0] |= 0x80 >> (len - 1);
  return out;
}

// Segmento.
let pos = 0;
let segmentoDatos = -1;
while (pos < buf.length) {
  const { id, len: li } = idEn(buf, pos);
  const { tam, len: lt } = tamEn(buf, pos + li);
  const datos = pos + li + lt;
  if (id === 0x18538067) { segmentoDatos = datos; break; }
  if (tam <= 0) break;
  pos = datos + tam;
}
if (segmentoDatos < 0) throw new Error('No se encontró el Segment');

// Hijos del segmento hasta Info.
pos = segmentoDatos;
let info = null;
while (pos < buf.length) {
  const { id, len: li } = idEn(buf, pos);
  const { tam, len: lt, desconocido } = tamEn(buf, pos + li);
  const datos = pos + li + lt;
  if (id === 0x1549a966) { info = { pos, li, lt, datos, tam }; break; }
  if (desconocido || tam <= 0) break;
  pos = datos + tam;
}
if (!info) throw new Error('No se encontró Info');
if (info.tam + 11 > 126 || info.lt !== 1) {
  throw new Error('Info no cabe en un VINT de 1 byte: ' + info.tam + ' / ' + info.lt);
}

// TimecodeScale dentro de Info.
pos = info.datos;
let finTimecode = -1;
while (pos < info.datos + info.tam) {
  const { id, len: li } = idEn(buf, pos);
  const { tam, len: lt } = tamEn(buf, pos + li);
  const datos = pos + li + lt;
  if (id === 0x2ad7b1) { finTimecode = datos + tam; break; }
  if (tam <= 0) break;
  pos = datos + tam;
}
if (finTimecode < 0) throw new Error('No se encontró TimecodeScale');

const insercion = finTimecode;
const nuevoTamInfo = info.tam + 11;
const salidaBuf = Buffer.alloc(buf.length + 11);
buf.copy(salidaBuf, 0, 0, insercion);
// Duration: ID 0x4489, tamaño 8, float64 big-endian.
salidaBuf[insercion] = 0x44;
salidaBuf[insercion + 1] = 0x89;
salidaBuf[insercion + 2] = 0x88;
salidaBuf.writeDoubleBE(segundos, insercion + 3);
buf.copy(salidaBuf, insercion + 11, insercion);

// Actualizar el tamaño de Info (misma longitud de VINT).
const tamNuevo = escribirTam(nuevoTamInfo, info.lt);
tamNuevo.copy(salidaBuf, info.pos + info.li);

writeFileSync(salida, salidaBuf);
console.log('Escrito', salida, salidaBuf.length, 'bytes · Info', info.tam, '→', nuevoTamInfo, '· duración', segundos);
