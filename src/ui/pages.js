// Costear — vistas. HTML servido desde el servidor, sin framework ni compilación.
import {
  layout, esc, icon, badge, money, delta, barra, tabla,
  fmtUSD, fmtBs, fmtTasa, fmtNum, fmtFecha, fmtFechaHora,
} from './layout.js';
import { BUCKETS, fmtMes, variacion, hoyISO } from '../domain.js';

// ---------------------------------------------------------------- piezas

const puedeCatalogo = (u) => ['admin', 'administracion'].includes(u.rol);
const puedeCobranza = (u) => ['admin', 'administracion'].includes(u.rol);
const puedeUsuarios = (u) => u.rol === 'admin';
const puedeDespacho = (u) => ['admin', 'administracion', 'despacho'].includes(u.rol);

const tarjeta = (contenido, clase = '') => `<section class="tarjeta ${clase}">${contenido}</section>`;

const cabeceraTarjeta = (titulo, extra = '', sub = '') => `
  <header class="tarjeta__cab">
    <div><h2>${esc(titulo)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
    ${extra ? `<div class="tarjeta__extra">${extra}</div>` : ''}
  </header>`;

function kpi({ etiqueta, valorHtml, pie = '', tono = '', icono = 'panel', extra = '' }) {
  return `<article class="kpi ${tono ? 'kpi--' + tono : ''}">
    <div class="kpi__cab">
      <span class="kpi__icono">${icon(icono)}</span>
      <span class="kpi__etiqueta">${esc(etiqueta)}</span>
      ${extra}
    </div>
    <p class="kpi__valor">${valorHtml}</p>
    <div class="kpi__pie">${pie}</div>
  </article>`;
}

/** Gráfico de barras con línea de cobros superpuesta. SVG puro, sin librerías. */
function graficoMeses(serie, tasaCents, { alto = 240 } = {}) {
  const W = 720;
  const H = alto;
  const pad = { t: 16, r: 12, b: 34, l: 12 };
  const max = Math.max(1, ...serie.map((s) => Math.max(s.ventas, s.cobros)));
  const escala = (v) => (H - pad.t - pad.b) * (v / max);
  const ancho = (W - pad.l - pad.r) / serie.length;
  const barraW = Math.min(52, ancho * 0.44);

  const barras = serie.map((s, i) => {
    const x = pad.l + i * ancho + (ancho - barraW) / 2;
    const h = Math.max(2, escala(s.ventas));
    return `<g class="chart__grupo">
      <rect x="${x}" y="${H - pad.b - h}" width="${barraW}" height="${h}" rx="6" class="chart__barra"></rect>
      <text x="${x + barraW / 2}" y="${H - pad.b - h - 8}" class="chart__valor">${fmtUSD(s.ventas, { compacto: true })}</text>
      <text x="${pad.l + i * ancho + ancho / 2}" y="${H - 12}" class="chart__mes">${fmtMes(s.mes)}</text>
    </g>`;
  }).join('');

  const puntos = serie.map((s, i) => {
    const x = pad.l + i * ancho + ancho / 2;
    const y = H - pad.b - Math.max(2, escala(s.cobros));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  const areas = [0, 0.25, 0.5, 0.75, 1].map((p) => {
    const y = pad.t + (H - pad.t - pad.b) * p;
    return `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" class="chart__linea-grid"></line>`;
  }).join('');

  const ultimo = serie[serie.length - 1];
  return `
  <svg class="chart" viewBox="0 0 ${W} ${H}" role="img"
       aria-label="Ventas y cobros de los últimos ${serie.length} meses. Último mes: ventas ${fmtUSD(ultimo.ventas)}, cobros ${fmtUSD(ultimo.cobros)}.">
    ${areas}
    ${barras}
    <polyline points="${puntos}" class="chart__serie" fill="none"></polyline>
    ${serie.map((s, i) => {
      const x = pad.l + i * ancho + ancho / 2;
      const y = H - pad.b - Math.max(2, escala(s.cobros));
      return `<circle cx="${x}" cy="${y}" r="3.5" class="chart__punto"></circle>`;
    }).join('')}
  </svg>
  <div class="leyenda">
    <span><i class="leyenda__marca leyenda__marca--barra"></i>Ventas del mes</span>
    <span><i class="leyenda__marca leyenda__marca--linea"></i>Cobrado</span>
    <span class="leyenda__nota">Tasa usada: Bs ${fmtTasa(tasaCents)} / USD</span>
  </div>`;
}

function bloqueAntiguedad(aging) {
  const total = aging.total || 1;
  return `<div class="antiguedad">
    ${BUCKETS.map((b) => {
      const valor = aging[b.id] || 0;
      const pct = (valor / total) * 100;
      const tono = b.id === 'corriente' ? 'verde' : b.id === 'd90' ? 'rojo' : b.id === 'd61_90' ? 'ambar' : 'azul';
      return `<div class="antiguedad__fila">
        <div class="antiguedad__texto">
          <span>${b.etiqueta}</span>
          <strong>${money(valor)}</strong>
        </div>
        ${barra(pct, tono)}
        <span class="antiguedad__pct">${pct.toFixed(0)}%</span>
      </div>`;
    }).join('')}
  </div>`;
}

// ---------------------------------------------------------------- centro de control

export function paginaCentro(r, usuario) {
  const { empresa, dinero, aging, mes, pendientes, bajos, serie, vendedores, proximos, abiertas } = r;
  const varVentas = variacion(mes.ventas, mes.ventasAnterior);
  const varCobros = variacion(mes.cobrado, mes.cobradoAnterior);
  const vencidas = abiertas.filter((f) => f.vencimiento < r.hoy).length;

  const contenido = `
  <div class="rejilla rejilla--kpi">
    ${kpi({
      etiqueta: 'Dinero disponible',
      icono: 'caja',
      valorHtml: money(dinero.totalUsd, { fuerte: true }),
      pie: `<span class="tenue">${fmtBs(dinero.ves)} en bolívares · ${dinero.cuentas.length} cuentas</span>`,
    })}
    ${kpi({
      etiqueta: 'Cuentas por cobrar',
      icono: 'cobranza',
      tono: 'ambar',
      valorHtml: money(aging.total, { fuerte: true }),
      pie: `${icon('alerta', 'ico--xs')} <span class="tono-rojo">${money(aging.vencido)} vencido</span>
            <span class="tenue">· ${vencidas} facturas</span>`,
    })}
    ${kpi({
      etiqueta: 'Ventas del mes',
      icono: 'pedidos',
      valorHtml: money(mes.ventas, { fuerte: true }),
      pie: `${delta(varVentas)} <span class="tenue">vs mes anterior</span>`,
    })}
    ${kpi({
      etiqueta: 'Cobrado del mes',
      icono: 'check',
      tono: 'verde',
      valorHtml: money(mes.cobrado, { fuerte: true }),
      pie: `${delta(varCobros)} <span class="tenue">vs mes anterior</span>`,
    })}
  </div>

  <div class="rejilla rejilla--2-1">
    ${tarjeta(`
      ${cabeceraTarjeta('Ventas y cobros', `<span class="chip chip--suave">Últimos 6 meses</span>`,
        'Pedido emitido frente a lo efectivamente cobrado y verificado.')}
      ${graficoMeses(serie, empresa.tasa_cents)}
    `, 'tarjeta--grafico')}

    ${tarjeta(`
      ${cabeceraTarjeta('Antigüedad de cartera', money(aging.total, { clase: 'tarjeta__cifra' }),
        `${abiertas.length} facturas abiertas`)}
      ${bloqueAntiguedad(aging)}
      <a class="enlace-fila" href="/cobranza">Ver cobranza ${icon('sube', 'ico--xs rotar-90')}</a>
    `)}
  </div>

  <div class="rejilla rejilla--2-1">
    ${tarjeta(`
      ${cabeceraTarjeta('Rendimiento del equipo', `<a class="btn btn--fantasma btn--sm" href="/vendedores">Detalle</a>`,
        'Venta del mes, cobro y cartera de cada vendedor.')}
      ${tabla({
        columnas: [
          { titulo: 'Vendedor' }, { titulo: 'Clientes', clase: 'num' },
          { titulo: 'Venta mes', clase: 'num' }, { titulo: 'Cobrado', clase: 'num' },
          { titulo: 'Cartera', clase: 'num' }, { titulo: 'Meta', clase: 'meta' },
        ],
        filas: vendedores.map((v) => `<tr>
          <td><div class="celda-persona"><span class="avatar avatar--sm">${esc(v.nombre.split(' ').map((p) => p[0]).slice(0, 2).join(''))}</span>
            <span><strong>${esc(v.nombre)}</strong><small>${esc(v.telefono || '')}</small></span></div></td>
          <td class="num">${fmtNum(v.clientes)}</td>
          <td class="num">${money(v.venta_mes)}</td>
          <td class="num">${money(v.cobrado_mes)}</td>
          <td class="num">${v.vencido > 0 ? `<span class="tono-rojo">${money(v.vencido)}</span>` : money(v.cartera)}</td>
          <td class="meta">${barra(v.cumplimiento, v.cumplimiento >= 100 ? 'verde' : v.cumplimiento >= 60 ? 'azul' : 'ambar')}
            <small>${v.cumplimiento.toFixed(0)}% de ${money(v.meta_mes_cents, { clase: 'mini' })}</small></td>
        </tr>`),
        vacio: 'Todavía no hay vendedores cargados',
      })}
    `)}

    <div class="columna">
      ${tarjeta(`
        ${cabeceraTarjeta('Pagos por verificar', `<span class="contador">${pendientes.length}</span>`,
          'No suman al banco hasta que los confirme.')}
        ${pendientes.length === 0
          ? `<p class="vacio-inline">${icon('check', 'ico--xs')} Nada pendiente por verificar.</p>`
          : `<ul class="lista-pendientes">
              ${pendientes.slice(0, 4).map((p) => `<li>
                <div><strong>${esc(p.cliente_nombre)}</strong><small>${esc(p.factura_numero)} · ${esc(fmtFecha(p.fecha))}</small></div>
                <span>${p.moneda === 'VES' ? esc(fmtBs(p.monto_cents)) : esc(fmtUSD(p.monto_cents))}</span>
              </li>`).join('')}
            </ul>
            <a class="enlace-fila" href="/cobranza#verificacion">Revisar ${icon('sube', 'ico--xs rotar-90')}</a>`}
      `, 'tarjeta--alerta')}

      ${tarjeta(`
        ${cabeceraTarjeta('Existencia crítica', `<span class="contador contador--rojo">${bajos.length}</span>`,
          'Productos en o por debajo del mínimo.')}
        ${bajos.length === 0
          ? `<p class="vacio-inline">${icon('check', 'ico--xs')} Inventario saludable.</p>`
          : `<ul class="lista-pendientes">
              ${bajos.slice(0, 5).map((p) => `<li>
                <div><strong>${esc(p.nombre)}</strong><small>${esc(p.sku)}</small></div>
                <span class="tono-rojo">${fmtNum(p.stock)} / ${fmtNum(p.stock_min)}</span>
              </li>`).join('')}
            </ul>
            <a class="enlace-fila" href="/inventario?filtro=bajos">Ver inventario ${icon('sube', 'ico--xs rotar-90')}</a>`}
      `, 'tarjeta--alerta')}

      ${tarjeta(`
        ${cabeceraTarjeta('Tasa del día', `<span class="chip chip--tasa">${icon('rayos', 'ico--xs')} BCV</span>`)}
      <div class="tasa-caja">
        <p class="tasa-grande">Bs ${fmtTasa(empresa.tasa_cents)} <small>/ USD</small></p>
        <p class="tenue">Actualizada el ${esc(fmtFecha(empresa.tasa_fecha))}.</p>
        ${puedeCobranza(usuario) ? `<form class="fila-form" method="post" action="/ajustes/tasa">
          <input type="text" name="tasa" inputmode="decimal" placeholder="Nueva tasa" aria-label="Nueva tasa BCV" required>
          <button class="btn btn--secundario btn--sm" type="submit">Aplicar</button>
        </form>` : '<p class="tenue pie-nota">Solo administración puede cambiarla.</p>'}
      </div>
      `)}
    </div>
  </div>

  ${tarjeta(`
    ${cabeceraTarjeta('Pedidos en curso', `<a class="btn btn--fantasma btn--sm" href="/pedidos">Ver todos</a>`,
      'Borradores y aprobados esperando despacho.')}
    ${tabla({
      columnas: [{ titulo: 'Pedido' }, { titulo: 'Cliente' }, { titulo: 'Fecha' }, { titulo: 'Estado' }, { titulo: 'Total', clase: 'num' }],
      filas: proximos.map((p) => `<tr>
        <td><a class="enlace" href="/pedidos/${p.id}">${esc(p.numero)}</a></td>
        <td>${esc(p.cliente_nombre)}</td>
        <td class="tenue">${esc(fmtFecha(p.fecha))}</td>
        <td>${badge(p.estado)}</td>
        <td class="num">${money(p.total_cents)}</td>
      </tr>`),
      vacio: 'No hay pedidos pendientes de despacho',
    })}
  `)}`;

  return layout({
    titulo: 'Centro de control',
    subtitulo: `${empresa.nombre} · ${esc(fmtFecha(r.hoy))}`,
    activo: 'panel',
    usuario,
    empresa,
    contenido,
    acciones: `<a class="btn btn--primario" href="/pedidos/nuevo">${icon('mas', 'ico--xs')} Nuevo pedido</a>`,
  });
}

// ---------------------------------------------------------------- pedidos

const FILTROS_PEDIDO = [
  ['', 'Todos'], ['borrador', 'Borradores'], ['aprobado', 'Aprobados'],
  ['despachado', 'Despachados'], ['entregado', 'Entregados'], ['anulado', 'Anulados'],
];

export function paginaPedidos({ lista, filtro, empresa, usuario }) {
  const contenido = `
  <div class="barra-filtros">
    ${FILTROS_PEDIDO.map(([v, t]) => `<a class="chip-filtro${filtro === v ? ' is-activo' : ''}" href="/pedidos${v ? '?estado=' + v : ''}">${t}</a>`).join('')}
  </div>
  ${tarjeta(`
    ${tabla({
      columnas: [
        { titulo: 'Pedido' }, { titulo: 'Cliente' }, { titulo: 'Vendedor' },
        { titulo: 'Fecha' }, { titulo: 'Ítems', clase: 'num' }, { titulo: 'Unidades', clase: 'num' },
        { titulo: 'Estado' }, { titulo: 'Total', clase: 'num' },
      ],
      filas: lista.map((p) => `<tr>
        <td><a class="enlace" href="/pedidos/${p.id}">${esc(p.numero)}</a></td>
        <td><strong>${esc(p.cliente_nombre)}</strong></td>
        <td class="tenue">${esc(p.vendedor_nombre || '—')}</td>
        <td class="tenue">${esc(fmtFecha(p.fecha))}</td>
        <td class="num">${fmtNum(p.items)}</td>
        <td class="num">${fmtNum(p.unidades)}</td>
        <td>${badge(p.estado)}</td>
        <td class="num">${money(p.total_cents)}</td>
      </tr>`),
      vacio: 'No hay pedidos con ese filtro',
    })}
  `)}`;
  return layout({
    titulo: 'Pedidos', subtitulo: 'Del borrador al despacho, con existencia validada.',
    activo: 'pedidos', usuario, empresa, contenido,
    acciones: `<a class="btn btn--primario" href="/pedidos/nuevo">${icon('mas', 'ico--xs')} Nuevo pedido</a>`,
  });
}

export function paginaPedidoNuevo({ clientes, productos, usuario, empresa }) {
  const opcionesCliente = clientes.map((c) =>
    `<option value="${c.id}" data-tarifa="${esc(c.tarifa_nombre || 'Lista')}">${esc(c.codigo)} · ${esc(c.nombre)}</option>`).join('');
  const opcionesProducto = productos.map((p) =>
    `<option value="${p.id}" data-precio="${p.precio_cents}" data-stock="${p.stock}" data-unidad="${esc(p.unidad)}">
       ${esc(p.sku)} · ${esc(p.nombre)} (${fmtNum(p.stock)} ${esc(p.unidad)})
     </option>`).join('');

  const contenido = `
  <form class="form-pedido" id="form-pedido">
    ${tarjeta(`
      ${cabeceraTarjeta('Datos del pedido')}
      <div class="rejilla rejilla--3">
        <label class="campo"><span>Cliente</span>
          <select name="cliente_id" id="sel-cliente" required>${opcionesCliente}</select>
        </label>
        <label class="campo"><span>Fecha</span><input value="${esc(fmtFecha(hoyISO()))}" disabled></label>
        <label class="campo"><span>Moneda</span><input value="USD · tasa Bs ${fmtTasa(empresa.tasa_cents)}" disabled></label>
      </div>
      <label class="campo"><span>Notas (opcional)</span><input name="notas" placeholder="Instrucciones de entrega, horario, referencia…"></label>
    `)}

    ${tarjeta(`
      ${cabeceraTarjeta('Productos', `<button class="btn btn--secundario btn--sm" type="button" id="btn-agregar">${icon('mas', 'ico--xs')} Agregar línea</button>`,
        'El precio se toma de la tarifa del cliente.')}
      <div class="tabla-envoltura">
        <table class="tabla tabla--items">
          <thead><tr><th>Producto</th><th class="num">Cantidad</th><th class="num">Precio</th><th class="num">Total</th><th></th></tr></thead>
          <tbody id="lineas"></tbody>
        </table>
      </div>
      <div class="totales">
        <div class="totales__fila"><span>Subtotal</span><strong id="tot-subtotal">$0,00</strong></div>
        <div class="totales__fila totales__fila--bs"><span>Equivalente en bolívares</span><strong id="tot-bs">Bs 0,00</strong></div>
        <div class="totales__fila totales__fila--gran"><span>Total</span><strong id="tot-total">$0,00</strong></div>
      </div>
      <div class="acciones-form">
        <a class="btn btn--fantasma" href="/pedidos">Cancelar</a>
        <button class="btn btn--primario" type="submit">Guardar borrador</button>
      </div>
    `)}
  </form>
  <template id="tpl-linea">
    <tr>
      <td><select class="sel-producto" required>${opcionesProducto}</select>
        <small class="pista-stock"></small></td>
      <td class="num"><input class="inp-cantidad" type="number" min="1" step="1" value="1" required></td>
      <td class="num celda-precio">$0,00</td>
      <td class="num celda-total">$0,00</td>
      <td><button class="icono-btn icono-btn--peligro" type="button" data-quitar aria-label="Quitar línea">${icon('equis')}</button></td>
    </tr>
  </template>`;

  return layout({
    titulo: 'Nuevo pedido', subtitulo: 'Se guarda como borrador y se aprueba con existencia disponible.',
    activo: 'pedidos', usuario, empresa, contenido,
  });
}

export function paginaPedidoDetalle({ pedido, usuario, empresa }) {
  const acciones = {
    borrador: [['aprobado', 'Aprobar pedido', 'primario'], ['anulado', 'Anular', 'peligro']],
    aprobado: [['despachado', 'Despachar', 'primario'], ['anulado', 'Anular', 'peligro']],
    despachado: [['entregado', 'Marcar entregado', 'primario']],
    entregado: [], anulado: [],
  }[pedido.estado] || [];

  const sinStock = pedido.items.filter((i) => i.stock < i.cantidad);

  const contenido = `
  <div class="rejilla rejilla--2-1">
    ${tarjeta(`
      ${cabeceraTarjeta(`Pedido ${pedido.numero}`, badge(pedido.estado), 'Detalle de líneas y existencias al momento de la consulta.')}
      ${tabla({
        columnas: [{ titulo: 'Producto' }, { titulo: 'SKU' }, { titulo: 'Cantidad', clase: 'num' },
          { titulo: 'Precio', clase: 'num' }, { titulo: 'Total', clase: 'num' }],
        filas: pedido.items.map((i) => `<tr class="${i.stock < i.cantidad ? 'fila-alerta' : ''}">
          <td><strong>${esc(i.producto_nombre)}</strong>
            ${i.stock < i.cantidad ? `<small class="tono-rojo">Sin existencia: hay ${fmtNum(i.stock)}</small>` : ''}</td>
          <td class="tenue">${esc(i.sku)}</td>
          <td class="num">${fmtNum(i.cantidad)} ${esc(i.unidad)}</td>
          <td class="num">${money(i.precio_cents)}</td>
          <td class="num">${money(i.total_cents)}</td>
        </tr>`),
      })}
      <div class="totales">
        <div class="totales__fila totales__fila--gran"><span>Total</span><strong>${money(pedido.total_cents)}</strong></div>
        <div class="totales__fila totales__fila--bs"><span>Al cambio del día</span><strong>${fmtBs(bsLocal(pedido.total_cents, pedido.tasa_cents))}</strong></div>
      </div>
    `)}

    <div class="columna">
      ${tarjeta(`
        ${cabeceraTarjeta('Cliente')}
        <dl class="datos">
          <div><dt>Nombre</dt><dd>${esc(pedido.cliente_nombre)}</dd></div>
          <div><dt>RIF</dt><dd>${esc(pedido.cliente_rif || '—')}</dd></div>
          <div><dt>Dirección</dt><dd>${esc(pedido.cliente_direccion || '—')}</dd></div>
          <div><dt>Vendedor</dt><dd>${esc(pedido.vendedor_nombre || '—')}</dd></div>
          <div><dt>Días de crédito</dt><dd>${fmtNum(pedido.dias_credito)}</dd></div>
          <div><dt>Creado</dt><dd>${esc(fmtFechaHora(pedido.creado_en))}</dd></div>
        </dl>
      `)}
      ${tarjeta(`
        ${cabeceraTarjeta('Acciones')}
        ${sinStock.length && pedido.estado === 'borrador'
          ? `<div class="aviso aviso--error">${icon('alerta', 'ico--xs')} ${sinStock.length} producto(s) sin existencia suficiente. No se puede aprobar todavía.</div>` : ''}
        <div class="pila">
          ${puedeDespacho(usuario) ? acciones.map(([estado, texto, tono]) => `
            <form method="post" action="/pedidos/${pedido.id}/estado">
              <input type="hidden" name="estado" value="${estado}">
              <button class="btn btn--${tono} btn--bloque" type="submit">${texto}</button>
            </form>`).join('') : '<p class="tenue">Solo administración o despacho pueden mover el pedido.</p>'}
          ${acciones.length === 0 ? `<p class="tenue">Este pedido no admite más cambios.</p>` : ''}
        </div>
        <p class="tenue pie-nota">Al despachar se descuenta el inventario. Al entregar se emite la factura y entra a cartera.</p>
      `)}
    </div>
  </div>`;

  return layout({
    titulo: `Pedido ${pedido.numero}`,
    subtitulo: `${pedido.cliente_nombre} · ${esc(fmtFecha(pedido.fecha))}`,
    activo: 'pedidos', usuario, empresa, contenido,
  });
}

const bsLocal = (usdCents, tasaCents) => Math.round((usdCents * tasaCents) / 100);

// ---------------------------------------------------------------- cobranza

export function paginaCobranza({ abiertas, aging, pendientes, empresa, usuario }) {
  const contenido = `
  <div class="rejilla rejilla--kpi">
    ${kpi({ etiqueta: 'Cartera total', icono: 'cobranza', valorHtml: money(aging.total, { fuerte: true }),
      pie: `<span class="tenue">${abiertas.length} facturas abiertas</span>` })}
    ${kpi({ etiqueta: 'Vencido', icono: 'alerta', tono: 'ambar', valorHtml: money(aging.vencido, { fuerte: true }),
      pie: `<span class="tenue">${aging.total ? ((aging.vencido / aging.total) * 100).toFixed(0) : 0}% de la cartera</span>` })}
    ${kpi({ etiqueta: 'Por vencer', icono: 'reloj', tono: 'verde', valorHtml: money(aging.corriente, { fuerte: true }),
      pie: '<span class="tenue">Aún dentro del plazo</span>' })}
    ${kpi({ etiqueta: 'Pagos por verificar', icono: 'check', valorHtml: `<span class="cifra-conteo">${pendientes.length}</span>`,
      pie: `<span class="tenue">${esc(fmtUSD(pendientes.reduce((s, p) => s + p.monto_usd_cents, 0)))} reportados</span>` })}
  </div>

  <div class="rejilla rejilla--2-1">
    ${tarjeta(`
      ${cabeceraTarjeta('Facturas abiertas', `<span class="chip chip--suave">${abiertas.length}</span>`, 'Ordenadas por vencimiento más antiguo.')}
      ${tabla({
        columnas: [{ titulo: 'Factura' }, { titulo: 'Cliente' }, { titulo: 'Emisión' }, { titulo: 'Vence' },
          { titulo: 'Días', clase: 'num' }, { titulo: 'Saldo', clase: 'num' }, { titulo: '' }],
        filas: abiertas.map((f) => {
          const vencida = f.vencimiento < hoyISO();
          const dias = Math.round((Date.parse(hoyISO()) - Date.parse(f.vencimiento)) / 86400000);
          return `<tr>
            <td><strong>${esc(f.numero)}</strong></td>
            <td>${esc(f.cliente_nombre)}<small class="tenue">${esc(f.vendedor_nombre || '')}</small></td>
            <td class="tenue">${esc(fmtFecha(f.emision))}</td>
            <td class="tenue ${vencida ? 'tono-rojo' : ''}">${esc(fmtFecha(f.vencimiento))}</td>
            <td class="num ${vencida ? 'tono-rojo' : 'tono-verde'}">${vencida ? '+' : ''}${fmtNum(Math.abs(dias))}</td>
            <td class="num">${money(f.saldo_cents)}</td>
            <td class="num">${puedeCobranza(usuario) ? `<button class="btn btn--fantasma btn--sm" data-abono="${f.id}"
              data-etiqueta="${esc(f.numero)} · ${esc(f.cliente_nombre)}"
              data-saldo="${esc(fmtUSD(f.saldo_cents))}">Abonar</button>` : ''}</td>
          </tr>`;
        }),
        vacio: 'No hay facturas abiertas. Cartera al día.',
      })}
    `)}

    <div class="columna">
      ${tarjeta(`
        ${cabeceraTarjeta('Antigüedad', '', 'Distribución del saldo por días de atraso.')}
        ${bloqueAntiguedad(aging)}
      `)}
    </div>
  </div>

  <div id="verificacion">${tarjeta(`
    ${cabeceraTarjeta('Verificación de pagos', `<span class="contador">${pendientes.length}</span>`,
      'Un pago no reduce la deuda ni entra al banco hasta que usted lo confirma.')}
    ${pendientes.length === 0
      ? `<p class="vacio-inline">${icon('check', 'ico--xs')} No hay pagos esperando verificación.</p>`
      : tabla({
        columnas: [{ titulo: 'Cliente' }, { titulo: 'Factura' }, { titulo: 'Fecha' }, { titulo: 'Monto' },
          { titulo: 'Referencia' }, { titulo: 'Equivalente', clase: 'num' }, { titulo: '' }],
        filas: pendientes.map((p) => `<tr>
          <td><strong>${esc(p.cliente_nombre)}</strong></td>
          <td class="tenue">${esc(p.factura_numero)}</td>
          <td class="tenue">${esc(fmtFecha(p.fecha))}</td>
          <td>${p.moneda === 'VES' ? esc(fmtBs(p.monto_cents)) : esc(fmtUSD(p.monto_cents))}
            <small class="etiqueta-moneda">${esc(p.moneda)}</small></td>
          <td class="tenue">${esc(p.referencia || '—')} <small>${esc(p.banco || '')}</small></td>
          <td class="num">${money(p.monto_usd_cents)}</td>
          <td class="num ahora">
            ${puedeCobranza(usuario) ? `<form method="post" action="/pagos/${p.id}/verificar" class="en-linea">
              <button class="btn btn--mini btn--primario" name="decision" value="aprobar">Verificar</button>
              <button class="btn btn--mini btn--peligro-suave" name="decision" value="rechazar">Rechazar</button>
            </form>` : '<span class="tenue">—</span>'}
          </td>
        </tr>`),
      })}
  `)}</div>

  <dialog class="modal" id="modal-abono">
    <form method="post" action="/pagos" class="modal__cuerpo">
      <header class="modal__cab">
        <h2>Registrar abono</h2>
        <button class="icono-btn" type="button" data-cerrar aria-label="Cerrar">${icon('equis')}</button>
      </header>
      <p class="tenue" id="abono-etiqueta"></p>
      <input type="hidden" name="factura_id" id="abono-factura">
      <div class="rejilla rejilla--2">
        <label class="campo"><span>Moneda</span>
          <select name="moneda" id="abono-moneda">
            <option value="USD">Dólares (USD)</option>
            <option value="VES">Bolívares (VES)</option>
          </select>
        </label>
        <label class="campo"><span>Monto</span>
          <input name="monto" id="abono-monto" inputmode="decimal" placeholder="0,00" required>
        </label>
      </div>
      <label class="campo"><span>Referencia</span><input name="referencia" placeholder="Nro. de transferencia o depósito"></label>
      <label class="campo"><span>Banco</span><input name="banco" placeholder="Mercantil, Banesco, Zelle…"></label>
      <p class="tenue pie-nota">Saldo actual: <strong id="abono-saldo"></strong>. El abono queda por verificar.</p>
      <div class="acciones-form">
        <button class="btn btn--fantasma" type="button" data-cerrar>Cancelar</button>
        <button class="btn btn--primario" type="submit">Registrar abono</button>
      </div>
    </form>
  </dialog>`;

  return layout({
    titulo: 'Cobranza', subtitulo: 'Quién debe, cuánto y desde cuándo.',
    activo: 'cobranza', usuario, empresa, contenido,
  });
}

// ---------------------------------------------------------------- inventario

export function paginaInventario({ productos, totales, empresa, usuario, filtro, depositos = [] }) {
  const contenido = `
  <div class="rejilla rejilla--kpi">
    ${kpi({ etiqueta: 'Productos activos', icono: 'caja2', valorHtml: `<span class="cifra-conteo">${fmtNum(productos.length)}</span>`,
      pie: '<span class="tenue">En catálogo</span>' })}
    ${kpi({ etiqueta: 'Unidades en depósito', icono: 'caja2', valorHtml: fmtNum(totales.unidades),
      pie: `<span class="tenue">${totales.depositos} depósitos</span>` })}
    ${kpi({ etiqueta: 'Valor a costo', icono: 'cobranza', tono: 'verde', valorHtml: money(totales.costo),
      pie: '<span class="tenue">Inventario valorizado</span>' })}
    ${kpi({ etiqueta: 'Bajo mínimo', icono: 'alerta', tono: 'ambar', valorHtml: `<span class="cifra-conteo">${fmtNum(totales.bajos)}</span>`,
      pie: '<span class="tenue">Requieren reposición</span>' })}
  </div>

  <div class="barra-filtros">
    <a class="chip-filtro${filtro === 'bajos' ? ' is-activo' : ''}" href="/inventario${filtro === 'bajos' ? '' : '?filtro=bajos'}">
      ${filtro === 'bajos' ? 'Viendo: bajo mínimo' : 'Ver solo bajo mínimo'}
    </a>
  </div>

  ${tarjeta(`
    ${tabla({
      columnas: [{ titulo: 'Producto' }, { titulo: 'SKU' }, { titulo: 'Categoría' },
        { titulo: 'Costo', clase: 'num' }, { titulo: 'Precio', clase: 'num' },
        { titulo: 'Existencia', clase: 'num' }, { titulo: 'Mínimo', clase: 'num' }, { titulo: 'Estado' }],
      filas: productos.map((p) => `<tr class="${p.bajo ? 'fila-alerta' : ''}">
        <td><strong>${esc(p.nombre)}</strong><small class="tenue">${esc(p.unidad)}</small></td>
        <td class="tenue">${esc(p.sku)}</td>
        <td class="tenue">${esc(p.categoria || '—')}</td>
        <td class="num tenue">${money(p.costo_cents)}</td>
        <td class="num">${money(p.precio_cents)}</td>
        <td class="num"><strong>${fmtNum(p.stock)}</strong></td>
        <td class="num tenue">${fmtNum(p.stock_min)}</td>
        <td>
          ${p.bajo ? badge('rechazado', 'Reponer') : badge('verificado', 'Disponible')}
          ${puedeCatalogo(usuario) ? `<button class="btn btn--fantasma btn--mini" type="button" data-ajuste="${p.id}"
            data-nombre="${esc(p.nombre)}" data-stock="${p.stock}" data-unidad="${esc(p.unidad)}">Ajustar</button>` : ''}
        </td>
      </tr>`),
      vacio: 'No hay productos que coincidan con el filtro',
    })}
  `)}

  <dialog class="modal" id="modal-ajuste">
    <form method="post" action="/inventario/ajuste" class="modal__cuerpo">
      <header class="modal__cab">
        <h2>Ajustar existencia</h2>
        <button class="icono-btn" type="button" data-cerrar aria-label="Cerrar">${icon('equis')}</button>
      </header>
      <p class="tenue" id="ajuste-nombre"></p>
      <input type="hidden" name="producto_id" id="ajuste-producto">
      <div class="rejilla rejilla--2">
        <label class="campo"><span>Depósito</span>
          <select name="deposito_id" required>
            ${depositos.map((d) => `<option value="${d.id}">${esc(d.nombre)}</option>`).join('')}
          </select>
        </label>
        <label class="campo"><span>Cantidad</span>
          <input name="cantidad" id="ajuste-cantidad" type="number" step="1" value="1" required>
        </label>
      </div>
      <p class="tenue pie-nota">Use números negativos para descargar por merma o rotura.
        Existencia actual: <strong id="ajuste-stock"></strong>.</p>
      <div class="acciones-form">
        <button class="btn btn--fantasma" type="button" data-cerrar>Cancelar</button>
        <button class="btn btn--primario" type="submit">Aplicar ajuste</button>
      </div>
    </form>
  </dialog>`;

  return layout({
    titulo: 'Inventario', subtitulo: 'Existencia real por producto, sin prometer lo que no hay.',
    activo: 'inventario', usuario, empresa, contenido,
    acciones: puedeCatalogo(usuario)
      ? `<a class="btn btn--primario" href="/productos/nuevo">${icon('mas', 'ico--xs')} Nuevo producto</a>` : '',
  });
}

// ---------------------------------------------------------------- clientes

export function paginaClientes({ clientes, empresa, usuario }) {
  const total = clientes.reduce((s, c) => s + c.saldo, 0);
  const contenido = `
  <div class="rejilla rejilla--kpi">
    ${kpi({ etiqueta: 'Clientes activos', icono: 'clientes', valorHtml: `<span class="cifra-conteo">${fmtNum(clientes.length)}</span>`,
      pie: '<span class="tenue">Con crédito asignado</span>' })}
    ${kpi({ etiqueta: 'Cartera en clientes', icono: 'cobranza', tono: 'ambar', valorHtml: money(total, { fuerte: true }),
      pie: '<span class="tenue">Saldo pendiente total</span>' })}
    ${kpi({ etiqueta: 'Con deuda', icono: 'alerta', valorHtml: `<span class="cifra-conteo">${fmtNum(clientes.filter((c) => c.saldo > 0).length)}</span>`,
      pie: '<span class="tenue">Requieren seguimiento</span>' })}
    ${kpi({ etiqueta: 'Histórico comprado', icono: 'pedidos', tono: 'verde',
      valorHtml: money(clientes.reduce((s, c) => s + c.comprado, 0), { fuerte: true }),
      pie: '<span class="tenue">Pedido acumulado</span>' })}
  </div>
  ${tarjeta(`
    ${cabeceraTarjeta('Clientes', `<input class="buscador" type="search" placeholder="Buscar cliente…" data-buscar="#tabla-clientes">`)}
    <div id="tabla-clientes">
    ${tabla({
      columnas: [{ titulo: 'Cliente' }, { titulo: 'RIF' }, { titulo: 'Tarifa' }, { titulo: 'Vendedor' },
        { titulo: 'Crédito', clase: 'num' }, { titulo: 'Saldo', clase: 'num' }, { titulo: '' }],
      filas: clientes.map((c) => `<tr>
        <td><strong>${esc(c.nombre)}</strong><small class="tenue">${esc(c.codigo)} · ${esc(c.telefono || '')}</small></td>
        <td class="tenue">${esc(c.rif || '—')}</td>
        <td><span class="chip chip--suave">${esc(c.tarifa_nombre || 'Lista')}</span></td>
        <td class="tenue">${esc(c.vendedor_nombre || '—')}</td>
        <td class="num tenue">${money(c.limite_credito_cents)}</td>
        <td class="num">${c.saldo > 0 ? `<span class="tono-ambar">${money(c.saldo)}</span>` : '<span class="tenue">—</span>'}</td>
        <td class="num">
          <a class="btn btn--fantasma btn--sm" href="/clientes/${c.id}">Ver</a>
          ${puedeCatalogo(usuario) ? `<a class="btn btn--fantasma btn--sm" href="/clientes/${c.id}/editar">Editar</a>` : ''}
        </td>
      </tr>`),
    })}
    </div>
  `)}`;
  return layout({
    titulo: 'Clientes', subtitulo: 'Cada cliente con su tarifa, su vendedor y su deuda.',
    activo: 'clientes', usuario, empresa, contenido,
    acciones: puedeCatalogo(usuario)
      ? `<a class="btn btn--primario" href="/clientes/nuevo">${icon('mas', 'ico--xs')} Nuevo cliente</a>` : '',
  });
}

export function paginaClienteDetalle({ cliente, empresa, usuario }) {
  const saldo = cliente.facturas.filter((f) => f.estado === 'vigente').reduce((s, f) => s + f.saldo_cents, 0);
  const contenido = `
  <div class="rejilla rejilla--2-1">
    ${tarjeta(`
      ${cabeceraTarjeta('Facturas', `<span class="chip chip--suave">${cliente.facturas.length}</span>`, 'Historial completo del cliente.')}
      ${tabla({
        columnas: [{ titulo: 'Factura' }, { titulo: 'Emisión' }, { titulo: 'Vence' }, { titulo: 'Total', clase: 'num' },
          { titulo: 'Saldo', clase: 'num' }, { titulo: 'Estado' }],
        filas: cliente.facturas.map((f) => `<tr>
          <td><strong>${esc(f.numero)}</strong>${f.por_verificar ? '<small class="etiqueta-ambar">pago por verificar</small>' : ''}</td>
          <td class="tenue">${esc(fmtFecha(f.emision))}</td>
          <td class="tenue ${f.saldo_cents > 0 && f.vencimiento < hoyISO() ? 'tono-rojo' : ''}">${esc(fmtFecha(f.vencimiento))}</td>
          <td class="num">${money(f.total_cents)}</td>
          <td class="num">${money(f.saldo_cents)}</td>
          <td>${badge(f.estado)}</td>
        </tr>`),
        vacio: 'Sin facturas registradas',
      })}
    `)}
    <div class="columna">
      ${tarjeta(`
        ${cabeceraTarjeta('Ficha')}
        <dl class="datos">
          <div><dt>Nombre</dt><dd>${esc(cliente.nombre)}</dd></div>
          <div><dt>RIF</dt><dd>${esc(cliente.rif || '—')}</dd></div>
          <div><dt>Teléfono</dt><dd>${esc(cliente.telefono || '—')}</dd></div>
          <div><dt>Dirección</dt><dd>${esc(cliente.direccion || '—')}</dd></div>
          <div><dt>Tarifa</dt><dd>${esc(cliente.tarifa_nombre || 'Lista')}</dd></div>
          <div><dt>Vendedor</dt><dd>${esc(cliente.vendedor_nombre || '—')}</dd></div>
          <div><dt>Días de crédito</dt><dd>${fmtNum(cliente.dias_credito)}</dd></div>
          <div><dt>Límite</dt><dd>${money(cliente.limite_credito_cents)}</dd></div>
        </dl>
        <div class="caja-saldo">
          <span>Saldo pendiente</span>
          <strong>${money(saldo)}</strong>
          <small>${fmtBs(Math.round((saldo * empresa.tasa_cents) / 100))} al cambio del día</small>
        </div>
      `)}
      ${tarjeta(`
        ${cabeceraTarjeta('Últimos pagos')}
        ${tabla({
          columnas: [{ titulo: 'Fecha' }, { titulo: 'Monto' }, { titulo: 'Estado' }],
          filas: cliente.pagos.slice(0, 6).map((p) => `<tr>
            <td class="tenue">${esc(fmtFecha(p.fecha))}</td>
            <td>${p.moneda === 'VES' ? esc(fmtBs(p.monto_cents)) : esc(fmtUSD(p.monto_cents))}</td>
            <td>${badge(p.estado)}</td>
          </tr>`),
          vacio: 'Sin pagos registrados',
        })}
      `)}
    </div>
  </div>`;
  return layout({
    titulo: cliente.nombre, subtitulo: `${cliente.codigo} · ${esc(cliente.vendedor_nombre || 'sin vendedor')}`,
    activo: 'clientes', usuario, empresa, contenido,
    acciones: puedeCatalogo(usuario) ? `<a class="btn btn--fantasma" href="/clientes/${cliente.id}/editar">Editar ficha</a>` : '',
  });
}

// ---------------------------------------------------------------- vendedores

export function paginaVendedores({ vendedores, empresa, usuario }) {
  return layout({
    titulo: 'Vendedores', subtitulo: 'Cartera, cobros y efectividad de cada persona.',
    activo: 'vendedores', usuario, empresa,
    acciones: puedeCatalogo(usuario)
      ? `<a class="btn btn--primario" href="/vendedores/nuevo">${icon('mas', 'ico--xs')} Nuevo vendedor</a>` : '',
    contenido: `
    <div class="rejilla rejilla--kpi">
      ${kpi({ etiqueta: 'Venta del mes', icono: 'pedidos', valorHtml: money(vendedores.reduce((s, v) => s + v.venta_mes, 0), { fuerte: true }),
        pie: '<span class="tenue">Equipo completo</span>' })}
      ${kpi({ etiqueta: 'Cobrado', icono: 'check', tono: 'verde', valorHtml: money(vendedores.reduce((s, v) => s + v.cobrado_mes, 0), { fuerte: true }),
        pie: '<span class="tenue">Pagos verificados</span>' })}
      ${kpi({ etiqueta: 'Cartera', icono: 'cobranza', valorHtml: money(vendedores.reduce((s, v) => s + v.cartera, 0), { fuerte: true }),
        pie: '<span class="tenue">Saldo asignado</span>' })}
      ${kpi({ etiqueta: 'Vencido', icono: 'alerta', tono: 'ambar', valorHtml: money(vendedores.reduce((s, v) => s + v.vencido, 0), { fuerte: true }),
        pie: '<span class="tenue">Fuera de plazo</span>' })}
    </div>
    <div class="rejilla rejilla--2">
      ${vendedores.map((v) => tarjeta(`
        <div class="vendedor-cab">
          <span class="avatar">${esc(v.nombre.split(' ').map((p) => p[0]).slice(0, 2).join(''))}</span>
          <div><h2>${esc(v.nombre)}</h2><p class="tenue">${fmtNum(v.clientes)} clientes · ${esc(v.telefono || '')}</p></div>
          ${badge(v.vencido > 0 ? 'rechazado' : 'verificado', v.vencido > 0 ? 'Cartera vencida' : 'Al día')}
        </div>
        <dl class="datos datos--compacto">
          <div><dt>Venta del mes</dt><dd>${money(v.venta_mes)}</dd></div>
          <div><dt>Cobrado</dt><dd>${money(v.cobrado_mes)}</dd></div>
          <div><dt>Cartera</dt><dd>${money(v.cartera)}</dd></div>
          <div><dt>Vencido</dt><dd class="${v.vencido ? 'tono-rojo' : ''}">${money(v.vencido)}</dd></div>
        </dl>
        <div class="meta-vendedor">
          <div class="meta-vendedor__cab"><span>Cumplimiento de meta</span><strong>${v.cumplimiento.toFixed(0)}%</strong></div>
          ${barra(v.cumplimiento, v.cumplimiento >= 100 ? 'verde' : v.cumplimiento >= 60 ? 'azul' : 'ambar')}
          <small class="tenue">Meta mensual ${money(v.meta_mes_cents)}</small>
        </div>
      `)).join('')}
    </div>`,
  });
}

// ---------------------------------------------------------------- ajustes

// ---------------------------------------------------------------- formularios

function campo({ nombre, etiqueta, valor = '', tipo = 'text', requerido = false, placeholder = '', ayuda = '', ancho = '', soloLectura = false }) {
  return `<label class="campo ${ancho}"><span>${esc(etiqueta)}</span>
    <input type="${tipo}" name="${nombre}" value="${esc(valor)}"${requerido ? ' required' : ''}${soloLectura ? ' readonly' : ''}
      placeholder="${esc(placeholder)}"${tipo === 'number' ? ' step="1"' : ''}>
    ${ayuda ? `<small class="tenue">${esc(ayuda)}</small>` : ''}
  </label>`;
}

function selector({ nombre, etiqueta, opciones, valor, vacio = '' }) {
  return `<label class="campo"><span>${esc(etiqueta)}</span>
    <select name="${nombre}">
      ${vacio ? `<option value="">${esc(vacio)}</option>` : ''}
      ${opciones.map((o) => `<option value="${o.id}"${String(valor) === String(o.id) ? ' selected' : ''}>${esc(o.nombre)}</option>`).join('')}
    </select>
  </label>`;
}

export function paginaClienteForm({ cliente = null, tarifas, vendedores, empresa, usuario }) {
  const editando = Boolean(cliente);
  const contenido = `
  <form method="post" action="${editando ? `/clientes/${cliente.id}/editar` : '/clientes/nuevo'}">
    ${tarjeta(`
      ${cabeceraTarjeta(editando ? 'Editar cliente' : 'Nuevo cliente', '',
        editando ? 'El código no se modifica: identifica al cliente en el historial.' : 'El código debe ser único en la empresa.')}
      <div class="rejilla rejilla--3">
        ${campo({ nombre: 'codigo', etiqueta: 'Código', valor: cliente?.codigo || '', requerido: !editando, soloLectura: editando,
          placeholder: 'CL-019', ayuda: editando ? 'No editable: identifica al cliente en el historial' : '' })}
        ${campo({ nombre: 'nombre', etiqueta: 'Nombre o razón social', valor: cliente?.nombre || '', requerido: true })}
        ${campo({ nombre: 'rif', etiqueta: 'RIF', valor: cliente?.rif || '', placeholder: 'J-12345678-9' })}
      </div>
      <div class="rejilla rejilla--3">
        ${campo({ nombre: 'telefono', etiqueta: 'Teléfono', valor: cliente?.telefono || '' })}
        ${campo({ nombre: 'email', etiqueta: 'Correo', tipo: 'email', valor: cliente?.email || '' })}
        ${campo({ nombre: 'direccion', etiqueta: 'Dirección', valor: cliente?.direccion || '' })}
      </div>
      <div class="rejilla rejilla--3">
        ${selector({ nombre: 'tarifa_id', etiqueta: 'Tarifa de precio', opciones: tarifas, valor: cliente?.tarifa_id })}
        ${selector({ nombre: 'vendedor_id', etiqueta: 'Vendedor', opciones: vendedores, valor: cliente?.vendedor_id, vacio: 'Sin asignar' })}
        ${campo({ nombre: 'dias_credito', etiqueta: 'Días de crédito', tipo: 'number', valor: cliente?.dias_credito ?? 15, requerido: true })}
      </div>
      <div class="rejilla rejilla--3">
        ${campo({ nombre: 'limite', etiqueta: 'Límite de crédito (USD)', valor: cliente ? (cliente.limite_credito_cents / 100).toFixed(2) : '0,00',
          ayuda: 'Se guarda en dólares. Use coma o punto decimal.' })}
      </div>
      <div class="acciones-form">
        <a class="btn btn--fantasma" href="${editando ? `/clientes/${cliente.id}` : '/clientes'}">Cancelar</a>
        <button class="btn btn--primario" type="submit">${editando ? 'Guardar cambios' : 'Crear cliente'}</button>
      </div>
    `)}
  </form>`;
  return layout({
    titulo: editando ? `Editar ${cliente.nombre}` : 'Nuevo cliente',
    subtitulo: 'Datos comerciales y condiciones de crédito.',
    activo: 'clientes', usuario, empresa, contenido,
  });
}

export function paginaProductoForm({ empresa, usuario }) {
  const contenido = `
  <form method="post" action="/productos/nuevo">
    ${tarjeta(`
      ${cabeceraTarjeta('Nuevo producto', '', 'El precio de lista define la tarifa base; Mayor y Distribuidor heredan su descuento.')}
      <div class="rejilla rejilla--3">
        ${campo({ nombre: 'sku', etiqueta: 'SKU', requerido: true, placeholder: 'ALI-021' })}
        ${campo({ nombre: 'nombre', etiqueta: 'Nombre', requerido: true, placeholder: 'Café instantáneo 200 g' })}
        ${campo({ nombre: 'categoria', etiqueta: 'Categoría', placeholder: 'Alimentos' })}
      </div>
      <div class="rejilla rejilla--3">
        ${campo({ nombre: 'unidad', etiqueta: 'Unidad', valor: 'UND', requerido: true })}
        ${campo({ nombre: 'costo', etiqueta: 'Costo (USD)', placeholder: '0,00' })}
        ${campo({ nombre: 'precio', etiqueta: 'Precio de lista (USD)', requerido: true, placeholder: '0,00' })}
      </div>
      <div class="rejilla rejilla--3">
        ${campo({ nombre: 'stock_min', etiqueta: 'Mínimo de existencia', tipo: 'number', valor: 0 })}
        ${campo({ nombre: 'stock_inicial', etiqueta: 'Existencia inicial', tipo: 'number', valor: 0, ayuda: 'Entra al depósito principal' })}
      </div>
      <div class="acciones-form">
        <a class="btn btn--fantasma" href="/inventario">Cancelar</a>
        <button class="btn btn--primario" type="submit">Crear producto</button>
      </div>
    `)}
  </form>`;
  return layout({
    titulo: 'Nuevo producto', subtitulo: 'Catálogo y precio base.',
    activo: 'inventario', usuario, empresa, contenido,
  });
}

export function paginaVendedorForm({ empresa, usuario }) {
  const contenido = `
  <form method="post" action="/vendedores/nuevo">
    ${tarjeta(`
      ${cabeceraTarjeta('Nuevo vendedor', '', 'La meta mensual alimenta el cumplimiento del Centro de Control.')}
      <div class="rejilla rejilla--2">
        ${campo({ nombre: 'nombre', etiqueta: 'Nombre', requerido: true })}
        ${campo({ nombre: 'telefono', etiqueta: 'Teléfono' })}
      </div>
      ${campo({ nombre: 'meta', etiqueta: 'Meta mensual (USD)', placeholder: '0,00' })}
      <div class="acciones-form">
        <a class="btn btn--fantasma" href="/vendedores">Cancelar</a>
        <button class="btn btn--primario" type="submit">Crear vendedor</button>
      </div>
    `)}
  </form>`;
  return layout({
    titulo: 'Nuevo vendedor', subtitulo: 'Cartera y metas.', activo: 'vendedores', usuario, empresa, contenido,
  });
}

export function paginaUsuarioForm({ empresa, usuario }) {
  const roles = [
    { id: 'admin', nombre: 'Administrador' },
    { id: 'administracion', nombre: 'Administración' },
    { id: 'vendedor', nombre: 'Vendedor' },
    { id: 'despacho', nombre: 'Despacho' },
  ];
  const contenido = `
  <form method="post" action="/usuarios/nuevo">
    ${tarjeta(`
      ${cabeceraTarjeta('Nuevo usuario', '', 'Cada persona entra con su propio correo y clave.')}
      <div class="rejilla rejilla--2">
        ${campo({ nombre: 'nombre', etiqueta: 'Nombre completo', requerido: true })}
        ${campo({ nombre: 'email', etiqueta: 'Correo', tipo: 'email', requerido: true })}
      </div>
      <div class="rejilla rejilla--2">
        ${selector({ nombre: 'rol', etiqueta: 'Rol', opciones: roles, valor: 'administracion' })}
        ${campo({ nombre: 'password', etiqueta: 'Contraseña', tipo: 'password', requerido: true,
          ayuda: 'Mínimo 8 caracteres y al menos un número.' })}
      </div>
      <div class="acciones-form">
        <a class="btn btn--fantasma" href="/ajustes">Cancelar</a>
        <button class="btn btn--primario" type="submit">Crear usuario</button>
      </div>
    `)}
  </form>`;
  return layout({
    titulo: 'Nuevo usuario', subtitulo: 'Accesos y roles.', activo: 'ajustes', usuario, empresa, contenido,
  });
}
export function paginaAjustes({ empresa, cuentas, usuarios, usuario, movimientos = [] }) {
  return layout({
    titulo: 'Ajustes', subtitulo: 'Tasa del día, cuentas y accesos.',
    activo: 'ajustes', usuario, empresa,
    acciones: puedeUsuarios(usuario)
      ? `<a class="btn btn--primario" href="/usuarios/nuevo">${icon('mas', 'ico--xs')} Nuevo usuario</a>` : '',
    contenido: `
    <div class="rejilla rejilla--2">
      ${tarjeta(`
        ${cabeceraTarjeta('Tasa BCV', '', 'Se aplica a precios, pedidos y cobros nuevos.')}
        <p class="tasa-grande">Bs ${fmtTasa(empresa.tasa_cents)} <small>/ USD</small></p>
        <p class="tenue">Última actualización: ${esc(fmtFecha(empresa.tasa_fecha))}</p>
        <form class="fila-form" method="post" action="/ajustes/tasa">
          <input type="text" name="tasa" inputmode="decimal" placeholder="Ej. 100,00" required aria-label="Nueva tasa">
          <button class="btn btn--primario" type="submit">Actualizar tasa</button>
        </form>
        <p class="tenue pie-nota">Los documentos emitidos conservan la tasa con la que se crearon.</p>
      `)}
      ${tarjeta(`
        ${cabeceraTarjeta('Tesorería', '', 'Saldo por cuenta, con movimientos verificados.')}
        ${tabla({
          columnas: [{ titulo: 'Cuenta' }, { titulo: 'Tipo' }, { titulo: 'Moneda' }, { titulo: 'Saldo', clase: 'num' }],
          filas: cuentas.map((c) => `<tr>
            <td><strong>${esc(c.nombre)}</strong></td>
            <td class="tenue">${esc(c.tipo)}</td>
            <td><span class="chip chip--suave">${esc(c.moneda)}</span></td>
            <td class="num">${c.moneda === 'USD' ? money(c.saldo_cents) : esc(fmtBs(c.saldo_cents))}</td>
          </tr>`),
        })}
      `)}
    </div>
    ${tarjeta(`
      ${cabeceraTarjeta('Últimos movimientos de tesorería', '', 'Solo entran los cobros verificados.')}
      ${tabla({
        columnas: [{ titulo: 'Fecha' }, { titulo: 'Cuenta' }, { titulo: 'Concepto' }, { titulo: 'Monto', clase: 'num' }],
        filas: movimientos.map((m) => `<tr>
          <td class="tenue">${esc(fmtFecha(m.fecha))}</td>
          <td>${esc(m.cuenta_nombre)}</td>
          <td class="tenue">${esc(m.descripcion || '—')}</td>
          <td class="num ${m.tipo === 'ingreso' ? 'tono-verde' : 'tono-rojo'}">
            ${m.moneda === 'VES' ? esc(fmtBs(m.monto_cents)) : esc(fmtUSD(m.monto_cents))}
          </td>
        </tr>`),
        vacio: 'Todavía no hay movimientos',
      })}
    `)}
    ${tarjeta(`
      ${cabeceraTarjeta('Usuarios', `<span class="chip chip--suave">${usuarios.length}</span>`, 'Cada persona con su propio acceso y rol.')}
      ${tabla({
        columnas: [{ titulo: 'Nombre' }, { titulo: 'Correo' }, { titulo: 'Rol' }, { titulo: 'Estado' }],
        filas: usuarios.map((u) => `<tr>
          <td><strong>${esc(u.nombre)}</strong></td>
          <td class="tenue">${esc(u.email)}</td>
          <td><span class="chip chip--suave">${esc(u.rol)}</span></td>
          <td>${u.activo ? badge('verificado', 'Activo') : badge('anulado', 'Inactivo')}</td>
        </tr>`),
      })}
    `)}`,
  });
}
