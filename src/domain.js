// Costear — reglas de dominio: dinero bimonetario, tasa BCV, antigüedad de cartera.
// Todo importe monetario se guarda como entero en centavos. Nunca se usa coma flotante
// para acumular saldos: la tasa se guarda también en centésimas para que la conversión
// sea aritmética entera y el redondeo sea explícito en un solo lugar.

export const ZONA = 'America/Caracas';

/** Fecha de hoy en la zona de la empresa, formato YYYY-MM-DD. */
export function hoyISO(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  return f.format(d);
}

export function ahoraISO() {
  return new Date().toISOString();
}

/** Suma días a una fecha YYYY-MM-DD sin desfase de zona horaria. */
export function sumarDias(iso, dias) {
  const [y, m, d] = iso.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  base.setUTCDate(base.getUTCDate() + dias);
  return base.toISOString().slice(0, 10);
}

export function diasEntre(desdeISO, hastaISO) {
  const a = Date.UTC(...desdeISO.split('-').map((n, i) => (i === 1 ? Number(n) - 1 : Number(n))));
  const b = Date.UTC(...hastaISO.split('-').map((n, i) => (i === 1 ? Number(n) - 1 : Number(n))));
  return Math.round((b - a) / 86400000);
}

export function mesDe(iso) {
  return iso.slice(0, 7);
}

// ---------------------------------------------------------------- conversión

/** Bolívares (centavos) a partir de dólares (centavos) y tasa en centésimas. */
export function bsDesdeUsd(usdCents, tasaCents) {
  return Math.round((usdCents * tasaCents) / 100);
}

/** Dólares (centavos) a partir de bolívares (centavos) y tasa en centésimas. */
export function usdDesdeBs(bsCents, tasaCents) {
  if (!tasaCents) return 0;
  return Math.round((bsCents * 100) / tasaCents);
}

// ---------------------------------------------------------------- formato

const nf = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('es-VE', { maximumFractionDigits: 0 });

export function fmtUSD(cents, { compacto = false } = {}) {
  const v = (cents || 0) / 100;
  if (compacto && Math.abs(v) >= 1000) {
    return '$' + new Intl.NumberFormat('es-VE', { maximumFractionDigits: 1 }).format(v / 1000) + 'k';
  }
  return '$' + nf.format(v);
}

export function fmtBs(cents, { compacto = false } = {}) {
  const v = (cents || 0) / 100;
  if (compacto && Math.abs(v) >= 1000) {
    return 'Bs ' + new Intl.NumberFormat('es-VE', { maximumFractionDigits: 1 }).format(v / 1000) + 'k';
  }
  return 'Bs ' + nf.format(v);
}

export function fmtTasa(tasaCents) {
  return nf.format((tasaCents || 0) / 100);
}

export function fmtNum(n) {
  return nf0.format(n || 0);
}

export function fmtFecha(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function fmtFechaHora(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return new Intl.DateTimeFormat('es-VE', {
    timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(d);
}

export function fmtMes(isoMes) {
  const [y, m] = isoMes.split('-');
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${meses[Number(m) - 1]} ${y.slice(2)}`;
}

/** Convierte texto escrito por una persona a centavos. Acepta 1.234,56 y 1234.56. */
export function parseMonto(texto) {
  if (typeof texto === 'number') return Math.round(texto * 100);
  let s = String(texto ?? '').trim().replace(/[^\d.,-]/g, '');
  if (!s) return 0;
  const negativo = s.startsWith('-');
  s = s.replace(/-/g, '');
  const tieneComa = s.includes(',');
  const tienePunto = s.includes('.');
  if (tieneComa && tienePunto) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.')
      ? s.replace(/\./g, '').replace(',', '.')
      : s.replace(/,/g, '');
  } else if (tieneComa) {
    s = s.replace(',', '.');
  } else if (tienePunto) {
    const partes = s.split('.');
    const pareceMiles = partes.length > 1 && partes.slice(1).every((p) => p.length === 3);
    if (pareceMiles && partes[0].length <= 3) s = partes.join('');
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) * (negativo ? -1 : 1);
}

// ---------------------------------------------------------------- cartera

export const BUCKETS = [
  { id: 'corriente', etiqueta: 'Por vencer', corto: 'Al día' },
  { id: 'd1_30', etiqueta: '1 a 30 días', corto: '1-30' },
  { id: 'd31_60', etiqueta: '31 a 60 días', corto: '31-60' },
  { id: 'd61_90', etiqueta: '61 a 90 días', corto: '61-90' },
  { id: 'd90', etiqueta: 'Más de 90 días', corto: '+90' },
];

/**
 * Clasifica facturas abiertas por antigüedad de vencimiento.
 * @param {Array<{vencimiento:string, saldo_cents:number}>} facturas
 */
export function antiguedad(facturas, hoy = hoyISO()) {
  const r = { corriente: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90: 0, total: 0, vencido: 0 };
  for (const f of facturas) {
    const saldo = f.saldo_cents || 0;
    if (saldo <= 0) continue;
    const dias = diasEntre(f.vencimiento, hoy);
    let k;
    if (dias <= 0) k = 'corriente';
    else if (dias <= 30) k = 'd1_30';
    else if (dias <= 60) k = 'd31_60';
    else if (dias <= 90) k = 'd61_90';
    else k = 'd90';
    r[k] += saldo;
    r.total += saldo;
    if (k !== 'corriente') r.vencido += saldo;
  }
  return r;
}

/** Serie de los últimos n meses con ventas y cobros. */
export function serieMensual(facturas, pagos, meses = 6, hoy = hoyISO()) {
  const [y, m] = hoy.split('-').map(Number);
  const out = [];
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const clave = d.toISOString().slice(0, 7);
    const ventas = facturas
      .filter((f) => f.estado !== 'anulada' && mesDe(f.emision) === clave)
      .reduce((s, f) => s + f.total_cents, 0);
    const cobros = pagos
      .filter((p) => p.estado === 'verificado' && mesDe(p.fecha) === clave)
      .reduce((s, p) => s + p.monto_usd_cents, 0);
    out.push({ mes: clave, ventas, cobros });
  }
  return out;
}

export function variacion(actual, anterior) {
  if (!anterior) return actual > 0 ? 100 : 0;
  return ((actual - anterior) / anterior) * 100;
}
