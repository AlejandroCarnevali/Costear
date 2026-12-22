// Costear — envoltorio visual y componentes compartidos.
import { fmtUSD, fmtBs, fmtTasa, fmtNum, fmtFecha, fmtFechaHora } from '../domain.js';

export const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const ICONOS = {
  panel: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  pedidos: 'M6 6h15l-1.6 8.4a2 2 0 0 1-2 1.6H9.2a2 2 0 0 1-2-1.6L5.5 4H3M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM18 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  cobranza: 'M12 3v18M8 7h6a3 3 0 1 1 0 6H9a3 3 0 1 0 0 6h7',
  caja: 'M3 8l9-4 9 4-9 4-9-4zM3 8v8l9 4 9-4V8',
  clientes: 'M16 20v-1.5A3.5 3.5 0 0 0 12.5 15h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.5 4.2a3.5 3.5 0 0 1 0 6.6',
  equipo: 'M3 20h18M6 20V10M12 20V5M18 20v-7',
  ajustes: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a1.7 1.7 0 0 0-1.6-1H1a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 3 9a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 9h.1a2 2 0 1 1 0 4H21a1.7 1.7 0 0 0-1.6 1z',
  buscar: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  mas: 'M12 5v14M5 12h14',
  salir: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  alerta: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  check: 'M20 6 9 17l-5-5',
  equis: 'M18 6 6 18M6 6l12 12',
  sube: 'M12 19V5M5 12l7-7 7 7',
  baja: 'M12 5v14M19 12l-7 7-7-7',
  camion: 'M1 3h15v13H1zM16 8h4l3 3v5h-7zM5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  caja2: 'M21 8v9l-9 4-9-4V8l9-4 9 4zM3.3 8 12 12l8.7-4M12 12v9',
  documento: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 13h6M9 17h6',
  refrescar: 'M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6',
  rayos: 'M13 2 3 14h7l-1 8 10-12h-7l1-8z',
  usuario: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
};

export function icon(nombre, clase = '') {
  const d = ICONOS[nombre] || ICONOS.panel;
  return `<svg class="ico ${clase}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

const ETIQUETAS = {
  borrador: ['Borrador', 'gris'],
  aprobado: ['Aprobado', 'azul'],
  despachado: ['Despachado', 'ambar'],
  entregado: ['Entregado', 'verde'],
  anulado: ['Anulado', 'rojo'],
  vigente: ['Vigente', 'azul'],
  pagada: ['Pagada', 'verde'],
  por_verificar: ['Por verificar', 'ambar'],
  verificado: ['Verificado', 'verde'],
  rechazado: ['Rechazado', 'rojo'],
  vencida: ['Vencida', 'rojo'],
};

export function badge(estado, texto) {
  const [etiqueta, tono] = ETIQUETAS[estado] || [estado, 'gris'];
  return `<span class="badge badge--${tono}"><span class="badge__punto"></span>${esc(texto || etiqueta)}</span>`;
}

/** Importe en USD con su equivalente en Bs, conmutable en el cliente. */
export function money(usdCents, { clase = '', fuerte = false } = {}) {
  return `<span class="money ${clase}${fuerte ? ' money--fuerte' : ''}" data-usd="${usdCents || 0}">${fmtUSD(usdCents)}</span>`;
}

export function bs(vesCents) {
  return `<span class="money money--bs">${fmtBs(vesCents)}</span>`;
}

export function delta(porcentaje) {
  const sube = porcentaje >= 0;
  return `<span class="delta ${sube ? 'delta--pos' : 'delta--neg'}">${icon(sube ? 'sube' : 'baja', 'ico--xs')}${Math.abs(porcentaje).toFixed(1)}%</span>`;
}

export function barra(porcentaje, tono = 'azul') {
  const w = Math.max(0, Math.min(100, porcentaje));
  return `<div class="barra"><div class="barra__relleno barra--${tono}" style="width:${w}%"></div></div>`;
}

const NAV = [
  { grupo: 'Operación', items: [
    { id: 'panel', href: '/', etiqueta: 'Centro de control', icono: 'panel' },
    { id: 'pedidos', href: '/pedidos', etiqueta: 'Pedidos', icono: 'pedidos' },
    { id: 'cobranza', href: '/cobranza', etiqueta: 'Cobranza', icono: 'cobranza' },
  ] },
  { grupo: 'Catálogo', items: [
    { id: 'inventario', href: '/inventario', etiqueta: 'Inventario', icono: 'caja2' },
    { id: 'clientes', href: '/clientes', etiqueta: 'Clientes', icono: 'clientes' },
  ] },
  { grupo: 'Equipo', items: [
    { id: 'vendedores', href: '/vendedores', etiqueta: 'Vendedores', icono: 'equipo' },
    { id: 'ajustes', href: '/ajustes', etiqueta: 'Ajustes', icono: 'ajustes' },
  ] },
];

const INICIALES = (nombre) => (nombre || '?').split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

export function layout({ titulo, subtitulo, activo, usuario, empresa, contenido, acciones = '', toast = '' }) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)} · Costear</title>
<link rel="stylesheet" href="/assets/app.css">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0b1220"/><circle cx="16" cy="16" r="7" fill="none" stroke="#5eead4" stroke-width="2.5"/><circle cx="16" cy="16" r="2" fill="#5eead4"/></svg>',
  )}">
</head>
<body data-tasa="${empresa.tasa_cents}" data-moneda="USD">
<div class="app">
  <aside class="sidebar" id="sidebar">
    <div class="marca">
      <span class="marca__icono">${icon('panel')}</span>
      <span class="marca__texto"><strong>Costear</strong><small>Costos y gestión</small></span>
    </div>
    <nav class="nav" aria-label="Principal">
      ${NAV.map((g) => `
        <p class="nav__grupo">${g.grupo}</p>
        ${g.items.map((i) => `
          <a class="nav__item${activo === i.id ? ' is-activo' : ''}" href="${i.href}">
            ${icon(i.icono)}<span>${i.etiqueta}</span>
          </a>`).join('')}
      `).join('')}
    </nav>
    <div class="sidebar__pie">
      <div class="empresa-mini">
        <span class="empresa-mini__logo">${INICIALES(empresa.nombre)}</span>
        <span class="empresa-mini__datos">
          <strong>${esc(empresa.nombre)}</strong>
          <small>${esc(empresa.ciudad || '')} · RIF ${esc(empresa.rif || '—')}</small>
        </span>
      </div>
    </div>
  </aside>

  <div class="principal">
    <header class="topbar">
      <button class="icono-btn solo-movil" id="btn-menu" aria-label="Abrir menú">${icon('panel')}</button>
      <div class="topbar__titulo">
        <h1>${esc(titulo)}</h1>
        ${subtitulo ? `<p>${esc(subtitulo)}</p>` : ''}
      </div>
      <div class="topbar__acciones">
        ${acciones}
        <button class="chip chip--tasa" id="btn-moneda" title="Cambiar moneda de visualización">
          ${icon('refrescar', 'ico--xs')} <span id="moneda-actual">USD</span>
        </button>
        <div class="usuario">
          <span class="usuario__avatar">${INICIALES(usuario.nombre)}</span>
          <span class="usuario__datos">
            <strong>${esc(usuario.nombre)}</strong>
            <small>${esc(usuario.rol)}</small>
          </span>
          <form method="post" action="/salir" class="usuario__salir">
            <button class="icono-btn" title="Cerrar sesión" aria-label="Cerrar sesión">${icon('salir')}</button>
          </form>
        </div>
      </div>
    </header>
    <main class="contenido">${contenido}</main>
    <footer class="pie">
      <span>Costear · sistema propio de costos y gestión para pymes</span>
      <span>Tasa BCV del día: <strong>Bs ${fmtTasa(empresa.tasa_cents)}</strong> por USD · ${esc(fmtFecha(empresa.tasa_fecha))}</span>
    </footer>
  </div>
</div>
${toast ? `<div class="toast toast--${esc(toast.tipo || 'ok')}" role="status">${esc(toast.mensaje)}</div>` : ''}
<script src="/assets/app.js" defer></script>
</body>
</html>`;
}

export function loginPage({ error = '', email = '' } = {}) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Entrar · Costear</title>
<link rel="stylesheet" href="/assets/app.css">
</head>
<body class="cuerpo-login">
  <div class="login">
    <section class="login__marca">
      <div class="marca marca--grande">
        <span class="marca__icono">${icon('panel')}</span>
        <span class="marca__texto"><strong>Costear</strong><small>Costos y gestión</small></span>
      </div>
      <h2>Todo su negocio en una pantalla.</h2>
      <p>Pedidos, inventario, cobranza y vendedores conectados. Bs y dólares con la tasa del día.</p>
      <ul class="login__lista">
        <li>${icon('check', 'ico--xs')} Cartera por antigüedad, al día</li>
        <li>${icon('check', 'ico--xs')} Cada pago verificado antes de sumar</li>
        <li>${icon('check', 'ico--xs')} Existencia real antes de prometer mercancía</li>
      </ul>
    </section>
    <section class="login__form">
      <h1>Entrar</h1>
      <p class="login__ayuda">Use su correo corporativo.</p>
      ${error ? `<div class="aviso aviso--error">${icon('alerta', 'ico--xs')} ${esc(error)}</div>` : ''}
      <form method="post" action="/entrar">
        <label class="campo">
          <span>Correo</span>
          <input type="email" name="email" value="${esc(email)}" autocomplete="username" required autofocus>
        </label>
        <label class="campo">
          <span>Contraseña</span>
          <input type="password" name="password" autocomplete="current-password" required>
        </label>
        <button class="btn btn--primario btn--bloque" type="submit">Entrar</button>
      </form>
      <div class="login__demo">
        <strong>Cuenta de demostración</strong>
        <p><code>admin@costear.local</code> · <code>demo1234</code></p>
      </div>
    </section>
  </div>
</body>
</html>`;
}

export function tabla({ columnas, filas, vacio = 'Sin registros', clase = '' }) {
  if (!filas.length) return `<div class="vacio">${esc(vacio)}</div>`;
  return `<div class="tabla-envoltura ${clase}">
    <table class="tabla">
      <thead><tr>${columnas.map((c) => `<th class="${c.clase || ''}">${esc(c.titulo)}</th>`).join('')}</tr></thead>
      <tbody>${filas.join('')}</tbody>
    </table>
  </div>`;
}

export { fmtFecha, fmtFechaHora, fmtNum, fmtUSD, fmtBs, fmtTasa };
