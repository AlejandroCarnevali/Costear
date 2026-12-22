// Costear — credenciales y control de intentos de acceso.
import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

const ITERACIONES = 120000;
const LARGO_CLAVE = 32;

export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = pbkdf2Sync(String(password), salt, ITERACIONES, LARGO_CLAVE, 'sha256').toString('hex');
  return `pbkdf2$${ITERACIONES}$${salt}$${hash}`;
}

export function verificarPassword(password, almacenado) {
  const partes = String(almacenado || '').split('$');
  if (partes.length !== 4 || partes[0] !== 'pbkdf2') return false;
  const [, iter, salt, esperado] = partes;
  const iteraciones = Number(iter);
  if (!Number.isInteger(iteraciones) || iteraciones <= 0) return false;
  const calculado = pbkdf2Sync(String(password), salt, iteraciones, LARGO_CLAVE, 'sha256');
  const objetivo = Buffer.from(esperado, 'hex');
  if (objetivo.length !== calculado.length) return false;
  return timingSafeEqual(calculado, objetivo);
}

/** Valida una clave nueva antes de guardarla. */
export function validarClave(password) {
  const clave = String(password || '');
  if (clave.length < 8) return 'La contraseña debe tener al menos 8 caracteres';
  if (!/[0-9]/.test(clave)) return 'La contraseña debe incluir al menos un número';
  return null;
}

/**
 * Límite de intentos por identificador (correo o IP).
 * Ventana deslizante en memoria: reiniciar el proceso lo limpia, y eso es aceptable
 * para un despliegue de una sola instancia; en clúster esto debe ir a la base.
 */
const intentos = new Map();
const MAX_INTENTOS = 8;
const VENTANA_MS = 5 * 60 * 1000;

export function registrarIntento(clave) {
  const ahora = Date.now();
  const previos = (intentos.get(clave) || []).filter((t) => ahora - t < VENTANA_MS);
  previos.push(ahora);
  intentos.set(clave, previos);
  if (intentos.size > 5000) {
    for (const [k, v] of intentos) {
      if (!v.some((t) => ahora - t < VENTANA_MS)) intentos.delete(k);
    }
  }
  return previos.length;
}

export function bloqueado(clave) {
  const ahora = Date.now();
  const previos = (intentos.get(clave) || []).filter((t) => ahora - t < VENTANA_MS);
  intentos.set(clave, previos);
  return previos.length >= MAX_INTENTOS;
}

export function limpiarIntentos(clave) {
  intentos.delete(clave);
}

export function minutosDeBloqueo() {
  return Math.ceil(VENTANA_MS / 60000);
}
