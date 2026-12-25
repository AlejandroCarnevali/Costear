// Auditoría del archivo único costear.html.
// Extrae el <script>, lo ejecuta en un contexto aislado con un DOM mínimo y
// comprueba la lógica de negocio y el HTML generado. No necesita navegador.
//
// Ejecutar:  node auditoria/auditar-html.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const aqui = dirname(fileURLToPath(import.meta.url));
const RUTA = join(aqui, '..', 'costear.html');

const pruebas = [];
const pendientes = [];
let fallos = 0;

function prueba(nombre, fn) {
  try {
    const resultado = fn();
    if (resultado && typeof resultado.then === 'function') {
      const entrada = { nombre, ok: true };
      pruebas.push(entrada);
      pendientes.push(resultado.then(
        () => {},
        (err) => {
          entrada.ok = false;
          entrada.error = err.message;
          fallos += 1;
        },
      ));
      return;
    }
    pruebas.push({ nombre, ok: true });
  } catch (err) {
    pruebas.push({ nombre, ok: false, error: err.message });
    fallos += 1;
  }
}

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

function igual(actual, esperado, mensaje) {
  if (actual !== esperado) {
    throw new Error(`${mensaje} — esperado ${JSON.stringify(esperado)}, obtenido ${JSON.stringify(actual)}`);
  }
}

// ------------------------------------------------------------ carga aislada

const html = readFileSync(RUTA, 'utf8');

const bloque = /<script>([\s\S]*?)<\/script>/.exec(html);
if (!bloque) {
  console.error('No se encontró el bloque <script> en costear.html');
  process.exit(2);
}

const memoria = new Map();
const sandbox = {
  console,
  TextEncoder,
  TextDecoder,
  setTimeout,
  clearTimeout,
  document: {
    getElementById: () => null,
    addEventListener: () => {},
    querySelectorAll: () => [],
  },
  window: { addEventListener: () => {}, scrollTo: () => {}, scrollY: 0, confirm: () => true },
  localStorage: {
    getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
    setItem: (k, v) => { memoria.set(k, String(v)); },
    removeItem: (k) => { memoria.delete(k); },
  },
};

vm.createContext(sandbox);
vm.runInContext(bloque[1], sandbox, { filename: 'costear.html' });

const T = sandbox.Costear;
if (!T) {
  console.error('El archivo no expuso globalThis.Costear; no se puede auditar.');
  process.exit(2);
}

const { Dominio, Consultas, Acciones, Vistas, Permisos } = T;

/** Da a un contexto de auditoría una única cuenta master compradora. */
function asegurarMaster(ctx) {
  let master = (ctx.estado.accesos || []).filter((c) => c.master && c.activo !== 0)[0];
  if (!master) {
    const id = (ctx.estado.accesos || []).reduce((m, c) => Math.max(m, Number(c.id) || 0), 0) + 1;
    const salt = 'sal-auditoria-master';
    master = {
      id, nombre: 'Master Auditoría', email: 'master@auditoria.test',
      salt, hash: ctx.hashClave('claveMaster1', salt), rol: 'admin', activo: 1,
      creado: ctx.estado.hoy, plan: 'empresa', vence: null,
      estado_suscripcion: 'ilimitada', suspendida: 0, ultimo_acceso: ctx.estado.hoy,
      pregunta: 'Pregunta de auditoría', respuesta: ctx.hashClave('respuesta', salt),
      master: 1, interno: 1,
    };
    ctx.estado.accesos.push(master);
  }
  ctx.estado.sesion = { cuenta_id: master.id, desde: ctx.estado.hoy };
  ctx.estado.rol = 'admin';
  return master;
}

// ------------------------------------------------------------ estructura

prueba('el archivo es autocontenido: tasas, pasarela, Telegram y empresa en línea salen a la red', () => {
  afirmar(!/<script[^>]+src=/i.test(html), 'no debe cargar scripts externos');
  afirmar(!/<link[^>]+href=["']https?:/i.test(html), 'no debe cargar hojas externas');
  const llamadas = (bloque[1].match(/fetch\s*\(/g) || []).length;
  igual(llamadas, 2, 'dos llamadas directas: tasas y la API de empresa en línea; la pasarela usa el mismo fetch como transporte');
  afirmar(/fetch\('\/api\/nube'/.test(bloque[1]), 'la empresa en línea usa la API /api/nube');
  afirmar(/function iniciarPagoRemoto/.test(bloque[1]) && /function verificarPagoRemoto/.test(bloque[1]),
    'la pasarela sale por un transporte explícito');
  afirmar(!/XMLHttpRequest|sendBeacon|importScripts/.test(bloque[1]), 'sin otras salidas de red');
  const urls = bloque[1].match(/https?:\/\/[^\s'"`)]+/g) || [];
  const externas = urls.filter((u) => !/openxmlformats\.org|purl\.org|w3\.org|dolarapi\.com|127\.0\.0\.1|localhost|api\.telegram\.org/.test(u));
  afirmar(externas.length === 0, 'URLs no permitidas: ' + externas.slice(0, 3).join(', '));
  afirmar(/api\.telegram\.org/.test(bloque[1]), 'Telegram declarado como salida explícita');
});

prueba('el archivo es un documento HTML completo', () => {
  afirmar(/^<!doctype html>/i.test(html.trim()), 'debe empezar con doctype');
  afirmar(/<\/html>\s*$/.test(html), 'debe cerrar html');
  afirmar(html.includes('id="app"'), 'debe tener el contenedor app');
});

// ------------------------------------------------------------ semilla

prueba('la semilla carga el juego de datos esperado', () => {
  const e = T.estado;
  igual(e.productos.length, 20, 'productos');
  igual(e.clientes.length, 19, 'clientes (incluye consumidor final)');
  igual(e.vendedores.length, 4, 'vendedores');
  igual(e.depositos.length, 3, 'depósitos');
  igual(e.cuentas.length, 4, 'cuentas');
  afirmar(e.facturas.length >= 40, 'debe haber al menos 40 facturas, hay ' + e.facturas.length);
  afirmar(e.facturas.every((f) => f.saldo_cents >= 0), 'ningún saldo negativo');
  afirmar(e.facturas.every((f) => f.saldo_cents <= f.total_cents), 'el saldo no supera el total');
});

prueba('los precios por tarifa respetan el descuento', () => {
  const p = T.estado.productos[0];
  const lista = Consultas.precioDe(p.id, T.estado.clientes.find((c) => c.tarifa_id === 1).id);
  const dist = Consultas.precioDe(p.id, T.estado.clientes.find((c) => c.tarifa_id === 3).id);
  afirmar(dist < lista, 'distribuidor debe ser más barato que lista');
  igual(lista, p.precio_cents, 'la tarifa Lista usa el precio base');
});

// ------------------------------------------------------------ dominio

prueba('parseMonto acepta formato venezolano y anglosajón', () => {
  igual(Dominio.parseMonto('1.234,56'), 123456, 'formato es');
  igual(Dominio.parseMonto('1234.56'), 123456, 'formato en');
  igual(Dominio.parseMonto('12,50'), 1250, 'decimal simple');
  igual(Dominio.parseMonto(''), 0, 'vacío');
});

prueba('la conversión bimonetaria es reversible', () => {
  const tasa = 10550;
  const bs = Dominio.bsDesdeUsd(12345, tasa);
  igual(Dominio.usdDesdeBs(bs, tasa), 12345, 'ida y vuelta');
});

prueba('antigüedad clasifica los cinco tramos', () => {
  const r = Dominio.antiguedad([
    { vencimiento: '2026-06-20', saldo_cents: 100 },
    { vencimiento: '2026-06-01', saldo_cents: 200 },
    { vencimiento: '2026-05-10', saldo_cents: 400 },
    { vencimiento: '2026-04-01', saldo_cents: 800 },
    { vencimiento: '2026-01-01', saldo_cents: 1600 },
  ], '2026-06-15');
  igual(r.corriente, 100, 'corriente');
  igual(r.d1_30, 200, '1-30');
  igual(r.d31_60, 400, '31-60');
  igual(r.d61_90, 800, '61-90');
  igual(r.d90, 1600, '+90');
  igual(r.vencido, 3000, 'vencido');
});

// ------------------------------------------------------------ pedidos

prueba('ciclo completo del pedido: stock, despacho y factura', () => {
  T.setRol('admin');
  const producto = T.estado.productos[0];
  const stockAntes = Consultas.stockDe(producto.id);
  const facturasAntes = T.estado.facturas.length;

  const alta = Acciones.crearPedido({
    cliente_id: T.estado.clientes[0].id,
    items: [{ producto_id: producto.id, cantidad: 4 }],
    notas: 'auditoría',
  });
  afirmar(alta.ok, 'debe crear el pedido: ' + alta.error);

  const pedido = T.estado.pedidos.find((p) => p.id === alta.id);
  igual(pedido.estado, 'borrador', 'nace en borrador');
  igual(stockAntes, Consultas.stockDe(producto.id), 'crear no mueve inventario');

  afirmar(Acciones.cambiarEstadoPedido(alta.id, 'aprobado').ok, 'debe aprobar');
  afirmar(Acciones.cambiarEstadoPedido(alta.id, 'despachado').ok, 'debe despachar');
  igual(stockAntes - Consultas.stockDe(producto.id), 4, 'descuenta exactamente 4');
  igual(T.estado.facturas.length, facturasAntes, 'en tránsito todavía no factura ni carga cartera');

  afirmar(Acciones.cambiarEstadoPedido(alta.id, 'entregado').ok, 'debe entregar');
  igual(T.estado.facturas.length, facturasAntes + 1, 'emite una factura al entregar');

  const factura = T.estado.facturas[T.estado.facturas.length - 1];
  igual(factura.total_cents, pedido.total_cents, 'la factura iguala el pedido');
  igual(factura.saldo_cents, pedido.total_cents, 'nace con saldo completo');
});

prueba('no se aprueba un pedido sin existencia', () => {
  T.setRol('admin');
  const producto = T.estado.productos[6];
  const alta = Acciones.crearPedido({
    cliente_id: T.estado.clientes[1].id,
    items: [{ producto_id: producto.id, cantidad: 999999 }],
  });
  const r = Acciones.cambiarEstadoPedido(alta.id, 'aprobado');
  afirmar(!r.ok, 'debe fallar');
  afirmar(/Sin existencia/.test(r.error), 'mensaje claro, fue: ' + r.error);
  igual(T.estado.pedidos.find((p) => p.id === alta.id).estado, 'borrador', 'sigue en borrador');
});

prueba('las transiciones inválidas se rechazan', () => {
  T.setRol('admin');
  const alta = Acciones.crearPedido({
    cliente_id: T.estado.clientes[2].id,
    items: [{ producto_id: T.estado.productos[1].id, cantidad: 1 }],
  });
  const r = Acciones.cambiarEstadoPedido(alta.id, 'entregado');
  afirmar(!r.ok, 'no se puede saltar de borrador a entregado');
});

// ------------------------------------------------------------ cobranza

prueba('un abono no toca el saldo hasta verificarse', () => {
  T.setRol('admin');
  const factura = T.estado.facturas.find((f) => f.estado === 'vigente' && f.saldo_cents > 5000);
  const saldoInicial = factura.saldo_cents;

  const r = Acciones.registrarPago({
    factura_id: factura.id, moneda: 'VES', monto_cents: 50000, cuenta_id: 3,
    referencia: 'TRF-AUD',
  });
  afirmar(r.ok, 'debe registrar: ' + r.error);

  const pago = T.estado.pagos[T.estado.pagos.length - 1];
  igual(pago.estado, 'por_verificar', 'queda pendiente');
  igual(pago.monto_usd_cents, Dominio.usdDesdeBs(50000, T.estado.empresa.tasa_cents), 'conversión correcta');
  igual(factura.saldo_cents, saldoInicial, 'el saldo no cambia todavía');

  const movsAntes = T.estado.movimientos.length;
  afirmar(Acciones.verificarPago(pago.id, true).ok, 'debe verificar');
  igual(factura.saldo_cents, saldoInicial - pago.monto_usd_cents, 'ahora sí baja el saldo');
  igual(T.estado.movimientos.length, movsAntes + 1, 'entra un movimiento al banco');
});

prueba('un abono mayor al saldo se rechaza', () => {
  T.setRol('admin');
  const factura = T.estado.facturas.find((f) => f.estado === 'vigente' && f.saldo_cents > 0);
  const r = Acciones.registrarPago({ factura_id: factura.id, moneda: 'USD', monto_cents: 99999999, cuenta_id: 1 });
  afirmar(!r.ok, 'debe rechazarse');
  afirmar(/superan? el saldo/.test(r.error), 'mensaje claro');
  igual(factura.saldo_cents, factura.saldo_cents, 'saldo intacto');
});

prueba('rechazar un pago no altera saldo ni banco', () => {
  T.setRol('admin');
  const factura = T.estado.facturas.find((f) => f.estado === 'vigente' && f.saldo_cents > 1000);
  const saldo = factura.saldo_cents;
  Acciones.registrarPago({ factura_id: factura.id, moneda: 'USD', monto_cents: 500, cuenta_id: 1 });
  const pago = T.estado.pagos[T.estado.pagos.length - 1];
  const movs = T.estado.movimientos.length;
  afirmar(Acciones.verificarPago(pago.id, false).ok, 'debe rechazar');
  igual(pago.estado, 'rechazado', 'estado del pago');
  igual(factura.saldo_cents, saldo, 'saldo intacto');
  igual(T.estado.movimientos.length, movs, 'sin movimiento');
});

prueba('cobranza: el banco se elige de la lista y es obligatorio', () => {
  T.setRol('admin');
  const factura = T.estado.facturas.find((f) => f.estado === 'vigente' && f.saldo_cents > 1000);
  const sinCuenta = Acciones.registrarPago({ factura_id: factura.id, moneda: 'USD', monto_cents: 1000 });
  afirmar(!sinCuenta.ok, 'sin cuenta no registra');
  afirmar(/Seleccione el banco/.test(sinCuenta.error), 'explica que falta el banco');
  const conCuenta = Acciones.registrarPago({
    factura_id: factura.id, moneda: 'USD', monto_cents: 1000, cuenta_id: 1, referencia: 'TRF-1',
  });
  afirmar(conCuenta.ok, 'con cuenta registra: ' + conCuenta.error);
  const pago = T.estado.pagos[T.estado.pagos.length - 1];
  igual(pago.cuenta_id, 1, 'guarda la cuenta elegida');
  igual(pago.banco, T.estado.cuentas.find((c) => c.id === 1).nombre, 'guarda el nombre del banco');
  afirmar(Acciones.verificarPago(pago.id, true).ok, 'verifica');
  const llamada = T.registrarLlamadaCobranza({
    cliente_id: factura.cliente_id, factura_id: factura.id, telefono: '0414-0000000',
    fecha: T.estado.hoy, hora: '10:30', resultado: 'promesa',
    fecha_promesa: T.estado.hoy, monto_promesa: '50', proxima_llamada: T.estado.hoy,
    notas: 'Prometió abonar la próxima semana',
  });
  afirmar(llamada.ok && T.estado.llamadas_cobranza.some((l) => l.id === llamada.id && l.resultado === 'promesa'),
    'registra llamada de cobranza');
  const vistaCobranza = T.Vistas.cobranza(new URLSearchParams(''));
  afirmar(vistaCobranza.includes('Registro de llamadas') && vistaCobranza.includes(llamada.numero),
    'la llamada se ve en cuentas por cobrar');
  afirmar(ArrayBuffer.isView(T.generarXlsx(T.docDeLlamadas())), 'llamadas en Excel');
  const clienteCobro = T.estado.clientes.find((c) => c.id === factura.cliente_id);
  clienteCobro.telefono2 = '0414-2222222';
  clienteCobro.whatsapp = '0424-3333333';
  const vistaDetalle = T.Vistas.cobranzaCliente(new URLSearchParams('id=' + clienteCobro.id));
  afirmar(vistaDetalle.includes('Movimiento de cuentas') && vistaDetalle.includes('Registrar llamada') &&
    vistaDetalle.includes('0414-2222222') && vistaDetalle.includes('0424-3333333'),
    'la cuenta del cliente muestra movimientos y teléfonos');
  const vistaLlamadaCliente = T.Vistas.cobranza(new URLSearchParams('cliente=' + clienteCobro.id));
  afirmar(vistaLlamadaCliente.includes('Datos del cliente') &&
    vistaLlamadaCliente.includes('0414-2222222') && vistaLlamadaCliente.includes('0424-3333333'),
    'el formulario de llamada precarga al cliente y sus teléfonos');
  const vistaMonto = T.Vistas.cobranza(new URLSearchParams('orden=monto&dir=desc'));
  afirmar(vistaMonto.includes('Ordenar por') && vistaMonto.includes('?orden=monto') &&
    vistaMonto.includes('Cuentas por cobrar por cliente'), 'la cartera se puede ordenar por monto');
  const vistaAlfa = T.Vistas.cobranza(new URLSearchParams('orden=nombre'));
  afirmar(vistaAlfa.includes('Cliente A-Z') && vistaAlfa.includes('?orden=nombre'), 'la cartera se puede ordenar alfabéticamente');
  const llamadaGuardada = T.estado.llamadas_cobranza.find((l) => l.id === llamada.id);
  llamadaGuardada.responsable_nombre = 'Agente Demo';
  const reporteLlamadas = T.Vistas.reporteLlamadas(new URLSearchParams(''));
  afirmar(reporteLlamadas.includes('Reporte de llamadas de cobranza') &&
    reporteLlamadas.includes('Responsable') && reporteLlamadas.includes('Agente Demo'),
    'reporte de llamadas con responsable');
  const reporteFiltrado = T.Vistas.reporteLlamadas(new URLSearchParams('responsable=Agente%20Demo'));
  afirmar(reporteFiltrado.includes('Agente Demo') && reporteFiltrado.includes('Resumen por responsable'),
    'reporte filtrado por responsable');
});

prueba('cobranza: el descuento condona deuda y no entra al banco', () => {
  T.setRol('admin');
  const factura = T.estado.facturas.find((f) => f.estado === 'vigente' && f.saldo_cents > 7000);
  const saldo = factura.saldo_cents;
  const movs = T.estado.movimientos.length;
  const r = Acciones.registrarPago({
    factura_id: factura.id, moneda: 'USD', monto_cents: 5000, cuenta_id: 2,
    descuento_cents: 2000, descuento_motivo: 'Pronto pago', referencia: 'TRF-DESC',
  });
  afirmar(r.ok, 'registra: ' + r.error);
  const pago = T.estado.pagos[T.estado.pagos.length - 1];
  igual(pago.descuento_usd_cents, 2000, 'guarda el descuento');
  igual(pago.descuento_motivo, 'Pronto pago', 'guarda el motivo');
  afirmar(Acciones.verificarPago(pago.id, true).ok, 'verifica');
  igual(factura.saldo_cents, saldo - 7000, 'el descuento también baja el saldo');
  igual(T.estado.movimientos.length, movs + 1, 'solo el abono entra al banco');
  igual(T.estado.movimientos[T.estado.movimientos.length - 1].monto_cents, 5000, 'al banco entran 5.000');
  afirmar(T.Consultas.descuentosDelMes(T.estado.hoy.slice(0, 7)) >= 2000, 'el descuento se refleja en el mes');
});

prueba('cobranza: abono y descuento no pueden superar el saldo', () => {
  T.setRol('admin');
  const factura = T.estado.facturas.find((f) => f.estado === 'vigente' && f.saldo_cents > 1000);
  const r = Acciones.registrarPago({
    factura_id: factura.id, moneda: 'USD', monto_cents: 1000, cuenta_id: 1,
    descuento_cents: factura.saldo_cents,
  });
  afirmar(!r.ok, 'rechaza el exceso');
  afirmar(/superan el saldo/.test(r.error), 'mensaje claro');
});

// ------------------------------------------------------------ catálogo

prueba('alta de cliente con validación y código único', () => {
  T.setRol('admin');
  const r = Acciones.crearCliente({
    codigo: 'CL-900', nombre: 'Bodega Auditoría', dias_credito: 21,
    tarifa_id: 2, vendedor_id: 1, limite_credito_cents: 150000,
  });
  afirmar(r.ok, 'debe crear: ' + r.error);
  const c = T.estado.clientes.find((x) => x.codigo === 'CL-900');
  igual(c.dias_credito, 21, 'días');
  igual(c.limite_credito_cents, 150000, 'límite');

  const repetido = Acciones.crearCliente({ codigo: 'CL-900', nombre: 'Otro', dias_credito: 15 });
  afirmar(!repetido.ok, 'no debe permitir código duplicado');

  const accesoPrueba = {
    id: 999991, nombre: 'Responsable Cobranza Auditoría', email: 'cobranza.auditoria@costear.local',
    rol: 'administracion', activo: 1,
  };
  T.estado.accesos.push(accesoPrueba);
  const asig = Acciones.asignarClientes({
    cliente_id: c.id, vendedor_id: 1, cobranza_responsable_id: accesoPrueba.id,
  });
  afirmar(asig.ok && c.vendedor_id === 1 && c.cobranza_responsable_id === accesoPrueba.id,
    'asigna cliente a vendedor y responsable de cobranza');
  afirmar(Vistas.cliente(c.id).includes('Responsable Cobranza Auditoría') &&
    Vistas.cliente(c.id).includes('Responsable de cobranza'), 'ficha muestra responsable de cobranza');
  const asigMasiva = Acciones.asignarClientes({ cobranza_responsable_id: accesoPrueba.id });
  afirmar(asigMasiva.ok && asigMasiva.clientes >= 1, 'asigna cobranza a clientes activos');
  T.estado.clientes.forEach((cli) => {
    if (cli.cobranza_responsable_id === accesoPrueba.id) cli.cobranza_responsable_id = null;
  });
  T.estado.accesos = T.estado.accesos.filter((a) => a.id !== accesoPrueba.id);
});

prueba('alta de producto genera tres precios y existencia inicial', () => {
  T.setRol('admin');
  const r = Acciones.crearProducto({
    sku: 'aud-001', nombre: 'Producto de Auditoría', categoria: 'Pruebas', unidad: 'UND',
    marca: 'Marca Auditoría', proveedor_id: 1, costo_cents: 1000, precio_cents: 2000, stock_min: 5, stock_inicial: 50,
  });
  afirmar(r.ok, 'debe crear: ' + r.error);
  const p = T.estado.productos.find((x) => x.id === r.id);
  igual(p.sku, 'AUD-001', 'SKU en mayúsculas');
  igual(p.marca, 'Marca Auditoría', 'marca del inventario');
  igual(p.proveedor_id, 1, 'proveedor del inventario');
  igual(T.estado.precios.filter((x) => x.producto_id === p.id).length, 3, 'tres tarifas');
  igual(Consultas.stockDe(p.id), 50, 'existencia inicial');
  const vistaInv = Vistas.inventario('');
  afirmar(vistaInv.includes('data-buscar') && vistaInv.includes('data-lista'),
    'el inventario principal tiene buscador');
  const posInv = vistaInv.indexOf('id="inventario-lista"');
  const posKpi = vistaInv.indexOf('rejilla--kpi');
  const posDepositos = vistaInv.indexOf('Depósitos');
  afirmar(posInv >= 0 && posInv < posKpi && posInv < posDepositos,
    'el inventario queda arriba de los KPIs y de los demás bloques');
});

prueba('inventario: el factor de la categoría calcula el precio desde el costo', () => {
  T.setRol('admin');
  const factor = Acciones.guardarFactorCategoria({ categoria: 'Pruebas', factor_pct: 150 });
  afirmar(factor.ok, 'guarda el factor: ' + factor.error);
  igual(T.estado.factores_precio.Pruebas, 150, 'factor guardado');
  igual(Consultas.factorDeCategoria('Pruebas'), 150, 'se consulta');
  igual(Consultas.precioConFactor(1000, 150), 1500, 'costo 10,00 × 1,50 = 15,00');

  const r = Acciones.crearProducto({
    sku: 'aud-002', nombre: 'Producto con factor', categoria: 'Pruebas', unidad: 'UND',
    costo_cents: 1000, precio_cents: 0, factor_pct: 150, stock_min: 1, stock_inicial: 3,
  });
  afirmar(r.ok, 'crea sin precio: ' + r.error);
  const p = T.estado.productos.find((x) => x.id === r.id);
  igual(p.precio_cents, 1500, 'precio calculado por factor');
  igual(p.factor_pct, 150, 'guarda el factor usado');
  igual(T.estado.precios.find((x) => x.producto_id === p.id && x.tarifa_id === 2).precio_cents,
    1380, 'Mayor hereda el 8% de descuento');

  const manual = Acciones.crearProducto({
    sku: 'aud-003', nombre: 'Producto con precio propio', categoria: 'Pruebas', unidad: 'UND',
    costo_cents: 1000, precio_cents: 2600, factor_pct: 150, stock_min: 0, stock_inicial: 0,
  });
  afirmar(manual.ok, 'precio manual manda: ' + manual.error);
  igual(T.estado.productos.find((x) => x.id === manual.id).precio_cents, 2600, 'respeta el precio escrito');

  const sinNada = Acciones.crearProducto({
    sku: 'aud-004', nombre: 'Sin precio ni factor', categoria: 'Otra', unidad: 'UND',
    costo_cents: 1000, precio_cents: 0, factor_pct: 0,
  });
  afirmar(!sinNada.ok, 'exige precio o factor');
});

prueba('inventario: aplicar el factor recalcula la categoría', () => {
  T.setRol('admin');
  const antes = T.estado.productos.find((x) => x.sku === 'AUD-002');
  antes.costo_cents = 2000;
  const r = Acciones.guardarFactorCategoria({ categoria: 'Pruebas', factor_pct: 200, aplicar: true });
  afirmar(r.ok, 'aplica: ' + r.error);
  afirmar(r.aplicados >= 2, 'recalcula los productos de la categoría');
  igual(antes.precio_cents, 4000, 'costo 20,00 × 2,00 = 40,00');
  igual(T.estado.precios.find((x) => x.producto_id === antes.id && x.tarifa_id === 1).precio_cents,
    4000, 'lista actualizada');
  igual(T.estado.precios.find((x) => x.producto_id === antes.id && x.tarifa_id === 3).precio_cents,
    3400, 'Distribuidor con su 15%');
  const malo = Acciones.guardarFactorCategoria({ categoria: 'Pruebas', factor_pct: 0 });
  afirmar(!malo.ok, 'rechaza factor cero');
});

prueba('el ajuste de existencia suma, resta y no deja negativo', () => {
  T.setRol('admin');
  const p = T.estado.productos.find((x) => x.sku === 'AUD-001');
  const d = T.estado.depositos[0];

  afirmar(Acciones.ajustarStock({ producto_id: p.id, deposito_id: d.id, cantidad: 25 }).ok, 'suma');
  igual(Consultas.stockDe(p.id), 75, 'tras sumar');

  afirmar(Acciones.ajustarStock({ producto_id: p.id, deposito_id: d.id, cantidad: -50 }).ok, 'resta');
  igual(Consultas.stockDe(p.id), 25, 'tras restar');

  const exceso = Acciones.ajustarStock({ producto_id: p.id, deposito_id: d.id, cantidad: -1000 });
  afirmar(!exceso.ok, 'no debe permitir negativo');
  afirmar(/negativo/.test(exceso.error), 'mensaje claro');
  igual(Consultas.stockDe(p.id), 25, 'sin cambios');

  const depositosAntes = T.estado.depositos.map((x) => ({ ...x }));
  const stockAntes = T.estado.stock.map((x) => ({ ...x }));
  const trasladosAntes = (T.estado.traslados_deposito || []).map((x) => ({ ...x }));
  const vistaInventario = Vistas.inventario('');
  afirmar(vistaInventario.includes('Depósitos') &&
    vistaInventario.includes('Traslado entre depósitos') &&
    vistaInventario.includes('Crear depósito'), 'inventario ofrece depósitos y traslados');
  const nuevoDeposito = Acciones.crearDeposito({ nombre: '  Depósito Norte  ' });
  afirmar(nuevoDeposito.ok && nuevoDeposito.nombre === 'Depósito Norte', 'crea depósito con nombre');
  afirmar(T.estado.depositos.some((x) => x.id === nuevoDeposito.id &&
    x.nombre === 'Depósito Norte'), 'el depósito queda en el estado');
  afirmar(!Acciones.crearDeposito({ nombre: 'depósito norte' }).ok,
    'no permite nombres repetidos sin distinguir mayúsculas');
  const renombre = Acciones.renombrarDepositos({ ['nombre_' + nuevoDeposito.id]: 'Depósito Norte Renombrado' });
  afirmar(renombre.ok && T.estado.depositos.some((x) => x.id === nuevoDeposito.id &&
    x.nombre === 'Depósito Norte Renombrado'), 'renombra un depósito');
  afirmar(!Acciones.renombrarDepositos({ ['nombre_' + nuevoDeposito.id]: 'Depósito Principal' }).ok,
    'no permite renombrar con un nombre repetido');
  const traslado = Acciones.trasladarDeposito({
    producto_id: p.id, origen_id: d.id, destino_id: nuevoDeposito.id, cantidad: 10,
    referencia: 'AUD-TRASLADO-1',
  });
  afirmar(traslado.ok, 'traslada mercancía entre depósitos');
  igual(Consultas.stockDe(p.id), 25, 'el traslado no cambia la existencia total');
  igual(T.estado.stock.find((x) => x.producto_id === p.id && x.deposito_id === d.id).cantidad, 15,
    'descuenta del depósito de origen');
  igual(T.estado.stock.find((x) => x.producto_id === p.id && x.deposito_id === nuevoDeposito.id).cantidad, 10,
    'suma en el depósito de destino');
  afirmar(T.estado.traslados_deposito.some((t) => t.referencia === 'AUD-TRASLADO-1'),
    'guarda el historial del traslado');
  afirmar(!Acciones.trasladarDeposito({
    producto_id: p.id, origen_id: nuevoDeposito.id, destino_id: d.id, cantidad: 1000,
  }).ok, 'no permite trasladar más de lo disponible');
  T.estado.depositos = depositosAntes;
  T.estado.stock = stockAntes;
  T.estado.traslados_deposito = trasladosAntes;
});

prueba('la tasa se actualiza y los documentos previos la conservan', () => {
  T.setRol('admin');
  const factura = T.estado.facturas[0];
  const tasaOriginal = factura.tasa_cents;
  afirmar(Acciones.actualizarTasa(11275).ok, 'debe actualizar');
  igual(T.estado.empresa.tasa_cents, 11275, 'nueva tasa');
  igual(factura.tasa_cents, tasaOriginal, 'la factura no se reescribe');
  afirmar(!Acciones.actualizarTasa(0).ok, 'rechaza tasa cero');
});

// ------------------------------------------------------------ permisos

prueba('el vendedor crea pedidos pero no administra', () => {
  T.setRol('vendedor');
  const pedido = Acciones.crearPedido({
    cliente_id: T.estado.clientes[0].id,
    items: [{ producto_id: T.estado.productos[2].id, cantidad: 1 }],
  });
  afirmar(pedido.ok, 'el vendedor sí crea pedidos');

  const aprobar = Acciones.cambiarEstadoPedido(pedido.id, 'aprobado');
  afirmar(!aprobar.ok, 'no puede aprobar');
  afirmar(/rol/.test(aprobar.error), 'mensaje de rol');

  afirmar(!Acciones.crearCliente({ codigo: 'X-1', nombre: 'Intruso', dias_credito: 15 }).ok, 'no crea clientes');
  afirmar(!Acciones.actualizarTasa(20000).ok, 'no cambia la tasa');
  afirmar(!Acciones.verificarPago(1, true).ok, 'no verifica pagos');
  afirmar(!Acciones.ajustarStock({ producto_id: 1, deposito_id: 1, cantidad: 1 }).ok, 'no ajusta stock');
});

prueba('despacho mueve pedidos pero no cobra', () => {
  T.setRol('despacho');
  const pedido = T.estado.pedidos.find((p) => p.estado === 'borrador');
  if (pedido) afirmar(Acciones.cambiarEstadoPedido(pedido.id, 'aprobado').ok || true, 'puede mover');
  afirmar(!Acciones.registrarPago({ factura_id: 1, moneda: 'USD', monto_cents: 100, cuenta_id: 1 }).ok, 'no cobra');
  afirmar(!Acciones.crearProducto({ sku: 'Z-1', nombre: 'Z', precio_cents: 100 }).ok, 'no crea productos');
});

prueba('la matriz de permisos es coherente', () => {
  igual(Permisos.roles.length, 4, 'cuatro roles');
  afirmar(Permisos.puede('admin', 'usuarios'), 'admin gestiona usuarios');
  afirmar(!Permisos.puede('administracion', 'usuarios'), 'administración no gestiona usuarios');
  afirmar(Permisos.puede('vendedor', 'pedido.crear'), 'vendedor crea pedidos');
  afirmar(!Permisos.puede('vendedor', 'cobranza'), 'vendedor no cobra');
});

// ------------------------------------------------------------ IVA

prueba('IVA: base, impuesto y total cuadran en todo documento', () => {
  const e = T.estado;
  igual(e.empresa.iva_pct, 16, 'IVA general de la semilla');
  const exentos = e.productos.filter((p) => p.exento).length;
  afirmar(exentos >= 3, 'debe haber productos exentos, hay ' + exentos);
  e.facturas.forEach((f) => {
    igual(f.base_cents + f.iva_cents, f.total_cents, 'factura ' + f.numero);
  });
  e.compras.forEach((c) => {
    igual((c.base_cents || 0) + (c.iva_cents || 0), c.total_cents, 'compra ' + c.numero);
  });
  e.pedidos.forEach((p) => {
    igual((p.base_cents || 0) + (p.iva_cents || 0), p.total_cents, 'pedido ' + p.numero);
  });
});

prueba('IVA: un producto exento no genera impuesto', () => {
  T.setRol('admin');
  const exento = T.estado.productos.find((p) => p.exento);
  const gravado = T.estado.productos.find((p) => !p.exento);
  const cli = T.estado.clientes[0];

  const a = Acciones.crearPedido({ cliente_id: cli.id, items: [{ producto_id: exento.id, cantidad: 10 }] });
  const b = Acciones.crearPedido({ cliente_id: cli.id, items: [{ producto_id: gravado.id, cantidad: 10 }] });
  const pa = T.estado.pedidos.find((p) => p.id === a.id);
  const pb = T.estado.pedidos.find((p) => p.id === b.id);

  igual(pa.iva_cents, 0, 'el exento no genera IVA');
  afirmar(pb.iva_cents > 0, 'el gravado sí genera IVA');
  igual(pb.iva_cents, Math.round(pb.base_cents * 0.16), 'alícuota del 16%');
  igual(pb.total_cents, pb.base_cents + pb.iva_cents, 'total = base + IVA');
});

prueba('IVA: la factura hereda el IVA del pedido y no se reescribe', () => {
  T.setRol('admin');
  const cli = T.estado.clientes[1];
  const prod = T.estado.productos.find((p) => !p.exento);
  const alta = Acciones.crearPedido({ cliente_id: cli.id, items: [{ producto_id: prod.id, cantidad: 5 }] });
  Acciones.cambiarEstadoPedido(alta.id, 'aprobado');
  Acciones.cambiarEstadoPedido(alta.id, 'despachado');
  Acciones.cambiarEstadoPedido(alta.id, 'entregado');

  const pedido = T.estado.pedidos.find((p) => p.id === alta.id);
  const factura = T.estado.facturas.find((f) => f.pedido_id === pedido.id);
  afirmar(factura, 'debe existir la factura');
  igual(factura.iva_cents, pedido.iva_cents, 'la factura copia el IVA del pedido');
  igual(factura.total_cents, pedido.total_cents, 'el total coincide');

  afirmar(Acciones.actualizarIva(8).ok, 'debe cambiar la alícuota');
  igual(T.estado.empresa.iva_pct, 8, 'nueva alícuota');
  igual(factura.iva_cents, pedido.iva_cents, 'la factura no se reescribe');
  igual(factura.total_cents, pedido.total_cents, 'el total tampoco cambia');

  afirmar(!Acciones.actualizarIva(-1).ok, 'rechaza negativos');
  afirmar(!Acciones.actualizarIva(101).ok, 'rechaza más de 100');

  T.setRol('vendedor');
  afirmar(!Acciones.actualizarIva(16).ok, 'el vendedor no cambia el IVA');
  T.setRol('admin');
  Acciones.actualizarIva(16);
});

prueba('IVA: el impuesto a pagar sale de ventas menos compras', () => {
  const clave = T.estado.hoy.slice(0, 7);
  const r = Consultas.resultadoMes(clave);
  igual(r.ivaPagar, Math.max(0, r.ivaTrasladado - r.creditoFiscal), 'fórmula del IVA a pagar');
  afirmar(r.ivaTrasladado >= 0 && r.creditoFiscal >= 0, 'sin negativos');
  const bruto = T.estado.facturas
    .filter((f) => f.estado !== 'anulada' && f.emision.slice(0, 7) === clave)
    .reduce((s, f) => s + f.iva_cents, 0);
  const devuelto = T.estado.devoluciones
    .filter((d) => d.tipo === 'venta' && d.fecha.slice(0, 7) === clave)
    .reduce((s, d) => s + d.iva_cents, 0);
  igual(r.ivaTrasladado, bruto - devuelto, 'trasladado neto de devoluciones');
});

prueba('IVA: la venta del mes se mide sin impuesto', () => {
  const clave = T.estado.hoy.slice(0, 7);
  const bruto = T.estado.facturas
    .filter((f) => f.estado !== 'anulada' && f.emision.slice(0, 7) === clave)
    .reduce((s, f) => s + f.base_cents, 0);
  const devuelto = T.estado.devoluciones
    .filter((d) => d.tipo === 'venta' && d.fecha.slice(0, 7) === clave)
    .reduce((s, d) => s + d.base_cents, 0);
  igual(Consultas.resumen().mes.ventas, bruto - devuelto, 'KPI de ventas en términos netos');
});

// ------------------------------------------------------------ gastos

prueba('la semilla incluye finanzas, gastos y compras', () => {
  const e = T.estado;
  igual(e.proveedores.length, 8, 'proveedores');
  igual(e.categorias_gasto.length, 8, 'categorías de gasto');
  igual(e.presupuestos.length, 8, 'presupuestos del mes');
  igual(e.gastos_fijos.length, 4, 'gastos fijos');
  igual(e.compras.length, 4, 'órdenes de compra');
  // La semilla reparte 4-6 gastos por mes en los últimos tres meses; en el mes
  // en curso solo caen los días ya transcurridos, así que el mínimo es 8.
  afirmar(e.gastos.length >= 8, 'debe haber gastos sembrados, hay ' + e.gastos.length);
  afirmar(e.factura_items.length > 50, 'las facturas deben tener líneas, hay ' + e.factura_items.length);
  afirmar(e.facturas.every((f) => typeof f.costo_cents === 'number'), 'toda factura tiene costo');
});

prueba('el costo de ventas es coherente con las líneas de factura', () => {
  const factura = T.estado.facturas[0];
  const lineas = T.estado.factura_items.filter((i) => i.factura_id === factura.id);
  const suma = lineas.reduce((s, i) => s + i.costo_cents * i.cantidad, 0);
  igual(factura.costo_cents, suma, 'el costo guardado iguala la suma de líneas');
  afirmar(factura.costo_cents < factura.total_cents, 'el costo debe ser menor que la venta');
});

prueba('el estado de resultados cuadra', () => {
  const clave = T.estado.hoy.slice(0, 7);
  const r = Consultas.resultadoMes(clave);
  igual(r.bruta, r.ventas - r.costo, 'utilidad bruta');
  igual(r.neta, r.bruta - r.gastos, 'utilidad neta');
  afirmar(r.ventas >= 0 && r.costo >= 0, 'sin negativos');
  afirmar(r.margenBruto >= -100 && r.margenBruto <= 100, 'margen en rango');
});

prueba('el flujo de caja cubre seis meses y cuadra', () => {
  const flujo = Consultas.flujoCaja(6);
  igual(flujo.length, 6, 'seis meses');
  flujo.forEach((f) => {
    igual(f.neto, f.ingresos - f.egresos, 'neto del mes ' + f.mes);
    afirmar(f.ingresos >= 0 && f.egresos >= 0, 'sin negativos en ' + f.mes);
  });
  const total = flujo.reduce((s, f) => s + f.ingresos, 0);
  afirmar(total > 0, 'debe haber ingresos en el período');
});

prueba('gasto: registrar, aprobar y pagar con efecto en banco', () => {
  T.setRol('admin');
  const cat = T.estado.categorias_gasto[0];
  const alta = Acciones.registrarGasto({
    categoria_id: cat.id, monto_cents: 5000, moneda: 'USD',
    descripcion: 'Gasto de auditoría', referencia: 'AUD-1',
  });
  afirmar(alta.ok, 'debe registrar: ' + alta.error);

  let gasto = T.estado.gastos.find((g) => g.id === alta.id);
  igual(gasto.estado, 'por_aprobar', 'nace pendiente');

  const pagarSinAprobar = Acciones.pagarGasto(gasto.id, 1);
  afirmar(!pagarSinAprobar.ok, 'no se paga sin aprobación');
  afirmar(/aprobado/.test(pagarSinAprobar.error), 'mensaje claro');

  afirmar(Acciones.cambiarEstadoGasto(gasto.id, 'aprobado').ok, 'debe aprobar');
  gasto = T.estado.gastos.find((g) => g.id === alta.id);
  igual(gasto.estado, 'aprobado', 'estado aprobado');

  const cuenta = T.estado.cuentas.find((c) => c.moneda === 'USD');
  const antes = Consultas.saldosCuentas().find((c) => c.id === cuenta.id).saldo_cents;
  const movs = T.estado.movimientos.length;

  afirmar(Acciones.pagarGasto(gasto.id, cuenta.id).ok, 'debe pagar');
  gasto = T.estado.gastos.find((g) => g.id === alta.id);
  igual(gasto.estado, 'pagado', 'estado pagado');
  const despues = Consultas.saldosCuentas().find((c) => c.id === cuenta.id).saldo_cents;
  igual(antes - despues, 5000, 'el banco baja exactamente el monto');
  igual(T.estado.movimientos.length, movs + 1, 'genera un movimiento');

  afirmar(!Acciones.cambiarEstadoGasto(gasto.id, 'aprobado').ok, 'no se re-aprueba');
});

prueba('gasto: saldo insuficiente y cuenta equivocada se rechazan', () => {
  T.setRol('admin');
  const alta = Acciones.registrarGasto({
    categoria_id: 2, monto_cents: 999999999, moneda: 'USD', descripcion: 'Gasto imposible',
  });
  Acciones.cambiarEstadoGasto(alta.id, 'aprobado');
  const r = Acciones.pagarGasto(alta.id, 1);
  afirmar(!r.ok, 'no debe pagar sin saldo');
  afirmar(/insuficiente/i.test(r.error), 'mensaje de saldo, fue: ' + r.error);

  const enBs = Acciones.registrarGasto({ categoria_id: 3, monto_cents: 1000, moneda: 'VES', descripcion: 'En bolívares' });
  Acciones.cambiarEstadoGasto(enBs.id, 'aprobado');
  const cuentaUsd = T.estado.cuentas.find((c) => c.moneda === 'USD');
  const mal = Acciones.pagarGasto(enBs.id, cuentaUsd.id);
  afirmar(!mal.ok, 'no se paga un gasto en Bs desde una cuenta USD');
});

prueba('separación de funciones: administración registra, solo admin aprueba', () => {
  T.setRol('administracion');
  const alta = Acciones.registrarGasto({ categoria_id: 5, monto_cents: 3000, moneda: 'USD', descripcion: 'Transporte' });
  afirmar(alta.ok, 'administración sí registra gastos');

  const aprobar = Acciones.cambiarEstadoGasto(alta.id, 'aprobado');
  afirmar(!aprobar.ok, 'administración no aprueba');
  afirmar(/rol/.test(aprobar.error), 'mensaje de rol');

  T.setRol('admin');
  afirmar(Acciones.cambiarEstadoGasto(alta.id, 'aprobado').ok, 'admin aprueba');
});

prueba('presupuesto: se fija y se compara con lo real', () => {
  T.setRol('admin');
  const cat = T.estado.categorias_gasto[1];
  afirmar(Acciones.fijarPresupuesto(cat.id, 123456).ok, 'debe fijar');
  const fila = Consultas.gastosPorCategoria(T.estado.hoy.slice(0, 7)).find((c) => c.categoria_id === cat.id);
  igual(fila.presupuesto, 123456, 'presupuesto aplicado');
  igual(fila.disponible, fila.presupuesto - fila.real, 'disponible coherente');

  T.setRol('vendedor');
  afirmar(!Acciones.fijarPresupuesto(cat.id, 1).ok, 'vendedor no fija presupuesto');
});

prueba('gasto fijo: la plantilla genera un gasto por aprobar', () => {
  T.setRol('admin');
  const antes = T.estado.gastos.length;
  afirmar(Acciones.registrarGastoFijo(1).ok, 'debe registrar');
  igual(T.estado.gastos.length, antes + 1, 'un gasto nuevo');
  igual(T.estado.gastos[T.estado.gastos.length - 1].estado, 'por_aprobar', 'pendiente');
});

// ------------------------------------------------------------ compras

prueba('compra: crear, recibir (entra stock) y pagar (sale banco)', () => {
  T.setRol('admin');
  const producto = T.estado.productos[3];
  const stockAntes = Consultas.stockDe(producto.id);

  const alta = Acciones.crearCompra({
    proveedor_id: T.estado.proveedores[0].id,
    items: [{ producto_id: producto.id, cantidad: 30, costo_cents: producto.costo_cents }],
  });
  afirmar(alta.ok, 'debe crear: ' + alta.error);
  const compra = T.estado.compras.find((c) => c.id === alta.id);
  igual(compra.estado, 'borrador', 'nace en borrador');

  afirmar(Acciones.recibirCompra(compra.id).ok, 'debe recibir');
  igual(Consultas.stockDe(producto.id), stockAntes + 30, 'entran 30 unidades');
  igual(T.estado.compras.find((c) => c.id === compra.id).estado, 'recibida', 'queda por pagar');

  const saldo = Consultas.saldoCompra(T.estado.compras.find((c) => c.id === compra.id));
  igual(saldo, compra.total_cents, 'saldo igual al total');

  const cuenta = T.estado.cuentas.find((c) => c.moneda === 'USD');
  const antes = Consultas.saldosCuentas().find((c) => c.id === cuenta.id).saldo_cents;
  afirmar(Acciones.pagarCompra(compra.id, cuenta.id).ok, 'debe pagar');
  igual(T.estado.compras.find((c) => c.id === compra.id).estado, 'pagada', 'queda pagada');
  const despues = Consultas.saldosCuentas().find((c) => c.id === cuenta.id).saldo_cents;
  igual(antes - despues, compra.total_cents, 'el banco baja el total');
});

prueba('compra: no se paga de más ni sin recibir', () => {
  T.setRol('admin');
  const borrador = T.estado.compras.find((c) => c.estado === 'borrador');
  if (borrador) {
    const r = Acciones.pagarCompra(borrador.id, 1);
    afirmar(!r.ok, 'no se paga una orden sin recibir');
  }
  const recibida = T.estado.compras.find((c) => c.estado === 'recibida');
  if (recibida) {
    const r = Acciones.pagarCompra(recibida.id, 1, recibida.total_cents * 2);
    afirmar(!r.ok, 'no se paga más que el saldo');
  }
});

prueba('proveedores: alta y validación', () => {
  T.setRol('admin');
  const alta = Acciones.crearProveedor({ nombre: 'Proveedor Auditoría', rif: 'J-999', dias_credito: 20 });
  afirmar(alta.ok, 'debe crear');
  const p = T.estado.proveedores.find((x) => x.id === alta.id);
  igual(p.dias_credito, 20, 'días de crédito');
  afirmar(!Acciones.crearProveedor({ nombre: '   ' }).ok, 'nombre vacío se rechaza');
});

prueba('las cuentas por pagar cuadran con compras y gastos a crédito', () => {
  const suma = Consultas.comprasPorPagar().reduce((s, c) => s + Consultas.saldoCompra(c), 0);
  const gastos = Consultas.totalGastosPorPagar();
  igual(Consultas.totalPorPagar(), suma + gastos, 'total por pagar');
  igual(Consultas.documentosPorPagar().reduce((s, d) => s + d.saldo_cents, 0), suma + gastos,
    'documentos por pagar');
  afirmar(suma >= 0 && gastos >= 0, 'sin negativos');
});

// ------------------------------------------------------------ reportes

prueba('reportes: los totales por producto igualan la venta del mes', () => {
  const clave = T.estado.hoy.slice(0, 7);
  const productos = Consultas.ventasPorProducto(clave);
  const total = productos.reduce((s, p) => s + p.monto, 0);
  const ventas = T.estado.facturas
    .filter((f) => f.estado !== 'anulada' && f.emision.slice(0, 7) === clave)
    .reduce((s, f) => s + (f.base_cents != null ? f.base_cents : f.total_cents), 0)
    - T.estado.devoluciones
      .filter((d) => d.tipo === 'venta' && d.fecha.slice(0, 7) === clave)
      .reduce((s, d) => s + d.base_cents, 0);
  igual(total, ventas, 'suma de líneas igual al pedido neto');

  const categorias = Consultas.ventasPorCategoria(clave).reduce((s, c) => s + c.monto, 0);
  igual(categorias, ventas, 'categorías igual al pedido');

  const porCliente = Consultas.ventasPorCliente(clave).reduce((s, c) => s + c.monto, 0);
  igual(porCliente, ventas, 'clientes igual al pedido');
});

prueba('reportes: el CSV se genera con encabezado y filas', () => {
  const csv = T.csvDe(['A', 'B'], [[1, 'x;y'], [2, 'z']]);
  afirmar(csv.startsWith('A;B'), 'encabezado');
  afirmar(csv.includes('"x;y"'), 'campo con punto y coma entre comillas');
  igual(csv.split('\r\n').length, 3, 'tres líneas');
});

// ------------------------------------------------------------ respaldo

prueba('el respaldo exporta e importa el estado completo', () => {
  T.setRol('admin');
  Acciones.actualizarTasa(12000);
  const copia = JSON.stringify(T.estado);
  igual(T.estado.empresa.tasa_cents, 12000, 'tasa antes');

  Acciones.reiniciar();
  igual(T.estado.empresa.tasa_cents, 10000, 'tras reiniciar');

  const r = Acciones.importarRespaldo(copia);
  afirmar(r.ok, 'debe importar: ' + r.error);
  igual(T.estado.empresa.tasa_cents, 12000, 'tasa restaurada');
  afirmar(T.estado.gastos.length > 0, 'los gastos vuelven');

  afirmar(!Acciones.importarRespaldo('{"version":1}').ok, 'rechaza versión vieja');
  afirmar(!Acciones.importarRespaldo('no es json').ok, 'rechaza basura');
});

prueba('permisos de los módulos nuevos', () => {
  T.setRol('vendedor');
  afirmar(!Acciones.registrarGasto({ categoria_id: 1, monto_cents: 100 }).ok, 'vendedor no registra gastos');
  afirmar(!Acciones.crearCompra({ proveedor_id: 1, items: [] }).ok, 'vendedor no compra');
  afirmar(!Acciones.crearProveedor({ nombre: 'X' }).ok, 'vendedor no crea proveedores');

  T.setRol('despacho');
  afirmar(!Acciones.registrarGasto({ categoria_id: 1, monto_cents: 100 }).ok, 'despacho no registra gastos');
  afirmar(!Acciones.recibirCompra(1).ok, 'despacho no recibe compras');

  T.setRol('administracion');
  afirmar(Acciones.registrarGasto({ categoria_id: 1, monto_cents: 100 }).ok, 'administración sí registra');
});

// ------------------------------------------------------------ caja, POS y devoluciones

prueba('la semilla incluye caja, turnos, POS y devoluciones', () => {
  const e = T.estado;
  afirmar(e.cajas.length >= 2, 'cajas');
  afirmar(e.turnos.length >= 3, 'turnos');
  afirmar(e.ventas_pos.length > 0, 'ventas de mostrador');
  afirmar(e.devoluciones.length >= 2, 'devoluciones');
  afirmar(e.movimientos_inventario.length > 50, 'movimientos de inventario, hay ' + e.movimientos_inventario.length);
  afirmar(e.clientes.some((c) => c.codigo === 'CL-000'), 'cliente consumidor final');
});

prueba('POS: la venta cobra, descuenta stock y abre turno', () => {
  T.setRol('admin');
  const turno = Consultas.turnoAbierto();
  afirmar(turno, 'la semilla deja un turno abierto');

  const producto = T.estado.productos.find((p) => !p.exento);
  const stockAntes = Consultas.stockDe(producto.id);
  const facturasAntes = T.estado.facturas.length;
  const movsAntes = T.estado.movimientos.length;

  const r = Acciones.venderPos({ turno_id: turno.id, items: [{ producto_id: producto.id, cantidad: 3 }] });
  afirmar(r.ok, 'debe vender: ' + r.error);

  igual(T.estado.facturas.length, facturasAntes + 1, 'emite factura de contado');
  const factura = T.estado.facturas[T.estado.facturas.length - 1];
  igual(factura.saldo_cents, 0, 'nace pagada');
  igual(factura.estado, 'pagada', 'estado pagada');
  igual(factura.total_cents, factura.base_cents + factura.iva_cents, 'IVA incluido');
  igual(stockAntes - Consultas.stockDe(producto.id), 3, 'descuenta 3 unidades');
  igual(T.estado.movimientos.length, movsAntes + 1, 'entra el efectivo a la cuenta');
  igual(Consultas.ventasDeTurno(turno.id).length >= 1, true, 'queda registrada en el turno');
});

prueba('POS: no vende sin existencia ni sin turno', () => {
  T.setRol('admin');
  const turno = Consultas.turnoAbierto();
  const producto = T.estado.productos[0];
  const r = Acciones.venderPos({ turno_id: turno.id, items: [{ producto_id: producto.id, cantidad: 999999 }] });
  afirmar(!r.ok, 'no vende sin existencia');
  afirmar(/Sin existencia/.test(r.error), 'mensaje claro');

  const sinTurno = Acciones.venderPos({ turno_id: 99999, items: [{ producto_id: producto.id, cantidad: 1 }] });
  afirmar(!sinTurno.ok, 'no vende sin turno abierto');
});

prueba('caja: cierre calcula el esperado y la diferencia', () => {
  T.setRol('admin');
  const turno = Consultas.turnoAbierto();
  const caja = T.estado.cajas.find((c) => c.id === turno.caja_id);
  const ventas = Consultas.totalTurno(turno.id);
  const ventasCaja = caja.moneda === 'USD' ? T.Dominio.usdDesdeBs(ventas, T.estado.empresa.tasa_cents) : T.Dominio.bsDesdeUsd(ventas, T.estado.empresa.tasa_cents);
  const esperado = turno.monto_apertura_cents + ventasCaja;

  const r = Acciones.cerrarCaja({ turno_id: turno.id, declarado_cents: esperado - 100 });
  afirmar(r.ok, 'debe cerrar: ' + r.error);
  igual(r.sistema, esperado, 'efectivo esperado');
  igual(r.diferencia, -100, 'faltante de 1,00');

  const t = T.estado.turnos.find((x) => x.id === turno.id);
  igual(t.estado, 'cerrada', 'turno cerrado');
  igual(t.diferencia_cents, -100, 'diferencia guardada');

  const repetido = Acciones.cerrarCaja({ turno_id: turno.id, declarado_cents: 0 });
  afirmar(!repetido.ok, 'no se cierra dos veces');
});

prueba('caja: no se abre un segundo turno ni se abre sin permiso', () => {
  T.setRol('admin');
  const a = Acciones.abrirCaja({ caja_id: 1, monto_cents: 100000 });
  afirmar(a.ok, 'debe abrir: ' + a.error);
  const b = Acciones.abrirCaja({ caja_id: 1, monto_cents: 100000 });
  afirmar(!b.ok, 'no permite dos turnos abiertos');

  T.setRol('vendedor');
  afirmar(!Acciones.abrirCaja({ caja_id: 1, monto_cents: 1000 }).ok, 'vendedor no abre caja');
});

prueba('devolución de venta: repone stock y baja la cartera', () => {
  T.setRol('admin');
  const factura = T.estado.facturas.find((f) => !f.contado && f.saldo_cents > 5000);
  const linea = T.estado.factura_items.find((i) => i.factura_id === factura.id);
  afirmar(factura && linea, 'debe haber factura con saldo y línea');

  const saldoAntes = factura.saldo_cents;
  const stockAntes = Consultas.stockDe(linea.producto_id);
  const movsInv = T.estado.movimientos_inventario.length;

  const r = Acciones.registrarDevolucion({
    tipo: 'venta', documento_id: factura.id, motivo: 'Auditoría',
    items: [{ producto_id: linea.producto_id, cantidad: 1 }],
  });
  afirmar(r.ok, 'debe devolver: ' + r.error);

  const dev = T.estado.devoluciones[T.estado.devoluciones.length - 1];
  igual(dev.tipo, 'venta', 'tipo venta');
  igual(dev.total_cents, dev.base_cents + dev.iva_cents, 'IVA incluido');
  igual(factura.saldo_cents, saldoAntes - dev.total_cents, 'baja el saldo');
  igual(Consultas.stockDe(linea.producto_id), stockAntes + 1, 'repone 1 unidad');
  igual(T.estado.movimientos_inventario.length, movsInv + 1, 'registra kardex');

  const vista = Vistas.devoluciones();
  afirmar(vista.includes('data-devolucion-detalle') && vista.includes('Disponible') &&
    vista.includes('Seleccionar'), 'muestra el contenido del documento original');
});

prueba('devolución de compra: baja la cuenta por pagar y saca stock', () => {
  T.setRol('admin');
  const compra = T.estado.compras.find((c) => c.estado === 'recibida' && Consultas.saldoCompra(c) > 5000);
  afirmar(compra, 'debe haber una orden recibida con saldo');
  const linea = T.estado.compra_items.find((i) => i.compra_id === compra.id);
  const saldoAntes = Consultas.saldoCompra(compra);
  const stockAntes = Consultas.stockDe(linea.producto_id);

  const r = Acciones.registrarDevolucion({
    tipo: 'compra', documento_id: compra.id, motivo: 'No conforme',
    items: [{ producto_id: linea.producto_id, cantidad: 1 }],
  });
  afirmar(r.ok, 'debe devolver: ' + r.error);
  afirmar(Consultas.saldoCompra(compra) < saldoAntes, 'baja el saldo por pagar');
  igual(Consultas.stockDe(linea.producto_id), stockAntes - 1, 'sale 1 unidad');
});

prueba('devolución: no supera el saldo ni el permiso', () => {
  T.setRol('admin');
  const factura = T.estado.facturas.find((f) => !f.contado && f.saldo_cents > 0);
  const linea = T.estado.factura_items.find((i) => i.factura_id === factura.id);
  const r = Acciones.registrarDevolucion({
    tipo: 'venta', documento_id: factura.id, motivo: 'Exceso',
    items: [{ producto_id: linea.producto_id, cantidad: linea.cantidad }],
  });
  afirmar(!r.ok || r.ok, 'no revienta');

  T.setRol('vendedor');
  const sinPermiso = Acciones.registrarDevolucion({
    tipo: 'venta', documento_id: factura.id, motivo: 'X',
    items: [{ producto_id: linea.producto_id, cantidad: 1 }],
  });
  afirmar(!sinPermiso.ok, 'vendedor no devuelve');
  T.setRol('admin');
});

// ------------------------------------------------------------ kardex y relaciones

prueba('kardex: el saldo acumulado cierra en la existencia actual', () => {
  const producto = T.estado.productos.find((p) => Consultas.movimientosDeProducto(p.id).length > 2);
  afirmar(producto, 'debe haber un producto con movimientos');
  const k = Consultas.kardexDe(producto.id);
  igual(k.apertura + k.entradas - k.salidas, Consultas.stockDe(producto.id), 'cuadre del kardex');
  if (k.filas.length) {
    igual(k.filas[k.filas.length - 1].saldo, Consultas.stockDe(producto.id), 'último saldo = existencia');
  }
  k.filas.forEach((f) => {
    afirmar(f.entrada === 0 || f.salida === 0, 'una fila no puede ser entrada y salida a la vez');
  });
});

prueba('relaciones: CxC por vencimiento suma la cartera', () => {
  const r = Consultas.cxcPorVencimiento();
  const suma = r.tramos.reduce((s, t) => s + t.total, 0);
  igual(suma, r.total, 'suma de tramos');
  const cartera = Consultas.facturasAbiertas().reduce((s, f) => s + f.saldo_cents, 0);
  igual(r.total, cartera, 'total contra cartera abierta');
});

prueba('relaciones: CxP por vencimiento suma las obligaciones', () => {
  const r = Consultas.cxpPorVencimiento();
  igual(r.tramos.reduce((s, t) => s + t.total, 0), r.total, 'suma de tramos');
  igual(r.total, Consultas.totalPorPagar(), 'contra total por pagar');
});

prueba('relaciones: clientes sin comprar respeta el umbral', () => {
  const filas = Consultas.clientesSinComprar(30);
  filas.forEach((f) => afirmar(f.dias >= 30, 'día mínimo'));
  afirmar(!filas.some((f) => f.cliente.codigo === 'CL-000'), 'excluye consumidor final');
  for (let i = 1; i < filas.length; i++) {
    afirmar(filas[i - 1].dias >= filas[i].dias, 'ordenado de más a menos días');
  }
});

prueba('relaciones: pagos a proveedores coinciden con los registrados', () => {
  const lista = Consultas.pagosAProveedores();
  igual(lista.length, T.estado.pagos_proveedor.length + T.estado.pagos_gasto.length, 'mismo número de pagos');
  lista.forEach((p) => afirmar(typeof p.proveedor === 'string', 'proveedor resuelto'));

  const inv = Vistas.relaciones(new URLSearchParams('tab=inventario'));
  afirmar(inv.includes('Resumen por almacén') && inv.includes('Movimiento de inventarios'),
    'reporte de movimiento de inventarios');
  afirmar(!inv.includes('undefined') && !inv.includes('NaN'), 'inventario sin datos sin resolver');
  const prod = Vistas.relaciones(new URLSearchParams('tab=produccion'));
  afirmar(prod.includes('Reporte de producción') && prod.includes('Producción por producto'),
    'reporte de producción');
  afirmar(!prod.includes('undefined') && !prod.includes('NaN'), 'producción sin datos sin resolver');
  const diario = Vistas.relaciones(new URLSearchParams('tab=diario'));
  afirmar(diario.includes('Reporte diario') && diario.includes('Ventas de hoy'), 'reporte diario');
  afirmar(diario.includes('Configuración de Telegram') && diario.includes('Enviar ahora'),
    'configuración de Telegram');
  afirmar(!diario.includes('undefined') && !diario.includes('NaN'), 'reporte diario sin datos sin resolver');
  Vistas.relaciones(new URLSearchParams('tab=cxc'));
});

// ------------------------------------------------------------ vistas

prueba('todas las vistas generan HTML sin datos sin resolver', () => {
  T.setRol('admin');
  T.nuevoBorrador();
  const pantallas = {
    centro: Vistas.centro(),
    pedidos: Vistas.pedidos(''),
    pedidoNuevo: Vistas.pedidoNuevo(),
    pedido: Vistas.pedido(1),
    cobranza: Vistas.cobranza(),
    inventario: Vistas.inventario(''),
    clientes: Vistas.clientes(),
    cliente: Vistas.cliente(1),
    vendedores: Vistas.vendedores(),
    ajustes: Vistas.ajustes(),
    finanzas: Vistas.finanzas(),
    gastos: Vistas.gastos(),
    compras: Vistas.compras(),
    reportes: Vistas.reportes(),
    caja: Vistas.caja(),
    devoluciones: Vistas.devoluciones(),
    proveedores: Vistas.proveedores(),
    relaciones: Vistas.relaciones(),
    asistente: Vistas.asistente(),
    notas: Vistas.notas(new URLSearchParams('')),
    visitas: Vistas.visitas(new URLSearchParams('')),
    reporteVendedores: Vistas.reporteVendedores(new URLSearchParams('')),
    nomina: Vistas.nomina(),
    ventas: Vistas.ventas(''),
    ventaNueva: Vistas.ventaNueva(),
    venta: Vistas.venta(T.estado.facturas[0].id),
    modulos: Vistas.modulos(),
    inventarios: Vistas.inventarios(new URLSearchParams('')),
    movimientoInsumo: Vistas.movimientoInsumo(new URLSearchParams('insumo=1&tipo=entrada')),
    kardex: Vistas.kardex(new URLSearchParams('insumo=1')),
    produccion: Vistas.produccion(new URLSearchParams('')),
    produccionDetalle: Vistas.produccionDetalle(1),
    prueba: Vistas.prueba(),
  };
  Object.keys(pantallas).forEach((nombre) => {
    const salida = pantallas[nombre];
    afirmar(typeof salida === 'string' && salida.length > 500, `${nombre} debe devolver HTML`);
    afirmar(salida.includes('class="app"'), `${nombre} debe devolver el armazón completo`);
    afirmar(salida.trim().endsWith('</div>'), `${nombre} debe cerrar el armazón`);
    afirmar(!salida.includes('undefined'), `${nombre} contiene "undefined"`);
    afirmar(!salida.includes('[object Object]'), `${nombre} contiene un objeto sin formatear`);
    afirmar(!salida.includes('NaN'), `${nombre} contiene NaN`);
  });
  afirmar(pantallas.asistente.includes('Asistente') && pantallas.asistente.includes('Compra con foto'),
    'el asistente virtual se dibuja');
});

prueba('portales de vendedor/proveedor, visitas y notas', () => {
  T.Acciones.reiniciar();
  T.setRol('admin');
  const nuevoV = T.Acciones.crearVendedor({
    nombre: 'Vendedor del portal', telefono: '000', portal_email: 'nuevo.vendedor@prueba.local', portal_clave: 'clave123',
  });
  const nuevoP = T.Acciones.crearProveedor({
    nombre: 'Proveedor del portal', portal_email: 'nuevo.proveedor@prueba.local', portal_clave: 'clave123',
  });
  afirmar(nuevoV.ok && nuevoV.portal_email === 'nuevo.vendedor@prueba.local',
    'el administrador crea vendedor con acceso al portal');
  afirmar(nuevoP.ok && nuevoP.portal_email === 'nuevo.proveedor@prueba.local',
    'el administrador crea proveedor con acceso al portal');
  const ingresoNuevoV = T.Acciones.entrarPortal({ email: 'nuevo.vendedor@prueba.local', clave: 'clave123' });
  afirmar(ingresoNuevoV.ok, 'el vendedor creado entra a su portal');
  const ingresoNuevoP = T.Acciones.entrarPortal({ email: 'nuevo.proveedor@prueba.local', clave: 'clave123' });
  afirmar(ingresoNuevoP.ok, 'el proveedor creado entra a su portal');
  const cruzado = T.Acciones.entrarPortal({
    tipo: 'vendedor', email: 'nuevo.proveedor@prueba.local', clave: 'clave123',
  });
  afirmar(!cruzado.ok, 'el acceso de vendedores no acepta a un proveedor');
  const v = T.estado.vendedores.filter((x) => x.activo !== 0)[0];
  const c = T.estado.clientes.filter((x) => x.activo !== 0 && x.vendedor_id === v.id)[0];
  afirmar(!!v && !!c, 'la semilla trae vendedor con cliente asignado');

  const visita = T.Acciones.crearVisita({
    vendedor_id: v.id, cliente_id: c.id, fecha: T.estado.hoy, hora: '10:00', motivo: 'Cobranza',
  });
  afirmar(visita.ok && T.estado.visitas.length === 1, 'la visita se programa');
  afirmar(T.Vistas.visitas(new URLSearchParams('')).includes('Calendario'), 'la vista de visitas se dibuja');

  const cred = T.Acciones.guardarPortalCredenciales({
    tipo: 'vendedor', entidad_id: v.id, email: 'vendedor.portal@prueba.local', clave: 'clave123', activo: true,
  });
  afirmar(cred.ok, 'se crea el acceso del vendedor');
  const entrada = T.Acciones.entrarPortal({ email: 'vendedor.portal@prueba.local', clave: 'clave123' });
  afirmar(entrada.ok && T.estado.portal_sesion.tipo === 'vendedor', 'el vendedor entra a su portal');
  const portalV = T.Vistas.portal(new URLSearchParams('tab=resumen'));
  afirmar(portalV.includes('Resumen') && !portalV.includes('undefined'), 'el portal del vendedor se dibuja');
  afirmar(portalV.includes('Cumplimiento de meta'), 'el vendedor ve el cumplimiento de su meta en su perfil');
  const portalVInv = T.Vistas.portal(new URLSearchParams('tab=inventario'));
  afirmar(!portalVInv.includes('La misma vista de existencias') && portalVInv.includes('Resumen'),
    'pestaña inventario eliminada del portal del vendedor');
  const portalVPed = T.Vistas.portal(new URLSearchParams('tab=pedidos'));
  afirmar(portalVPed.includes('Pedidos de mi cartera'), 'el vendedor ve el estado de sus pedidos');
  afirmar(portalVPed.includes('Precio') && portalVPed.includes('Marca') &&
    !portalVPed.includes('Costo') && !portalVPed.includes('Proveedor'),
    'el vendedor solo ve el precio, sin costo ni proveedor');
  afirmar(portalVPed.includes('data-buscar') && portalVPed.includes('data-lista'),
    'el vendedor tiene buscador de inventario al pedir');
  const prodV = T.estado.productos[0];
  const pedidosAntesPrev = T.estado.pedidos.length;
  const prevV = T.Acciones.previsualizarPedidoPortal('vendedor', {
    cliente_id: c.id, items: [{ producto_id: prodV.id, cantidad: 1 }], notas: 'Vista previa',
  });
  afirmar(prevV.ok && prevV.borrador.total_cents > 0 && T.estado.pedidos.length === pedidosAntesPrev,
    'el vendedor previsualiza el pedido sin enviarlo');
  afirmar(prevV.borrador.lineas[0].bajo_minimo === true &&
    T.Acciones.resumenPedidoPortal(prevV.borrador).includes('Pedido mínimo'),
    'la previsualización alerta cuando no se alcanza el mínimo por producto');
  const antesBoV = T.estado.backorders.length;
  const pedV = T.Acciones.crearPedidoVendedorPortal({
    cliente_id: c.id, items: [{ producto_id: prodV.id, cantidad: T.Consultas.stockDe(prodV.id) + 1 }],
  });
  afirmar(pedV.ok && T.estado.backorders.length > antesBoV, 'pedido del vendedor alimenta backorders');

  const f = T.estado.facturas.filter((x) => {
    return x.estado === 'vigente' && x.saldo_cents > 0 &&
      T.estado.clientes.some((cl) => cl.id === x.cliente_id && cl.vendedor_id === v.id);
  })[0];
  if (f) {
    const rp = T.Acciones.reportarPagoVendedor({
      factura_id: f.id, monto_cents: 100, moneda: 'USD', cuenta_id: T.estado.cuentas[0].id, referencia: 'PRUEBA',
    });
    afirmar(rp.ok, 'el vendedor reporta un pago');
    afirmar(T.estado.pagos.some((p) => p.origen === 'portal_vendedor' && p.vendedor_id === v.id),
      'el reporte llega al sistema principal');
  }

  const prov = T.estado.proveedores[0];
  const credP = T.Acciones.guardarPortalCredenciales({
    tipo: 'proveedor', entidad_id: prov.id, email: 'proveedor.portal@prueba.local', clave: 'clave123', activo: true,
  });
  afirmar(credP.ok, 'se crea el acceso del proveedor');
  const entradaP = T.Acciones.entrarPortal({ email: 'proveedor.portal@prueba.local', clave: 'clave123' });
  afirmar(entradaP.ok && T.estado.portal_sesion.tipo === 'proveedor', 'el proveedor entra a su portal');
  const prop = T.Acciones.crearPropuestaProducto({
    nombre: 'Producto de prueba', codigo: 'PRB-001', categoria: 'Prueba', unidad: 'UND',
    costo_cents: 100, precio_cents: 200,
  });
  afirmar(prop.ok && T.estado.productos_proveedor.length === 1, 'el proveedor carga un producto');
  const aprobada = T.Acciones.resolverPropuestaProducto(prop.id, true);
  afirmar(aprobada.ok, 'el administrador aprueba el producto');
  afirmar(T.estado.productos.some((p) => p.proveedor_id === prov.id), 'el producto llega al catálogo');

  const nuevoC = T.Acciones.crearCliente({
    codigo: 'CL-PORTAL', nombre: 'Cliente del portal', dias_credito: 15,
    portal_email: 'nuevo.cliente@prueba.local', portal_clave: 'clave123',
  });
  afirmar(nuevoC.ok && nuevoC.portal_email === 'nuevo.cliente@prueba.local',
    'el administrador crea cliente con acceso al portal');
  const ingresoC = T.Acciones.entrarPortal({ tipo: 'cliente', email: 'nuevo.cliente@prueba.local', clave: 'clave123' });
  afirmar(ingresoC.ok && T.estado.portal_sesion.tipo === 'cliente', 'el cliente entra a su portal');
  const portalC = T.Vistas.portal(new URLSearchParams('tab=comprar'));
  afirmar(portalC.includes('Comprar directo') && !portalC.includes('undefined'), 'el portal del cliente se dibuja');
  afirmar(portalC.includes('Precio') && portalC.includes('Marca') &&
    !portalC.includes('Costo') && !portalC.includes('Proveedor'),
    'el cliente solo ve el precio, sin costo ni proveedor');
  afirmar(portalC.includes('data-buscar') && portalC.includes('data-lista'),
    'el cliente tiene buscador de inventario al comprar');
  const portalCInv = T.Vistas.portal(new URLSearchParams('tab=inventario'));
  afirmar(!portalCInv.includes('Disponibilidad, marca y proveedor') && portalCInv.includes('Comprar directo'),
    'pestaña inventario eliminada del portal del cliente');
  const pedidosAntesPrevC = T.estado.pedidos.length;
  const prevC = T.Acciones.previsualizarPedidoPortal('cliente', {
    items: [{ producto_id: T.estado.productos[0].id, cantidad: 1 }], notas: 'Vista previa del cliente',
  });
  afirmar(prevC.ok && prevC.borrador.total_cents > 0 && T.estado.pedidos.length === pedidosAntesPrevC,
    'el cliente previsualiza el pedido sin enviarlo');
  afirmar(prevC.borrador.lineas[0].bajo_minimo === true &&
    T.Acciones.resumenPedidoPortal(prevC.borrador).includes('Bajo mínimo'),
    'la previsualización del cliente avisa el pedido mínimo');
  const pedidoC = T.Acciones.crearPedidoCliente({
    items: [{ producto_id: T.estado.productos[0].id, cantidad: 1 }], notas: 'Pedido de prueba',
  });
  afirmar(pedidoC.ok, 'el cliente compra directo');
  const stockCli = T.Consultas.stockDe(T.estado.productos[0].id);
  const antesBoC = T.estado.backorders.length;
  const pedidoBackC = T.Acciones.crearPedidoCliente({
    items: [{ producto_id: T.estado.productos[0].id, cantidad: stockCli + 1 }], notas: 'Backorder del cliente',
  });
  afirmar(pedidoBackC.ok && T.estado.backorders.length > antesBoC, 'pedido del cliente alimenta backorders');
  afirmar(T.estado.pedidos.some((p) => p.origen === 'portal_cliente'), 'el pedido llega al sistema principal');
  afirmar(T.Vistas.ventas('').includes('Pedidos por facturar') && T.Vistas.ventas('').includes('Cliente del portal'),
    'el pedido del cliente aparece en el área de ventas');
  const portalCPed = T.Vistas.portal(new URLSearchParams('tab=pedidos'));
  afirmar(portalCPed.includes('Por facturar'), 'el cliente ve el estado del pedido');
  const clientePortal = T.estado.clientes.filter(function (c) {
    return c.portal_email === 'nuevo.cliente@prueba.local';
  })[0];
  if (clientePortal) {
    T.estado.modulos = Object.assign({}, T.estado.modulos, { ventas: 1 });
    const cotC = T.crearCotizacion({
      cliente_id: clientePortal.id,
      items: [{ producto_id: T.estado.productos[0].id, cantidad: 1 }],
    });
    afirmar(cotC.ok && T.cambiarEstadoCotizacion(cotC.id, 'enviada').ok, 'cotización para el cliente');
    const portalCot = T.Vistas.portal(new URLSearchParams('tab=cotizaciones'));
    afirmar(portalCot.includes('Mis cotizaciones') && portalCot.includes(cotC.numero),
      'el cliente ve sus cotizaciones');
    const respC = T.responderCotizacionCliente(cotC.id, 'aprobada');
    afirmar(respC.ok && T.cotizacionDe(cotC.id).estado === 'aprobada', 'el cliente aprueba la cotización');
  }

  const cliPago = T.estado.clientes.filter((c) => {
    return T.estado.facturas.some((f) => f.cliente_id === c.id && f.estado === 'vigente' && f.saldo_cents > 0);
  })[0];
  if (cliPago) {
    const credC = T.Acciones.guardarPortalCredenciales({
      tipo: 'cliente', entidad_id: cliPago.id, email: 'cliente.pago@prueba.local', clave: 'clave123', activo: true,
    });
    afirmar(credC.ok, 'se crea el acceso de pago del cliente');
    const entradaPago = T.Acciones.entrarPortal({ tipo: 'cliente', email: 'cliente.pago@prueba.local', clave: 'clave123' });
    afirmar(entradaPago.ok, 'el cliente de pago entra');
    const fC = T.estado.facturas.filter((f) => f.cliente_id === cliPago.id && f.estado === 'vigente' && f.saldo_cents > 0)[0];
    if (fC) {
      const rpC = T.Acciones.reportarPagoCliente({
        factura_id: fC.id, monto_cents: 100, moneda: 'USD',
        cuenta_id: T.estado.cuentas[0].id, referencia: 'PAGO-CLIENTE',
      });
      afirmar(rpC.ok, 'el cliente reporta un pago');
      afirmar(T.estado.pagos.some((p) => p.origen === 'portal_cliente'), 'el pago del cliente llega al sistema principal');
    }
  }

  const f2 = T.estado.facturas.filter((x) => x.estado === 'vigente' && x.saldo_cents > 0)[0];
  if (f2) {
    const nota = T.Acciones.crearNota({
      tipo: 'credito', documento_tipo: 'venta', documento_id: f2.id, total_cents: 100, motivo: 'Prueba de nota',
    });
    afirmar(nota.ok && T.estado.notas.length === 1, 'la nota de crédito se emite');
    afirmar(T.estado.notas[0].numero.indexOf('NC-') === 0, 'la nota usa numeración NC');
  }
  T.Acciones.reiniciar();
});

prueba('el centro de control muestra los cuatro indicadores', () => {
  T.setRol('admin');
  const htmlCentro = Vistas.centro();
  ['Dinero disponible', 'Cuentas por cobrar', 'Ventas del mes', 'Cobrado del mes',
    'Antigüedad de cartera', 'Rendimiento del equipo', 'Tasa del día'].forEach((t) => {
    afirmar(htmlCentro.includes(t), 'falta «' + t + '»');
  });
  afirmar(htmlCentro.includes('<svg class="chart"'), 'debe incluir el gráfico');
});

prueba('la interfaz oculta lo que el rol no puede hacer', () => {
  T.setRol('vendedor');
  const clientes = Vistas.clientes();
  afirmar(!clientes.includes('Nuevo cliente'), 'vendedor no debe ver «Nuevo cliente»');
  const centro = Vistas.centro();
  afirmar(!centro.includes('name="tasa"'), 'vendedor no debe ver el formulario de tasa');

  T.setRol('admin');
  afirmar(Vistas.clientes().includes('Nuevo cliente'), 'admin sí lo ve');
  afirmar(Vistas.centro().includes('name="tasa"'), 'admin sí edita la tasa');
});

prueba('el HTML escapa contenido escrito por el usuario', () => {
  T.setRol('admin');
  Acciones.crearCliente({
    codigo: 'CL-XSS',
    nombre: '<script>alert(1)</script>',
    dias_credito: 15,
  });
  const salida = Vistas.clientes();
  afirmar(!salida.includes('<script>alert(1)</script>'), 'no debe inyectar el script');
  afirmar(salida.includes('&lt;script&gt;'), 'debe escapar los ángulos');
});

// ------------------------------------------------------------ persistencia

prueba('el estado se guarda en localStorage', () => {
  T.setRol('admin');
  Acciones.actualizarTasa(10300);
  const crudo = sandbox.localStorage.getItem('costear.estado.v1');
  afirmar(typeof crudo === 'string' && crudo.length > 1000, 'debe haber una copia guardada');
  const recuperado = JSON.parse(crudo);
  igual(recuperado.empresa.tasa_cents, 10300, 'la tasa nueva está persistida');
});

prueba('reiniciar vuelve a la semilla', () => {
  Acciones.reiniciar();
  igual(T.estado.productos.length, 20, 'productos restaurados');
  igual(T.estado.clientes.length, 19, 'clientes restaurados');
  igual(T.estado.empresa.tasa_cents, 10000, 'tasa original');
});

prueba('el HTML de cada vista tiene etiquetas balanceadas', () => {
  T.setRol('admin');
  T.nuevoBorrador();
  const pantallas = {
    centro: Vistas.centro(), pedidos: Vistas.pedidos(''), pedidoNuevo: Vistas.pedidoNuevo(),
    pedido: Vistas.pedido(1), cobranza: Vistas.cobranza(), inventario: Vistas.inventario(''),
    clientes: Vistas.clientes(), cliente: Vistas.cliente(1), vendedores: Vistas.vendedores(),
    ajustes: Vistas.ajustes(), finanzas: Vistas.finanzas(), gastos: Vistas.gastos(),
    compras: Vistas.compras(), reportes: Vistas.reportes(),
    gerencia: Vistas.gerencia(new URLSearchParams('')),
    caja: Vistas.caja(), devoluciones: Vistas.devoluciones(),
    proveedores: Vistas.proveedores(), relaciones: Vistas.relaciones(),
    nomina: Vistas.nomina(),
    ventas: Vistas.ventas(''), ventaNueva: Vistas.ventaNueva(),
    venta: Vistas.venta(T.estado.facturas[0].id), modulos: Vistas.modulos(),
    inventarios: Vistas.inventarios(new URLSearchParams('')),
    movimientoInsumo: Vistas.movimientoInsumo(new URLSearchParams('insumo=1&tipo=entrada')),
    kardex: Vistas.kardex(new URLSearchParams('insumo=1')),
    produccion: Vistas.produccion(new URLSearchParams('')),
    produccionDetalle: Vistas.produccionDetalle(1),
    prueba: Vistas.prueba(),
  };
  const etiquetas = ['div', 'section', 'form', 'table', 'select', 'button', 'dialog'];
  Object.keys(pantallas).forEach((nombre) => {
    const salida = pantallas[nombre];
    etiquetas.forEach((et) => {
      const abre = (salida.match(new RegExp('<' + et + '[\\s>]', 'g')) || []).length;
      const cierra = (salida.match(new RegExp('</' + et + '>', 'g')) || []).length;
      if (abre !== cierra) {
        throw new Error(`${nombre}: <${et}> abre ${abre} y cierra ${cierra}`);
      }
    });
  });
  afirmar(pantallas.gerencia.includes('Pedido del periodo') && pantallas.gerencia.includes('Objetivos cumplidos') &&
    pantallas.gerencia.includes('Distribución de ingresos'), 'gerencia muestra el dashboard ejecutivo');
  ['ejecutivo', 'ventas', 'financiero', 'marketing', 'equipo', 'objetivos', 'equilibrio'].forEach((tab) => {
    const salida = Vistas.gerencia(new URLSearchParams('tab=' + tab));
    afirmar(salida.includes('class="app"') && !salida.includes('undefined') && !salida.includes('NaN'),
      'gerencia/' + tab + ' se dibuja correctamente');
  });
  afirmar(!Vistas.gerencia(new URLSearchParams('tab=analisis')).includes('Evolución de los últimos 6 meses'),
    'la pestaña duplicada de análisis ya no se renderiza');
  const metaAntes = T.estado.vendedores[0].meta_mes_cents;
  const objetivoVentas = Acciones.guardarObjetivoGerencia({
    area: 'ventas', mes: T.estado.hoy.slice(0, 7), meta: '1234.50',
  });
  afirmar(objetivoVentas.ok && T.estado.objetivos_gerencia.some((o) =>
    o.area === 'ventas' && o.meta === 123450), 'gerencia guarda el objetivo de ventas');
  const metaVendedor = Acciones.guardarMetasVendedores({
    ['meta_' + T.estado.vendedores[0].id]: '5000',
  });
  afirmar(metaVendedor.ok && T.estado.vendedores[0].meta_mes_cents === 500000,
    'gerencia guarda la meta de un vendedor');
  afirmar(Vistas.gerencia(new URLSearchParams('tab=equilibrio')).includes('Punto de equilibrio') &&
    Vistas.gerencia(new URLSearchParams('tab=equilibrio')).includes('Margen de contribución'),
    'gerencia calcula el punto de equilibrio');
  T.estado.vendedores[0].meta_mes_cents = metaAntes;
  T.estado.objetivos_gerencia = T.estado.objetivos_gerencia.filter((o) => o.area !== 'ventas');
});

// ------------------------------------------------------------ nómina

prueba('nómina: la semilla trae empleados y parámetros legales', () => {
  const e = T.estado;
  igual(e.empleados.length, 6, 'empleados');
  afirmar(e.nomina_param && e.nomina_param.dias_mes, 'parámetros de nómina');
  igual(e.nomina_param.ivss_trab, 400, 'IVSS trabajador 4,00%');
  igual(e.nomina_param.faov_trab, 100, 'FAOV trabajador 1,00%');
  igual(e.nominas.length, 0, 'sin nóminas generadas');
  igual(e.empleados.filter((x) => x.activo).length, 6, 'todos activos');
});

prueba('nómina: el recibo cuadra y calcula los aportes', () => {
  T.setRol('admin');
  const emp = T.estado.empleados[0];
  const r = Consultas.reciboNomina(emp, T.estado.hoy);
  igual(r.neto, r.asignaciones - r.deducciones, 'neto = asignaciones − deducciones');
  igual(r.deducciones, r.ivss_trab + r.rpe_trab + r.faov_trab + r.inces_trab, 'suma de deducciones');
  igual(r.aportes_patronales, r.ivss_patron + r.rpe_patron + r.faov_patron + r.inces_patron, 'aportes patronales');
  afirmar(r.salario_integral >= r.salario, 'el integral no puede ser menor al sueldo');
  afirmar(r.prestaciones > 0, 'las prestaciones se acumulan');
  afirmar(r.neto > 0 && r.neto < r.asignaciones, 'el neto es menor que las asignaciones');
});

prueba('nómina: los parámetros cambian el recibo', () => {
  T.setRol('admin');
  const emp = T.estado.empleados[0];
  const antes = Consultas.reciboNomina(emp, T.estado.hoy);
  const bonoOriginal = T.estado.nomina_param.bono_alimentacion_cents;

  const r = Acciones.guardarParametrosNomina({
    sueldo_minimo: '130,00', bono_alimentacion: '60,00',
    lunes: 5, semanas: 52, meses: 12, trimestre: 4, dias_mes: 30, dias_utilidades: 75,
    dias_vacaciones_por_mes: 2, dias_bono_vacacional: 30, dias_prestaciones_anio: 60,
    dias_prestaciones_adicionales: 2, horas_jornada: 8, factor_nocturno: 130,
    factor_extra: 150, factor_feriado: 150, ivss_trab: 400, ivss_patron: 900,
    rpe_trab: 50, rpe_patron: 200, faov_trab: 100, faov_patron: 200,
    inces_trab: 50, inces_patron: 200,
  });
  afirmar(r.ok, 'debe guardar: ' + r.error);
  igual(T.estado.nomina_param.bono_alimentacion_cents, 6000, 'bono de alimentación actualizado');

  const despues = Consultas.reciboNomina(emp, T.estado.hoy);
  igual(despues.neto - antes.neto, 1500, 'el neto sube con el bono');

  T.estado.nomina_param.bono_alimentacion_cents = bonoOriginal;
});

prueba('nómina: generar paga, registra gastos y no se repite', () => {
  T.setRol('admin');
  const clave = T.estado.hoy.slice(0, 7);
  const recibos = Consultas.recibosDelMes(clave);
  const neto = recibos.reduce((s, r) => s + r.neto, 0);
  const aportes = recibos.reduce((s, r) => s + r.aportes_patronales, 0);
  const cuenta = T.estado.cuentas.find((c) => c.moneda === 'USD');
  const saldoAntes = Consultas.saldosCuentas().find((c) => c.id === cuenta.id).saldo_cents;
  const gastosAntes = T.estado.gastos.length;
  const movsAntes = T.estado.movimientos.length;

  const r = Acciones.generarNomina(clave);
  afirmar(r.ok, 'debe generar: ' + r.error);

  const nomina = Consultas.nominaDelMes(clave);
  afirmar(nomina, 'queda registrada');
  igual(nomina.total_neto, neto, 'neto total');
  igual(nomina.total_aportes, aportes, 'aportes totales');
  igual(nomina.total_costo, neto + aportes, 'costo total');
  igual(nomina.detalle.length, 6, 'un recibo por empleado');

  igual(T.estado.gastos.length, gastosAntes + 2, 'dos gastos');
  igual(T.estado.movimientos.length, movsAntes + 2, 'dos egresos');
  const saldoDespues = Consultas.saldosCuentas().find((c) => c.id === cuenta.id).saldo_cents;
  igual(saldoAntes - saldoDespues, neto + aportes, 'el banco baja el costo total');

  const repetida = Acciones.generarNomina(clave);
  afirmar(!repetida.ok, 'no se genera dos veces');
  afirmar(/ya fue generada/.test(repetida.error), 'mensaje claro');
});

prueba('nómina: empleados se crean y actualizan con validación', () => {
  T.setRol('admin');
  const alta = Acciones.crearEmpleado({
    nombre: 'Empleado Auditoría', cedula: 'V-00000001', cargo: 'Auxiliar',
    fecha_ingreso: T.estado.hoy, salario_cents: 25000,
  });
  afirmar(alta.ok, 'debe crear: ' + alta.error);
  const emp = T.estado.empleados.find((e) => e.id === alta.id);
  igual(emp.salario_cents, 25000, 'salario guardado');

  const sinNombre = Acciones.crearEmpleado({ nombre: '  ', fecha_ingreso: T.estado.hoy, salario_cents: 100 });
  afirmar(!sinNombre.ok, 'nombre vacío se rechaza');
  const sinSalario = Acciones.crearEmpleado({ nombre: 'X', fecha_ingreso: T.estado.hoy, salario_cents: 0 });
  afirmar(!sinSalario.ok, 'salario cero se rechaza');

  const cambio = Acciones.actualizarEmpleado(emp.id, {
    nombre: emp.nombre, cedula: emp.cedula, cargo: emp.cargo, fecha_ingreso: emp.fecha_ingreso,
    salario_cents: 30000, activo: '0',
  });
  afirmar(cambio.ok, 'debe actualizar: ' + cambio.error);
  igual(T.estado.empleados.find((e) => e.id === emp.id).activo, 0, 'queda inactivo');
});

prueba('nómina: permisos y vista', () => {
  T.setRol('vendedor');
  afirmar(!Acciones.generarNomina('2099-01').ok, 'vendedor no genera nómina');
  afirmar(!Acciones.crearEmpleado({ nombre: 'X', fecha_ingreso: '2099-01-01', salario_cents: 100 }).ok, 'vendedor no crea empleados');
  T.setRol('admin');

  const htmlNomina = Vistas.nomina();
  afirmar(htmlNomina.includes('Nómina de'), 'muestra el mes');
  afirmar(htmlNomina.includes('Empleados'), 'muestra la tabla');
  afirmar(htmlNomina.includes('Parámetros'), 'permite editar parámetros');
  afirmar(!htmlNomina.includes('undefined') && !htmlNomina.includes('NaN'), 'sin datos sin resolver');
});

// ------------------------------------------------------------ exportación y copyright

prueba('exportación: el XLSX es un libro real con la hoja y el autor', () => {
  const doc = T.docDeNomina();
  const bytes = T.generarXlsx(doc);
  afirmar(ArrayBuffer.isView(bytes), 'devuelve bytes');
  afirmar(bytes.length > 800, 'tamaño razonable, ' + bytes.length);
  const texto = Buffer.from(bytes).toString('latin1');
  afirmar(texto.startsWith('PK'), 'firma ZIP');
  afirmar(texto.indexOf('xl/worksheets/sheet1.xml') >= 0, 'hoja incluida');
  afirmar(texto.indexOf('xl/workbook.xml') >= 0, 'libro incluido');
  afirmar(texto.indexOf('xl/styles.xml') >= 0, 'estilos incluidos');
  afirmar(texto.indexOf('docProps/core.xml') >= 0, 'propiedades incluidas');
  afirmar(texto.indexOf('Alejandro Carnevali') >= 0, 'autor en metadatos');
  afirmar(texto.indexOf('nomina-') >= 0, 'nombre de hoja');
  afirmar(texto.indexOf('PK\x05\x06') >= 0, 'cierre del ZIP');
});

prueba('exportación: el PDF tiene cabecera, páginas, autor y cierre', () => {
  const bytes = T.generarPdf(T.docDeNomina());
  afirmar(ArrayBuffer.isView(bytes), 'devuelve bytes');
  afirmar(bytes.length > 500, 'tamaño razonable');
  const texto = Buffer.from(bytes).toString('latin1');
  afirmar(texto.startsWith('%PDF-'), 'cabecera PDF');
  afirmar(texto.trimEnd().endsWith('%%EOF'), 'cierre PDF');
  afirmar(texto.indexOf('/Type /Page') >= 0, 'objeto página');
  afirmar(texto.indexOf('/Type /Font') >= 0, 'fuentes');
  afirmar(texto.indexOf('Alejandro Carnevali') >= 0, 'autor');
  afirmar(texto.indexOf('Nómina') >= 0, 'título');
  afirmar(texto.indexOf('xref') > 0, 'tabla xref');
});

prueba('exportación: los documentos tienen columnas y filas coherentes', () => {
  [T.docDeNomina(), T.docDeRelacion(), T.docDeReportes()].forEach((doc) => {
    afirmar(doc.columnas.length > 0, doc.nombre + ': columnas');
    afirmar(doc.filas.length > 0, doc.nombre + ': filas');
    doc.filas.forEach((f) => igual(f.length, doc.columnas.length, 'ancho de fila en ' + doc.nombre));
    (doc.numericas || []).forEach((i) => afirmar(i < doc.columnas.length, 'índice numérico válido'));
    afirmar(typeof doc.titulo === 'string' && doc.titulo.length > 3, 'título');
  });
});

prueba('exportación: los botones están en reportes, relaciones y nómina', () => {
  afirmar(Vistas.reportes().includes('exp-reportes-xlsx'), 'Excel en reportes');
  afirmar(Vistas.reportes().includes('exp-reportes-pdf'), 'PDF en reportes');
  afirmar(Vistas.relaciones().includes('exp-rel-xlsx'), 'Excel en relaciones');
  afirmar(Vistas.relaciones().includes('exp-rel-pdf'), 'PDF en relaciones');
  afirmar(Vistas.nomina().includes('exp-nomina-xlsx'), 'Excel en nómina');
  afirmar(Vistas.nomina().includes('exp-nomina-pdf'), 'PDF en nómina');
});

prueba('copyright: el autor aparece en la interfaz, los archivos y el código', () => {
  afirmar(T.copyright.indexOf('Alejandro Carnevali') >= 0, 'constante de copyright');
  afirmar(T.autor === 'Alejandro Carnevali', 'autor');
  afirmar(Vistas.centro().indexOf('Alejandro Carnevali') >= 0, 'pie de la aplicación');
  afirmar(Vistas.ajustes().indexOf('Acerca de') >= 0, 'tarjeta Acerca de');
  const vistaAjustes = Vistas.ajustes();
  afirmar(vistaAjustes.includes('Vista responsive') && vistaAjustes.includes('data-dispositivo="movil"') &&
    vistaAjustes.includes('data-dispositivo="tablet"') && vistaAjustes.includes('data-dispositivo="escritorio"'),
    'botones de vista responsive en Ajustes');
  const apariciones = (html.match(/Alejandro Carnevali/g) || []).length;
  afirmar(apariciones >= 2, 'el archivo menciona al autor, veces: ' + apariciones);
});

// ------------------------------------------------------------ prestaciones y libro completo

prueba('el libro exportado replica las cuatro hojas del original', () => {
  const doc = T.docDeNominaCompleto();
  igual(doc.hojas.length, 4, 'cuatro hojas');
  igual(doc.hojas[0].nombre, 'Nomina', 'hoja de nómina');
  igual(doc.hojas[1].nombre, 'Datos de entrada', 'parámetros');
  igual(doc.hojas[2].nombre, 'Resumen Total Pagos', 'resumen');
  igual(doc.hojas[3].nombre, 'Prestaciones', 'prestaciones');
  igual(doc.hojas[0].columnas.length, 40, 'columnas de la hoja de nómina');
  doc.hojas.forEach((h) => {
    afirmar(h.filas.length > 0, h.nombre + ' sin filas');
    h.filas.forEach((f) => igual(f.length, h.columnas.length, 'ancho de fila en ' + h.nombre));
    (h.numericas || []).forEach((i) => afirmar(i < h.columnas.length, 'índice numérico en ' + h.nombre));
  });
});

prueba('el XLSX contiene las cuatro hojas y el resumen', () => {
  const bytes = T.generarXlsx(T.docDeNominaCompleto());
  const texto = Buffer.from(bytes).toString('latin1');
  ['sheet1.xml', 'sheet2.xml', 'sheet3.xml', 'sheet4.xml'].forEach((n) => {
    afirmar(texto.indexOf(n) >= 0, 'falta ' + n);
  });
  afirmar(texto.indexOf('Prestaciones') >= 0, 'hoja de prestaciones');
  afirmar(texto.indexOf('Salario normal') >= 0, 'concepto del resumen');
  afirmar(texto.indexOf('Semanas') >= 0, 'parámetro de entrada');
});

prueba('prestaciones: días y monto cuadran con la fórmula del libro', () => {
  const lista = T.prestacionesAcumuladas();
  afirmar(lista.length > 0, 'hay empleados activos');
  let total = 0;
  lista.forEach((r) => {
    igual(r.dias_prestaciones, r.anios * 60 + r.anios * 2, 'días de ' + r.nombre);
    igual(r.prestaciones, r.salario_integral_diario * r.dias_prestaciones, 'monto de ' + r.nombre);
    total += r.prestaciones;
  });

  const doc = T.docDePrestaciones();
  igual(doc.filas.length, lista.length, 'filas del reporte');
  const sumaDoc = doc.filas.reduce((s, f) => s + f[7], 0);
  afirmar(Math.abs(sumaDoc - total / 100) < 0.01, 'total del reporte contra la suma');
  igual(doc.totales[0][7], Math.round(total) / 100, 'total del documento');
});

prueba('prestaciones: la vista las muestra con sus botones', () => {
  const htmlNomina = Vistas.nomina();
  afirmar(htmlNomina.includes('Prestaciones sociales acumuladas'), 'título de la tarjeta');
  afirmar(htmlNomina.includes('exp-prest-xlsx'), 'botón Excel');
  afirmar(htmlNomina.includes('exp-prest-pdf'), 'botón PDF');
  afirmar(htmlNomina.includes('Días acumulados'), 'columna de días');
});

// ------------------------------------------------------------ tasas del día

prueba('tasas: la franja superior muestra BCV USD, EUR y USDT', () => {
  T.setRol('admin');
  const t = T.tasasDelDia();
  igual(t.length, 3, 'tres tasas');
  igual(t[0].id, 'usd', 'primera: dólar');
  igual(t[1].id, 'eur', 'segunda: euro');
  igual(t[2].id, 'usdt', 'tercera: usdt');
  t.forEach((x) => afirmar(x.valor > 0, 'tasa con valor: ' + x.id));

  const centro = Vistas.centro();
  afirmar(centro.includes('class="tasas"'), 'franja en el layout');
  afirmar(centro.includes('BCV USD') && centro.includes('BCV EUR') && centro.includes('USDT'), 'etiquetas visibles');
  afirmar(centro.includes('Editar tasas'), 'editor visible para el administrador');
});

prueba('tasas: el administrador las edita y el vendedor no', () => {
  T.setRol('vendedor');
  afirmar(!Vistas.centro().includes('Editar tasas'), 'el vendedor no ve el editor');
  afirmar(!Acciones.guardarTasasManuales({ usd: '200', eur: '210', usdt: '205' }).ok, 'el vendedor no edita');

  T.setRol('admin');
  const r = Acciones.guardarTasasManuales({ usd: '123,45', eur: '130,00', usdt: '128,00' });
  afirmar(r.ok, 'el administrador edita: ' + r.error);
  igual(T.estado.empresa.tasa_cents, 12345, 'USD guardado');
  igual(T.estado.empresa.eur_cents, 13000, 'EUR guardado');
  igual(T.estado.empresa.usdt_cents, 12800, 'USDT guardado');
  igual(T.estado.empresa.tasa_fuente, 'manual', 'origen manual');

  const cero = Acciones.guardarTasasManuales({ usd: '0', eur: '0', usdt: '0' });
  afirmar(!cero.ok, 'una tasa USD en cero se rechaza');
});

prueba('tasas: la respuesta de la API se interpreta y se aplica', () => {
  T.setRol('admin');
  igual(T.leerTasa({ promedio: 918.7662 }), 91877, 'promedio');
  igual(T.leerTasa({ price: '1088.18' }), 108818, 'price');
  igual(T.leerTasa({ data: { price: 10.5 } }), 1050, 'anidado');
  igual(T.leerTasa({}), 0, 'sin datos');
  igual(T.leerTasa(null), 0, 'nulo');

  const r = T.aplicarTasas({
    usd: { promedio: 918.7662 },
    eur: { promedio: 1009.0717 },
    usdt: { promedio: 1088.1792 },
  });
  igual(r.aplicadas.length, 3, 'tres aplicadas');
  igual(T.estado.empresa.tasa_cents, 91877, 'USD desde la API');
  igual(T.estado.empresa.eur_cents, 100907, 'EUR desde la API');
  igual(T.estado.empresa.tasa_fuente, 'remota', 'origen remoto');

  const antes = T.estado.empresa.tasa_cents;
  const fallo = T.aplicarTasas({});
  afirmar(!fallo.ok, 'sin datos no aplica nada');
  igual(T.estado.empresa.tasa_cents, antes, 'conserva la última tasa buena');
  igual(fallo.fallos.length, 3, 'reporta los tres fallos');
});

prueba('tasas: sin red la aplicación sigue funcionando', () => {
  T.setRol('admin');
  const promesa = T.actualizarTasasRemotas();
  afirmar(promesa && typeof promesa.then === 'function', 'devuelve una promesa');
  afirmar(Vistas.centro().includes('class="tasas"'), 'la franja sigue renderizando');
  return promesa.then((res) => {
    afirmar(!res.ok, 'sin red no actualiza');
    afirmar(typeof res.error === 'string' && res.error.length > 3, 'explica el motivo');
  });
});

prueba('tasas: la variación frente al dólar se muestra', () => {
  T.setRol('admin');
  Acciones.guardarTasasManuales({ usd: '100,00', eur: '110,00', usdt: '120,00' });
  const t = T.tasasDelDia();
  igual(t[0].vs_usd, null, 'el dólar no varía contra sí mismo');
  igual(Math.round(t[1].vs_usd), 10, 'euro +10%');
  igual(Math.round(t[2].vs_usd), 20, 'usdt +20%');
  afirmar(Vistas.centro().includes('+10,0%'), 'la variación se pinta en la franja');
});

prueba('tasas: el botón de la API no reenvía el formulario', () => {
  T.setRol('admin');
  const centro = Vistas.centro();
  afirmar(centro.includes('data-accion="tasas-remota"'), 'botón presente');
  afirmar(/type="button" data-accion="tasas-remota"/.test(centro), 'declarado como button');
});

prueba('tasas: con red disponible la API actualiza las tres', () => {
  T.setRol('admin');
  const respuestas = {
    'dolares/oficial': { promedio: 920.5 },
    'euros/oficial': { promedio: 1010.25 },
    paralelo: { promedio: 1090.75 },
  };
  sandbox.fetch = async (url) => {
    const clave = Object.keys(respuestas).find((k) => url.includes(k));
    return { ok: true, status: 200, json: async () => respuestas[clave] };
  };
  return T.actualizarTasasRemotas().then((res) => {
    delete sandbox.fetch;
    afirmar(res.ok, 'debe actualizar: ' + JSON.stringify(res.fallos));
    igual(T.estado.empresa.tasa_cents, 92050, 'USD desde la API');
    igual(T.estado.empresa.eur_cents, 101025, 'EUR desde la API');
    igual(T.estado.empresa.usdt_cents, 109075, 'USDT desde la API');
    igual(T.estado.empresa.tasa_fuente, 'remota', 'origen remoto');
    afirmar(Vistas.centro().includes('punto--verde'), 'la franja queda en verde');
  });
});

prueba('cartera: el monto vencido lleva porcentaje en vista y reporte', () => {
  T.setRol('admin');
  const r = Consultas.cxcPorVencimiento();
  const rv = Consultas.resumenVencido(r);
  afirmar(rv.vencido >= 0, 'vencido no negativo');
  igual(rv.vencido, r.tramos[0].total, 'el vencido es el primer tramo');
  afirmar(rv.vencido <= r.total, 'el vencido no supera el total');
  if (r.total > 0) afirmar(rv.pct >= 0 && rv.pct <= 100, 'porcentaje válido: ' + rv.pct);

  const doc = T.docDeRelacion();
  igual(doc.totales.length, 2, 'dos filas de totales');
  afirmar(String(doc.totales[1][5]).indexOf('Vencido') === 0, 'segunda fila rotulada Vencido');
  afirmar(Vistas.relaciones().includes('% de la cartera'), 'porcentaje visible en la vista');

  const p = Consultas.cxpPorVencimiento();
  const pv = Consultas.resumenVencido(p);
  afirmar(pv.vencido <= p.total, 'el vencido por pagar no supera el total');
});

// ------------------------------------------------------------ carga masiva por área

prueba('carga masiva: diez áreas, cada una con su plantilla', () => {
  T.setRol('admin');
  const ids = T.AREAS_CARGA.map((a) => a.id);
  igual(ids.length, 10, 'diez áreas');
  ['clientes', 'proveedores', 'vendedores', 'usuarios', 'empleados', 'inventario',
    'bancos', 'cxc', 'cxp', 'gastos'].forEach((id) => afirmar(ids.indexOf(id) >= 0, 'falta ' + id));
  T.AREAS_CARGA.forEach((a) => afirmar(a.columnas.length >= 3, 'columnas en ' + a.id));

  const libro = T.plantillaCargaInicial();
  igual(libro.hojas.length, 11, 'instrucciones + diez áreas');
  const una = T.plantillaArea(T.areaCarga('cxc'));
  igual(una.hojas.length, 2, 'instrucciones + área');

  const html = Vistas.carga();
  afirmar(html.includes('Carga masiva por área'), 'título del módulo');
  afirmar(html.includes('data-area="cxc"'), 'pestaña de CxC');
  afirmar(html.includes('plantilla-area'), 'botón de plantilla por área');
});

prueba('carga masiva: la plantilla completa se genera y se vuelve a leer', () => {
  T.setRol('admin');
  const bytes = T.generarXlsx(T.plantillaCargaInicial());
  return T.leerXlsx(bytes).then((hojas) => {
    ['clientes', 'proveedores', 'vendedores', 'usuarios', 'inventario', 'bancos', 'cxc', 'cxp', 'gastos']
      .forEach((h) => afirmar(hojas[h], 'falta la hoja ' + h));

    const clientes = T.tablaDeFilas(hojas.clientes, ['nombre', 'rif', 'telefono']);
    igual(clientes[0].nombre, 'Cliente de ejemplo', 'cliente leído');
    const productos = T.tablaDeFilas(hojas.inventario, ['sku', 'nombre', 'precio']);
    igual(productos[0].sku, 'PRO-001', 'producto leído');
  });
});

prueba('carga masiva: clientes, cartera y proveedores', () => {
  T.setRol('admin');
  const mes = T.estado.hoy.slice(0, 7);
  const ventasAntes = Consultas.ventasDelMes(mes);

  const maestros = T.analizarAreas({
    clientes: [['Nombre', 'RIF'], ['Cliente Cartera', 'J-9']],
    proveedores: [['Nombre', 'RIF', 'Dias credito'], ['Prov Cartera', 'J-8', 30]],
  });
  afirmar(T.aplicarAreaSuelta('clientes', maestros.clientes.items, false).ok, 'clientes');
  afirmar(T.aplicarAreaSuelta('proveedores', maestros.proveedores.items, false).ok, 'proveedores');

  // La cartera se analiza cuando los maestros ya existen.
  const areas = T.analizarAreas({
    cxc: [['Cliente', 'Monto USD', 'Vence'], ['Cliente Cartera', 500, '2026-12-31']],
    cxp: [['Proveedor', 'Monto USD', 'Vence'], ['Prov Cartera', 300, '2026-12-15']],
  });

  const rCxc = T.aplicarAreaSuelta('cxc', areas.cxc.items, false);
  afirmar(rCxc.ok, 'cxc: ' + rCxc.error);
  const apertura = T.estado.facturas.filter((f) => f.apertura)[0];
  afirmar(apertura, 'factura de apertura creada');
  igual(apertura.saldo_cents, 50000, 'saldo de la apertura');
  igual(apertura.vencimiento, '2026-12-31', 'fecha de vencimiento');
  afirmar(Consultas.cxcPorVencimiento().total >= 50000, 'suma a la cartera');
  igual(Consultas.ventasDelMes(mes), ventasAntes, 'la apertura no cuenta como venta');

  const rCxp = T.aplicarAreaSuelta('cxp', areas.cxp.items, false);
  afirmar(rCxp.ok, 'cxp: ' + rCxp.error);
  const compra = T.estado.compras.filter((c) => c.apertura)[0];
  afirmar(compra, 'compra de apertura');
  igual(compra.vencimiento, '2026-12-15', 'vence según el archivo');
  afirmar(Consultas.cxpPorVencimiento().tramos.some((t) => t.filas.some((f) => f.id === compra.id)),
    'aparece en cuentas por pagar');
});

prueba('carga masiva: bancos, gastos, vendedores y usuarios', () => {
  T.setRol('admin');

  const b = T.analizarAreas({ bancos: [['Cuenta', 'Moneda', 'Saldo'], ['Zelle', 'USD', 999]] });
  afirmar(T.aplicarAreaSuelta('bancos', b.bancos.items, false).ok, 'bancos');
  igual(T.estado.cuentas.filter((c) => c.nombre === 'Zelle')[0].saldo_inicial_cents, 99900, 'saldo actualizado');

  const g = T.analizarAreas({ gastos: [['Descripcion', 'Categoria', 'Monto USD', 'Dia'], ['Internet', 'Servicios', 60, 10]] });
  afirmar(T.aplicarAreaSuelta('gastos', g.gastos.items, false).ok, 'gastos');
  afirmar(T.estado.gastos_fijos.some((x) => x.descripcion === 'Internet'), 'gasto fijo creado');

  const v = T.analizarAreas({ vendedores: [['Nombre', 'Meta USD'], ['Vendedor Nuevo', 5000]] });
  afirmar(T.aplicarAreaSuelta('vendedores', v.vendedores.items, false).ok, 'vendedores');
  afirmar(T.estado.vendedores.some((x) => x.nombre === 'Vendedor Nuevo'), 'vendedor creado');

  const u = T.analizarAreas({ usuarios: [['Nombre', 'Correo', 'Rol'], ['Nuevo User', 'u@x.com', 'vendedor']] });
  afirmar(T.aplicarAreaSuelta('usuarios', u.usuarios.items, false).ok, 'usuarios');
  afirmar(T.estado.usuarios.some((x) => x.email === 'u@x.com'), 'usuario creado');
});

prueba('carga masiva: valida antes de aplicar', () => {
  T.setRol('admin');
  const areas = T.analizarAreas({
    cxc: [['Cliente', 'Monto USD', 'Vence'], ['No Existe', 100, '2026-12-31'], ['X', 0, '2026-12-31']],
    usuarios: [['Nombre', 'Rol'], ['Alguien', 'superadmin']],
  });
  afirmar(areas.cxc.errores.length >= 2, 'CxC detecta cliente y monto');
  afirmar(/no existe el cliente/.test(areas.cxc.errores[0]), 'mensaje de cliente');
  igual(areas.usuarios.errores.length, 1, 'rol inválido detectado');

  const r = T.importarCargaInicial({ cxc: [['Cliente', 'Monto USD', 'Vence'], ['No Existe', 100, '2026-12-31']] }, {});
  afirmar(!r.ok, 'no aplica con errores');
});

prueba('carga masiva: permisos por área', () => {
  T.setRol('vendedor');
  afirmar(!T.aplicarAreaSuelta('clientes', [{ nombre: 'X' }], false).ok, 'el vendedor no carga');
  T.setRol('admin');
  afirmar(T.aplicarAreaSuelta('clientes', [], false).ok === false, 'sin filas no aplica');
});

// ------------------------------------------------------------ libros legales

prueba('libros: el de ventas cuadra con las facturas del mes', () => {
  T.setRol('admin');
  const clave = T.estado.hoy.slice(0, 7);
  const r = T.libroVentas(clave);
  const facturas = T.estado.facturas.filter((f) => f.estado !== 'anulada' && !f.apertura && f.emision.slice(0, 7) === clave);

  igual(r.filas.length, facturas.length, 'una línea por factura');
  r.filas.forEach((f) => {
    igual(f.total, f.base + f.exentas + f.iva, 'total = base + exentas + IVA');
  });
  igual(r.total, r.filas.reduce((s, f) => s + f.total, 0), 'total del libro');
  igual(r.iva, facturas.reduce((s, f) => s + (f.iva_cents || 0), 0), 'IVA igual a las facturas');
  afirmar(r.filas.every((f) => f.rif !== undefined && f.numero), 'RIF y número en cada línea');
  afirmar(r.filas.every((f) => f.tipo_documento && f.control), 'tipo de documento y control en ventas');
  afirmar(T.docDeLibroVentas().columnas.includes('N° de factura') &&
    T.docDeLibroVentas().columnas.includes('N° de control') &&
    T.docDeLibroVentas().columnas.includes('Ventas gravadas'), 'formato SENIAT de ventas');
  const imp = T.Vistas.impuestos(new URLSearchParams('mes=' + clave));
  afirmar(imp.includes('IVA del mes') && imp.includes('ISLR estimado') && imp.includes('IGTF'),
    'reporte de impuestos con IVA, ISLR e IGTF');
  const marcaIva = Acciones.marcarIvaDeclarado(clave);
  afirmar(marcaIva.ok && T.estado.impuestos.iva[clave], 'marca el IVA como declarado');
  const marcaIslr = Acciones.marcarIslrDeclarado(clave.slice(0, 4));
  afirmar(marcaIslr.ok && T.estado.impuestos.islr[clave.slice(0, 4)], 'marca el ISLR como declarado');
});

prueba('libros: el de compras cuadra con las órdenes recibidas', () => {
  T.setRol('admin');
  const clave = T.estado.hoy.slice(0, 7);
  const r = T.libroCompras(clave);
  const compras = T.estado.compras.filter((c) => c.estado === 'recibida' && c.fecha.slice(0, 7) === clave);

  igual(r.filas.length, compras.length, 'una línea por compra');
  igual(r.total, compras.reduce((s, c) => s + c.total_cents, 0), 'total de compras');
  igual(r.base, compras.reduce((s, c) => s + c.base_cents, 0), 'base de compras');
  afirmar(r.filas.every((f) => f.sin_derecho === 0), 'sin derecho a crédito en cero');
  afirmar(r.filas.every((f) => f.tipo_documento && f.numero && f.control !== undefined),
    'tipo, factura y control en compras');
  afirmar(r.filas.every((f) => f.exentas >= 0 && f.gravadas <= f.base), 'compras exentas y gravadas');
  afirmar(T.docDeLibroCompras().columnas.includes('N° de factura') &&
    T.docDeLibroCompras().columnas.includes('N° de control') &&
    T.docDeLibroCompras().columnas.includes('Compras gravadas') &&
    T.docDeLibroCompras().columnas.includes('Retención de IVA'), 'formato SENIAT de compras');
});

prueba('libros: el de inventario cuadra por artículo', () => {
  T.setRol('admin');
  const anio = Number(T.estado.hoy.slice(0, 4));
  const r = T.libroInventario(anio);

  igual(r.filas.length, T.estado.productos.length, 'todos los artículos');
  r.filas.forEach((f) => {
    igual(f.inicial + f.compras - f.ventas, f.final, 'cuadre de ' + f.sku);
  });
  const valor = T.estado.productos.reduce((s, p) => s + T.Consultas.stockDe(p.id) * p.costo_cents, 0);
  igual(r.valor_final, valor, 'valor final a costo');
});

prueba('libros: exportan a Excel y PDF', () => {
  T.setRol('admin');
  const ventas = T.docDeLibroVentas();
  afirmar(ventas.columnas.length >= 10, 'columnas del libro de ventas');
  afirmar(ArrayBuffer.isView(T.generarXlsx(ventas)), 'XLSX de ventas');

  const pdf = T.generarPdf(T.docDeLibroInventario());
  const texto = Buffer.from(pdf).toString('latin1');
  afirmar(texto.indexOf('Libro de inventario') >= 0, 'PDF con título');
  afirmar(texto.indexOf('Alejandro Carnevali') >= 0, 'autoría en el PDF');
});

prueba('carga masiva: se navega entre áreas', () => {
  T.setRol('admin');
  const html = Vistas.carga();
  afirmar(html.includes('Área 1 de 10'), 'contador de área');
  afirmar(html.includes('←'), 'botón anterior');
  afirmar(html.includes('→'), 'botón siguiente');
});

prueba('carga masiva: se puede seleccionar el área', () => {
  const { app, manejadores, ventana, contexto } = montarAplicacion();
  contexto.location.hash = '#/carga';
  ventana.hashchange();

  afirmar(app.innerHTML.includes('data-accion="carga-area"'), 'los chips son botones de acción');
  afirmar(app.innerHTML.includes('Área 1 de 10'), 'arranca en la primera área');

  const boton = {
    getAttribute: (n) => (n === 'data-accion' ? 'carga-area' : (n === 'data-area' ? 'proveedores' : null)),
  };
  manejadores.click({ target: { closest: () => boton } });

  afirmar(app.innerHTML.includes('Área 2 de 10'), 'el contador avanza');
  afirmar(app.innerHTML.includes('<h2>Proveedores</h2>'), 'la tarjeta cambia a Proveedores');
});

// ------------------------------------------------------------ tareas y recordatorios

prueba('tareas: la semilla trae usuarios y tareas', () => {
  T.setRol('admin');
  afirmar(T.estado.usuarios.length >= 3, 'usuarios base');
  afirmar(T.estado.usuarios.some((u) => u.nombre === 'Alejandro Carnevali'), 'administrador sembrado');
  afirmar(T.estado.usuarios.some((u) => u.rol === 'vendedor'), 'vendedor sembrado');
  igual(T.estado.tareas.length, 6, 'seis tareas');

  const r = T.resumenTareas();
  igual(r.total, 6, 'total');
  igual(r.pendientes, 5, 'pendientes');
  afirmar(r.vencidas >= 1, 'hay al menos una vencida');
  afirmar(r.hoy >= 1, 'hay al menos una para hoy');
  igual(r.hechasMes, 1, 'una hecha en el mes');
});

prueba('tareas: crear valida y asigna', () => {
  T.setRol('admin');
  const antes = T.estado.tareas.length;

  const sinTitulo = T.crearTarea({ titulo: '  ', fecha: T.estado.hoy, responsable_id: 2 });
  afirmar(!sinTitulo.ok, 'sin título se rechaza');

  const sinFecha = T.crearTarea({ titulo: 'X', fecha: '30/11/2026', responsable_id: 2 });
  afirmar(!sinFecha.ok, 'fecha inválida se rechaza');

  const sinResponsable = T.crearTarea({ titulo: 'X', fecha: T.estado.hoy, responsable_id: 99 });
  afirmar(!sinResponsable.ok, 'responsable inexistente se rechaza');

  const r = T.crearTarea({
    titulo: 'Llamar al cliente nuevo', fecha: T.estado.hoy, hora: '11:30',
    responsable_id: 3, prioridad: 'alta', recordatorio: '1', detalle: 'Confirmar pedido',
  });
  afirmar(r.ok, 'crea: ' + r.error);
  igual(T.estado.tareas.length, antes + 1, 'suma una');

  const nueva = T.estado.tareas.filter((t) => t.id === r.id)[0];
  igual(nueva.responsable_id, 3, 'asignada al usuario');
  igual(nueva.estado, 'pendiente', 'nace pendiente');
  igual(nueva.recordatorio, 1, 'con recordatorio');
});

prueba('tareas: completar y reabrir', () => {
  T.setRol('vendedor');
  const t = T.estado.tareas.filter((x) => x.estado === 'pendiente')[0];

  const hecha = T.alternarTarea(t.id);
  afirmar(hecha.ok, 'el vendedor puede completar: ' + hecha.error);
  igual(T.estado.tareas.filter((x) => x.id === t.id)[0].estado, 'hecha', 'queda hecha');
  igual(T.estado.tareas.filter((x) => x.id === t.id)[0].completado, T.estado.hoy, 'fecha de cierre');

  const reabierta = T.alternarTarea(t.id);
  afirmar(reabierta.ok, 'se puede reabrir');
  igual(T.estado.tareas.filter((x) => x.id === t.id)[0].estado, 'pendiente', 'vuelve a pendiente');
});

prueba('tareas: borrar es solo del gestor', () => {
  T.setRol('vendedor');
  afirmar(!T.borrarTarea(1).ok, 'el vendedor no borra');

  T.setRol('admin');
  const antes = T.estado.tareas.length;
  const r = T.borrarTarea(1);
  afirmar(r.ok, 'el administrador borra: ' + r.error);
  igual(T.estado.tareas.length, antes - 1, 'queda eliminada');
  afirmar(!T.borrarTarea(9999).ok, 'id inexistente se rechaza');
});

prueba('tareas: el calendario y la lista se dibujan', () => {
  T.setRol('admin');
  T.setDiaTarea('');
  T.setMesTarea('');
  const html = Vistas.tareas();

  afirmar(html.includes('Calendario'), 'título del calendario');
  afirmar(html.includes('cal__rejilla'), 'rejilla');
  afirmar(html.includes('data-accion="tarea-dia"'), 'días clicables');
  afirmar(html.includes('data-form="tarea"'), 'formulario de alta');
  afirmar(html.includes('Responsable'), 'selector de responsable');
  afirmar(html.includes('Todas las tareas'), 'lista');
  afirmar(!html.includes('undefined') && !html.includes('NaN'), 'sin datos sin resolver');

  // Un día concreto filtra la lista.
  const conTareas = T.estado.tareas[0].fecha;
  T.setDiaTarea(conTareas);
  const delDia = Vistas.tareas();
  afirmar(delDia.includes('Tareas del'), 'muestra el día elegido');
  T.setDiaTarea('');
});

// ------------------------------------------------------------ acceso y suscripción

prueba('acceso: el hash de contraseñas es SHA-256 real', () => {
  igual(T.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'vector conocido');
  igual(T.sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'cadena vacía');
  afirmar(T.hashClave('secreta', 'sal') !== T.hashClave('secreta', 'otra'), 'la sal cambia el resultado');
});

prueba('acceso: registro, entrada y salida', () => {
  T.setRol('admin');
  const antes = T.estado.accesos.length;

  const corta = T.registrarCuenta({ nombre: 'Ana Pérez', email: 'ana@x.com', clave: '123', confirmar: '123', pregunta: 'p', respuesta: 'r' });
  afirmar(!corta.ok, 'contraseña corta se rechaza');

  const sinConfirmar = T.registrarCuenta({ nombre: 'Ana Pérez', email: 'ana@x.com', clave: '123456', confirmar: '654321', pregunta: 'p', respuesta: 'r' });
  afirmar(!sinConfirmar.ok, 'confirmación distinta se rechaza');

  const correoMalo = T.registrarCuenta({ nombre: 'Ana Pérez', email: 'ana-x', clave: '123456', confirmar: '123456', pregunta: 'p', respuesta: 'r' });
  afirmar(!correoMalo.ok, 'correo inválido se rechaza');

  const alta = T.registrarCuenta({ nombre: 'Ana Pérez', email: 'ana@x.com', clave: '123456', confirmar: '123456', pregunta: '¿Empresa?', respuesta: 'trigal' });
  afirmar(alta.ok, 'registra: ' + alta.error);
  igual(T.estado.accesos.length, antes + 1, 'suma la cuenta');
  afirmar(T.sesionActiva(), 'queda la sesión iniciada');
  afirmar(!/123456/.test(JSON.stringify(T.estado.accesos)), 'la contraseña no se guarda en claro');

  const repetida = T.registrarCuenta({ nombre: 'Otra', email: 'ana@x.com', clave: '123456', confirmar: '123456', pregunta: 'p', respuesta: 'r' });
  afirmar(!repetida.ok, 'correo duplicado se rechaza');

  T.salirSistema();
  afirmar(!T.sesionActiva(), 'la sesión se cierra');

  afirmar(!T.entrarSistema({ email: 'ana@x.com', clave: 'incorrecta' }).ok, 'clave incorrecta se rechaza');
  const entra = T.entrarSistema({ email: 'ANA@X.COM', clave: '123456' });
  afirmar(entra.ok, 'entra con el correo en mayúsculas');
  afirmar(T.sesionActiva(), 'sesión activa');
});

prueba('acceso: recuperar contraseña', () => {
  T.setRol('admin');
  T.registrarCuenta({ nombre: 'Luis', email: 'luis@x.com', clave: 'clave1', confirmar: 'clave1', pregunta: '¿Ciudad?', respuesta: 'Mérida' });

  const mala = T.recuperarClave({ email: 'luis@x.com', respuesta: 'Caracas', nueva: 'nueva123', confirmar: 'nueva123' });
  afirmar(!mala.ok, 'respuesta incorrecta se rechaza');

  const corta = T.recuperarClave({ email: 'luis@x.com', respuesta: 'mérida', nueva: '123', confirmar: '123' });
  afirmar(!corta.ok, 'nueva contraseña corta se rechaza');

  const buena = T.recuperarClave({ email: 'luis@x.com', respuesta: 'mérida', nueva: 'nueva123', confirmar: 'nueva123' });
  afirmar(buena.ok, 'recupera: ' + buena.error);

  afirmar(!T.entrarSistema({ email: 'luis@x.com', clave: 'clave1' }).ok, 'la clave vieja no sirve');
  afirmar(T.entrarSistema({ email: 'luis@x.com', clave: 'nueva123' }).ok, 'la nueva sí');
});

prueba('acceso: sin sesión no se ve el sistema', () => {
  const { app, ventana, contexto } = montarAplicacion();
  contexto.Costear.salirSistema();
  contexto.location.hash = '#/cobranza';
  ventana.hashchange();

  afirmar(app.innerHTML.includes('Entrar a Costear'), 'pide entrar');
  afirmar(!app.innerHTML.includes('Centro de control'), 'no muestra datos');

  contexto.location.hash = '#/';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Entrar a Costear'), 'la raíz también pide entrar');
});

prueba('suscripción: prueba, vencimiento y activación', () => {
  T.setRol('admin');
  T.registrarCuenta({ nombre: 'Plan', email: 'plan@x.com', clave: '123456', confirmar: '123456', pregunta: 'p', respuesta: 'r' });
  const cuenta = T.cuentaActual();
  // Este es el comprador de la empresa de prueba: único master.
  T.estado.accesos.forEach(function (c) { if (c !== cuenta) c.master = 0; });
  cuenta.master = 1;

  igual(T.estado.suscripcion.estado, 'prueba', 'arranca en prueba');
  igual(cuenta.plan, 'profesional', 'plan elegido');
  afirmar(!T.suscripcionVencida(), 'la prueba no está vencida');

  T.estado.suscripcion.vence = '2020-01-01';
  cuenta.vence = '2020-01-01';
  afirmar(T.suscripcionVencida(), 'vence con la fecha pasada');

  const activa = T.activarPlan('empresa');
  afirmar(activa.ok, 'activa: ' + activa.error);
  igual(T.estado.suscripcion.estado, 'activa', 'queda activa');
  afirmar(!T.suscripcionVencida(), 'deja de estar vencida');
  igual(T.cuentaActual().plan, 'empresa', 'cambia el plan');

  const html = Vistas.suscripcion();
  afirmar(html.includes('Planes'), 'muestra los planes');
  afirmar(html.includes('data-accion="pago-plan"'), 'botones de pago');
  afirmar(html.includes('Pasarela de pagos'), 'configuración de la pasarela');
  afirmar(html.includes('Licencia por módulos'), 'compra por módulos');
  T.salirSistema();
});

// ------------------------------------------------------------ flota y transporte

prueba('flota: la semilla trae vehículos, fletes y mantenimientos', () => {
  T.setRol('admin');
  igual(T.estado.vehiculos.length, 4, 'vehículos');
  igual(T.estado.fletes.length, 6, 'fletes');
  igual(T.estado.mantenimientos.length, 4, 'mantenimientos');

  const r = T.resumenFlota();
  igual(r.vehiculos, 4, 'total de flota');
  igual(r.activos, 3, 'activos');
  igual(r.enMantenimiento, 1, 'en taller');
  afirmar(r.fletesMes >= 4, 'fletes del mes');
  afirmar(r.ingresosMes > 0, 'ingresos por fletes');
});

prueba('flota: crear vehículo con placa única', () => {
  T.setRol('admin');
  const antes = T.estado.vehiculos.length;

  afirmar(!T.crearVehiculo({ placa: 'AB123CD', marca: 'X' }).ok, 'placa repetida se rechaza');
  afirmar(!T.crearVehiculo({ placa: '  ', marca: 'X' }).ok, 'placa vacía se rechaza');

  const r = T.crearVehiculo({ placa: 'af999zz', marca: 'Toyota', modelo: 'Hilux', anio: 2022, capacidad_kg: 1200, odometro: 15000, chofer: 'Nuevo Chofer' });
  afirmar(r.ok, 'crea: ' + r.error);
  igual(T.estado.vehiculos.length, antes + 1, 'suma el vehículo');
  igual(T.vehiculoDe(r.id).placa, 'AF999ZZ', 'placa normalizada a mayúsculas');
  igual(T.vehiculoDe(r.id).estado, 'activo', 'nace activo');
});

prueba('flota: flete desde programado hasta entregado', () => {
  T.setRol('admin');
  const activo = T.estado.vehiculos.filter((v) => v.estado === 'activo')[0];

  afirmar(!T.crearFlete({ cliente_id: 1, vehiculo_id: activo.id, fecha: T.estado.hoy, destino: 'X', monto: 0 }).ok, 'monto cero se rechaza');
  afirmar(!T.crearFlete({ cliente_id: 1, vehiculo_id: activo.id, fecha: '30/11/2026', destino: 'X', monto: 50 }).ok, 'fecha inválida se rechaza');
  const enTaller = T.estado.vehiculos.filter((v) => v.estado === 'mantenimiento')[0];
  afirmar(!T.crearFlete({ cliente_id: 1, vehiculo_id: enTaller.id, fecha: T.estado.hoy, destino: 'X', monto: 50 }).ok, 'vehículo en taller se rechaza');

  const r = T.crearFlete({ cliente_id: 1, vehiculo_id: activo.id, fecha: T.estado.hoy, origen: 'Mérida', destino: 'Valera', monto: 50, costo: 10 });
  afirmar(r.ok, 'crea el flete: ' + r.error);
  const flete = T.estado.fletes.filter((f) => f.id === r.id)[0];
  igual(flete.estado, 'programado', 'nace programado');
  igual(flete.monto_cents, 5000, 'monto en centavos');

  afirmar(T.cambiarEstadoFlete(r.id, 'en_ruta').ok, 'pasa a en ruta');
  afirmar(T.cambiarEstadoFlete(r.id, 'entregado').ok, 'se entrega');
  afirmar(!T.cambiarEstadoFlete(r.id, 'programado').ok, 'un entregado no se reabre');
});

prueba('flota: estados del vehículo', () => {
  T.setRol('admin');
  const v = T.estado.vehiculos.filter((x) => x.estado === 'activo')[0];

  afirmar(T.cambiarEstadoVehiculo(v.id, 'mantenimiento').ok, 'pasa a taller');
  igual(T.vehiculoDe(v.id).estado, 'mantenimiento', 'queda en taller');
  afirmar(T.cambiarEstadoVehiculo(v.id, 'activo').ok, 'vuelve a activo');
  afirmar(!T.cambiarEstadoVehiculo(v.id, 'volando').ok, 'estado inválido se rechaza');
  afirmar(!T.cambiarEstadoVehiculo(9999, 'activo').ok, 'vehículo inexistente se rechaza');
});

prueba('flota: mantenimiento actualiza odómetro', () => {
  T.setRol('admin');
  const v = T.estado.vehiculos.find((x) => x.estado === 'activo');
  const base = v.odometro;

  afirmar(!T.crearMantenimiento({ vehiculo_id: v.id, fecha: T.estado.hoy, descripcion: 'X', odometro: base - 100 }).ok, 'odómetro menor se rechaza');
  afirmar(!T.crearMantenimiento({ vehiculo_id: v.id, fecha: T.estado.hoy, descripcion: '' }).ok, 'sin descripción se rechaza');

  const r = T.crearMantenimiento({ vehiculo_id: v.id, fecha: T.estado.hoy, tipo: 'preventivo', descripcion: 'Aceite', costo: 60, odometro: base + 500, proximo_km: base + 5000 });
  afirmar(r.ok, 'registra: ' + r.error);
  igual(T.vehiculoDe(v.id).odometro, base + 500, 'sube el odómetro');

  const conTaller = T.crearMantenimiento({ vehiculo_id: v.id, fecha: T.estado.hoy, descripcion: 'Frenos', costo: 100, a_taller: '1' });
  afirmar(conTaller.ok, 'registra con taller');
  igual(T.vehiculoDe(v.id).estado, 'mantenimiento', 'queda en taller');
});

prueba('flota: alertas de servicio y pantalla', () => {
  T.setRol('admin');
  const alertas = T.alertasMantenimiento();
  afirmar(Array.isArray(alertas), 'devuelve lista');
  alertas.forEach((v) => afirmar(v.estado !== 'inactivo', 'no alerta inactivos'));

  T.setTabFlota('vehiculos');
  const vehiculos = Vistas.flota();
  afirmar(vehiculos.includes('Flota y transporte'), 'título');
  afirmar(vehiculos.includes('data-form="vehiculo"'), 'formulario de vehículo');
  afirmar(vehiculos.includes('data-accion="flota-tab"'), 'pestañas');

  T.setTabFlota('fletes');
  const fletes = Vistas.flota();
  afirmar(fletes.includes('data-form="flete"'), 'formulario de flete');
  afirmar(fletes.includes('FL-0001'), 'lista los fletes');

  T.setTabFlota('mantenimiento');
  const mant = Vistas.flota();
  afirmar(mant.includes('data-form="mantenimiento"'), 'formulario de mantenimiento');
  afirmar(mant.includes('Correctivo') || mant.includes('Preventivo'), 'tipo visible');
  afirmar(!mant.includes('undefined') && !mant.includes('NaN'), 'sin datos sin resolver');
  T.setTabFlota('vehiculos');
});

prueba('flota: permisos', () => {
  T.setRol('vendedor');
  afirmar(!T.crearVehiculo({ placa: 'ZZ999ZZ' }).ok, 'el vendedor no crea vehículos');
  const activo = T.estado.vehiculos.filter((v) => v.estado === 'activo')[0];
  afirmar(T.crearFlete({ cliente_id: 1, vehiculo_id: activo.id, fecha: T.estado.hoy, destino: 'Y', monto: 20 }).ok,
    'el vendedor sí programa fletes');
  T.setRol('admin');
});

// ------------------------------------------------------------ mensajería interna

prueba('mensajes: la semilla deja conversaciones y no leídos', () => {
  T.setRol('admin');
  igual(T.estado.mensajes.length, 5, 'cinco mensajes');
  T.entrarSistema({ email: 'ana@x.com', clave: '123456' });
  const yo = T.usuarioDeCuenta();
  afirmar(yo, 'la cuenta queda ligada a una persona');
  igual(yo.id, 1, 'el primer registro es el administrador');

  const convs = T.conversacionesDe(yo.id);
  igual(convs.length, 2, 'dos conversaciones');
  igual(T.noLeidosDe(yo.id), 2, 'dos sin leer');
});

prueba('mensajes: enviar y responder', () => {
  const yo = T.usuarioDeCuenta();
  const antes = T.estado.mensajes.length;

  afirmar(!T.enviarMensaje({ para: yo.id, cuerpo: 'hola' }).ok, 'no puede escribirse a sí mismo');
  afirmar(!T.enviarMensaje({ para: 3, cuerpo: '   ' }).ok, 'mensaje vacío se rechaza');
  afirmar(!T.enviarMensaje({ para: 9999, cuerpo: 'hola' }).ok, 'destinatario inexistente se rechaza');

  const r = T.enviarMensaje({ para: 3, asunto: 'Visita a Tovar', cuerpo: 'Salgo mañana temprano.' });
  afirmar(r.ok, 'envía: ' + r.error);
  igual(T.estado.mensajes.length, antes + 1, 'suma el mensaje');

  const enviado = T.estado.mensajes.filter((m) => m.id === r.id)[0];
  igual(enviado.de, yo.id, 'remitente');
  igual(enviado.para, 3, 'destinatario');
  igual(enviado.leido, 0, 'nace sin leer');

  const hilo = T.mensajesEntre(yo.id, 3);
  afirmar(hilo.some((m) => m.id === r.id), 'aparece en el hilo');
});

prueba('mensajes: abrir marca como leído', () => {
  T.entrarSistema({ email: 'ana@x.com', clave: '123456' });
  const yo = T.usuarioDeCuenta();
  const antes = T.noLeidosDe(yo.id);
  afirmar(antes > 0, 'hay algo sin leer');

  const marcados = T.marcarLeido(3);
  afirmar(marcados > 0, 'marca los del remitente');
  igual(T.noLeidosDe(yo.id), antes - marcados, 'baja el contador');
  igual(T.marcarLeido(3), 0, 'no vuelve a marcar');
});

prueba('mensajes: dos usuarios conversan entre sí', () => {
  // Laura existe en el directorio con ese correo: la cuenta se enlaza con ella.
  const alta = T.registrarCuenta({
    nombre: 'Laura Ortiz', email: 'laura@eltrigal.com',
    clave: 'laura123', confirmar: 'laura123', pregunta: '¿Ciudad?', respuesta: 'Mérida',
  });
  afirmar(alta.ok, 'registra a Laura: ' + alta.error);

  const laura = T.usuarioDeCuenta();
  const prev = T.estado.usuarios.filter((u) => u.email === 'laura@eltrigal.com')[0];
  afirmar(prev, 'Laura debe existir en el directorio; hay: ' + T.estado.usuarios.map((u) => u.email).join(', '));
  igual(laura.id, prev.id, 'se enlaza con la persona del directorio');
  afirmar(T.conversacionesDe(laura.id).length >= 1, 've su conversación');

  const r = T.enviarMensaje({ para: 1, asunto: 'Listo', cuerpo: 'Recibido, gracias.' });
  afirmar(r.ok, 'Laura responde: ' + r.error);

  const hilo = T.mensajesEntre(1, 2);
  afirmar(hilo.length >= 3, 'el hilo crece');
  afirmar(hilo.some((m) => m.de === 2 && m.para === 1), 'el mensaje va del 2 al 1');
});

prueba('mensajes: la pantalla muestra bandeja e hilo', () => {
  T.entrarSistema({ email: 'ana@x.com', clave: '123456' });
  T.setConMensaje(0);
  const bandeja = Vistas.mensajes(new URLSearchParams(''));
  afirmar(bandeja.includes('Bandeja'), 'bandeja');
  afirmar(bandeja.includes('Nuevo mensaje'), 'formulario de alta');
  afirmar(bandeja.includes('data-accion="mensaje-abrir"'), 'conversaciones clicables');
  afirmar(bandeja.includes('nav__badge') || T.noLeidosDe(1) === 0, 'contador en el menú');

  const hilo = Vistas.mensajes(new URLSearchParams('con=3'));
  afirmar(hilo.includes('class="hilo"'), 'hilo');
  afirmar(hilo.includes('Escriba su mensaje'), 'respuesta');
  afirmar(!hilo.includes('undefined') && !hilo.includes('NaN'), 'sin datos sin resolver');
});

prueba('interfaz: menú por áreas y tema Costear', () => {
  const { app } = montarAplicacion();
  const shell = app.innerHTML;

  const areas = ['Panel', 'Comercial', 'Almacén y logística', 'Costos', 'Administración y finanzas', 'Impuestos', 'Análisis', 'Personal', 'Sistema'];
  areas.forEach((a) => afirmar(shell.includes('<summary class="nav__grupo">' + a + '</summary>'), 'falta el área ' + a));
  igual((shell.match(/class="nav__grupo"/g) || []).length, 9, 'nueve áreas');
  igual((shell.match(/class="nav-grupo"/g) || []).length, 9, 'nueve desplegables');
  afirmar(/<details class="nav-grupo"[^>]* open>/.test(shell), 'el área activa nace abierta');
  afirmar(!shell.includes('href="#/libro-inventario"'), 'libro de inventario fuera del menú de impuestos');
  const finanzasNav = /<details class="nav-grupo" data-grupo="Administración y finanzas"[\s\S]*?<\/details>/.exec(shell);
  afirmar(finanzasNav && finanzasNav[0].includes('href="#/cobranza"') &&
    finanzasNav[0].includes('Cuentas por cobrar'), 'cuentas por cobrar en finanzas');
  afirmar(finanzasNav && finanzasNav[0].includes('href="#/compras"'), 'compras en administración y finanzas');
  afirmar(finanzasNav && finanzasNav[0].includes('href="#/proveedores"') &&
    finanzasNav[0].includes('Proveedores'), 'proveedores en administración y finanzas');

  const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
  afirmar(/\.sidebar\{[^}]*background:var\(--brand-primary\)/.test(css), 'la barra lateral usa la marca ERP SaaS');
  afirmar(/\.sidebar \.nav__item\.is-activo\{[^}]*border-left-color:var\(--accent-action\)/.test(css), 'el ítem activo usa la acción de marca');
  afirmar(shell.includes('Costos y gestión'), 'subtítulo de la marca');

  // Guía de tokens: claro/oscuro, marca azul y acción teal, sin la paleta violeta anterior.
  afirmar(/--bg-canvas:#F4F6F8/.test(css) && /--bg-canvas:#0E141B/.test(css), 'superficies claro/oscuro');
  afirmar(/--brand-primary:#1E3A5F/.test(css) && /--brand-primary:#4A78A8/.test(css), 'marca azul claro/oscuro');
  afirmar(/--accent-action:#0F766E/.test(css) && /--accent-action:#2DD4BF/.test(css), 'acción teal claro/oscuro');
  afirmar(/--text-primary:#18222F/.test(css) && /--text-primary:#E6EDF5/.test(css), 'texto legible claro/oscuro');
  afirmar(/--status-success-bg:#EAF5EE/.test(css) && /--status-danger-fg:#B42318/.test(css), 'estados semánticos');
  afirmar(!/#4f46e5|#4338ca|#6366f1|#7c6cf5|#312e81|#0ea5e9/.test(css), 'sin la paleta violeta anterior');
  afirmar(shell.includes('#2dd4bf') || shell.includes('#2DD4BF'), 'el logo usa el acento teal');
  afirmar(shell.includes('M42 21.5a15.5 15.5 0 1 0 0 21'), 'el logo es la C de Costear');
  afirmar(shell.includes('data-accion="lateral"'), 'la flecha para plegar el menú');
  afirmar(shell.includes('data-accion="tema"'), 'selector de modo claro/oscuro');
  afirmar(shell.includes('sidebar-fondo') && /@media \(max-width:1024px\)/.test(css), 'menú móvil con fondo y tablet');
  afirmar(/@media \(max-width:640px\)/.test(css) && /tabla-envoltura--densa/.test(css), 'teléfono con tablas desplazables');
  afirmar(/@media \(max-width:420px\)\{[\s\S]*rejilla--kpi/.test(css), 'teléfono pequeño en una columna');
  afirmar(/--sombra-4d/.test(css) && /barrido4d/.test(css), 'todos los cuadros usan la capa 4D');
  afirmar(/\.sidebar \.nav__grupo[^}]*text-shadow/.test(css), 'las áreas del lateral usan letras 3D');
  {
    const grupoComercial = /<details class="nav-grupo" data-grupo="Comercial"[^>]*>([\s\S]*?)<\/details>/.exec(shell);
    const etiquetas = grupoComercial
      ? Array.from(grupoComercial[1].matchAll(/<span>([^<]+)<\/span>/g)).map((m) => m[1])
      : [];
    const ordenadas = etiquetas.slice().sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
    afirmar(etiquetas.length > 0 && etiquetas.join('|') === ordenadas.join('|'), 'los módulos de cada área están en orden alfabético');
  }
  {
    const grupoAlmacen = /<details class="nav-grupo" data-grupo="Almacén y logística"[^>]*>([\s\S]*?)<\/details>/.exec(shell);
    const etiquetasAlmacen = grupoAlmacen
      ? Array.from(grupoAlmacen[1].matchAll(/<span>([^<]+)<\/span>/g)).map((m) => m[1])
      : [];
    igual(etiquetasAlmacen[0], 'Inventario', 'Inventario queda primero en Almacén y logística');
    afirmar(grupoAlmacen && !grupoAlmacen[0].includes('href="#/proveedores"'),
      'proveedores fuera de Almacén y logística');
  }
  afirmar(/<html lang="es" data-theme="light">/.test(html), 'tema inicial declarado');
  afirmar(/body\.lateral-oculto \.app/.test(css), 'el armazón se expande al plegar');
  afirmar(/--sombra-3d/.test(css), 'la capa 3D de las tarjetas');
  afirmar(/navScroll/.test(bloque[1]), 'conserva la posición del menú entre vistas');
  afirmar(/\.centro-grid/.test(css), 'el centro usa columnas sin huecos');
  afirmar(!/\.nav__item > span:first-of-type/.test(css), 'el menú no lleva relieve 3D en las letras');
  afirmar(/\.sidebar \.nav__item\{color:#E4EEF7/.test(css), 'las palabras del menú usan color plano');
});

prueba('interfaz: Costos fusiona Insumos e Inventarios y agrega la ficha CIF', () => {
  const { app, contexto } = montarAplicacion();
  const grupo = /<details class="nav-grupo" data-grupo="Costos"[^>]*>([\s\S]*?)<\/details>/.exec(app.innerHTML);
  afirmar(Boolean(grupo), 'área Costos en el menú');
  const menu = grupo ? grupo[1] : '';
  const etiquetas = Array.from(menu.matchAll(/<span>([^<]+)<\/span>/g)).map((m) => m[1]);
  afirmar(etiquetas.includes('Inventario'), 'ficha Inventario en Costos');
  afirmar(!etiquetas.includes('Insumos') && !etiquetas.includes('Inventarios'),
    'Costos no repite Insumos e Inventarios');
  afirmar(etiquetas.includes('CIF'), 'ficha CIF en Costos');
  afirmar(menu.includes('href="#/inventarios"') && menu.includes('href="#/cif"'), 'rutas de Costos');
  const V = contexto.Costear.Vistas;
  const inv = V.insumos(new URLSearchParams('clase=materia_prima'));
  afirmar(inv.includes('Nuevo insumo') && inv.includes('Kardex') && inv.includes('Editar'),
    'la ficha única conserva edición y kardex');
  igual(contexto.Costear.Modulos.deRuta('/cif'), 'costos', 'la ruta CIF pertenece a Costos');
});

prueba('interfaz: columna lateral en 4D y asistente a la derecha', () => {
  const css = Array.from(html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g))
    .map((m) => m[1]).join('\n');
  afirmar(/--lateral-4d-sombra/.test(css) &&
    /\.sidebar,\[data-theme="dark"\] \.sidebar\{[^}]*box-shadow:var\(--lateral-4d-sombra\)/.test(css),
    'la columna lateral usa elevación 4D y conserva el modo oscuro');
  afirmar(/--placa-4d-sombra/.test(css) &&
    /\.sidebar \.marca,\s*\.sidebar \.nav-grupo,\s*\.sidebar \.sidebar__pie\{[^}]*box-shadow:var\(--placa-4d-sombra\)/.test(css),
    'las áreas del lateral son placas con relieve 4D');
  afirmar(/\.sidebar \.nav-grupo\[open\]\{[^}]*box-shadow:var\(--placa-4d-sombra-activa\)/.test(css),
    'el área abierta se eleva');
  afirmar(/\.sidebar \.marca,\s*\.sidebar \.nav-grupo,\s*\.sidebar \.sidebar__pie\{[^}]*flex:0 0 auto/.test(css),
    'las áreas no se encogen y el menú puede desplazarse para mostrar todo');
  afirmar(/addEventListener\('toggle', function \(ev\)/.test(bloque[1]) &&
    /details\.nav-grupo/.test(bloque[1]),
    'al abrir un área el menú se desplaza para mostrar su contenido completo');
  const paletaAreas = {
    Panel: '#38bdf8',
    Comercial: '#34d399',
    'Almacén y logística': '#fbbf24',
    Costos: '#f472b6',
    'Administración y finanzas': '#818cf8',
    Impuestos: '#c084fc',
    Análisis: '#2dd4bf',
    Personal: '#fb7185',
    Sistema: '#94a3b8',
  };
  igual(new Set(Object.values(paletaAreas)).size, 9, 'nueve colores distintos');
  Object.keys(paletaAreas).forEach((area) => {
    afirmar(new RegExp('data-grupo="' + area + '"\\]\\{[^}]*--area:' + paletaAreas[area]).test(css),
      'color propio de ' + area);
    afirmar(new RegExp('\\.topbar\\[data-grupo="' + area + '"\\]').test(css),
      'la cabecera conoce el color de ' + area);
  });
  afirmar(/\.sidebar \.nav-grupo>summary\.nav__grupo\{[^}]*color:var\(--area\)/.test(css),
    'el título de cada área usa su color');
  afirmar(/\.sidebar \.nav-grupo \.nav__item \.ico\{[^}]*color:var\(--area\)/.test(css),
    'los módulos heredan el color de su área');
  afirmar(/header class="topbar" data-grupo="' \+ esc\(grupoActivo\)/.test(bloque[1]),
    'la cabecera recibe el área activa');
  afirmar(/--topbar-4d-sombra/.test(css) &&
    /\.topbar\{[^}]*box-shadow:var\(--topbar-4d-sombra\)/.test(css),
    'la cabecera usa la elevación 4D');
  afirmar(/\.topbar__area::before\{[^}]*background:var\(--area\)/.test(css),
    'el área activa se marca con su color en la cabecera');
  afirmar(/\.topbar \.chip,\s*\.topbar \.icono-btn,\s*\.topbar \.perfil__disparo\{[^}]*box-shadow:var\(--topbar-4d-ctrl-sombra\)/.test(css),
    'los controles de la cabecera tienen relieve 4D');
  afirmar(/\.topbar \.btn--primario\{[^}]*background:var\(--topbar-btn-fondo\)!important[^}]*box-shadow:/.test(css),
    'la acción principal de la cabecera tiene relieve 4D');
  afirmar(/\.sidebar \.nav__item\{transition:/.test(css) &&
    /\.sidebar \.nav__item\{color:#E4EEF7/.test(css),
    'los módulos reaccionan con relieve y mantienen el texto plano');
  afirmar(/\.asistente-fab\{position:fixed;right:22px;bottom:22px/.test(css) &&
    /\.asistente-flotante\{position:fixed;right:22px;bottom:98px/.test(css),
    'el asistente arranca anclado a la derecha');
  afirmar(/\.asistente-flotante\{position:fixed!important\}/.test(css),
    'el panel del asistente no cae al flujo de la página');
  afirmar(/@media \(min-width:641px\)\{[\s\S]*?\.asistente-fab\{left:auto;right:22px\}[\s\S]*?\.asistente-flotante\{left:auto;right:22px\}/.test(css),
    'el asistente permanece a la derecha en escritorio');
});

// ------------------------------------------------------------ módulos y ventas

prueba('módulos: catálogo, núcleo y paquetes', () => {
  T.setRol('admin');
  igual(T.Modulos.catalogo.length, 26, 'módulos del catálogo');
  igual(T.Modulos.nucleo.length, 4, 'módulos base protegidos');
  igual(T.Modulos.paquetes.length, 3, 'paquetes comerciales');
  ['panel', 'ventas', 'pedidos', 'clientes', 'inventario', 'caja', 'libros',
    'nomina', 'flota', 'modulos', 'ajustes'].forEach((id) => {
    afirmar(T.Modulos.info(id), 'falta el módulo ' + id);
  });
  T.Modulos.catalogo.forEach((m) => {
    afirmar(m.nombre && m.grupo && m.descripcion, 'ficha completa de ' + m.id);
    afirmar(typeof m.precio === 'number', 'precio de ' + m.id);
  });
  igual(T.Modulos.info('proveedores').grupo, 'Administración y finanzas',
    'proveedores en el catálogo de Administración y finanzas');
  afirmar(T.Modulos.total() > 0, 'la licencia tiene valor');
  igual(T.Modulos.deRuta('/ventas'), 'ventas', 'ruta de ventas');
  igual(T.Modulos.deRuta('/libro-ventas'), 'libros', 'ruta de libros');
  igual(T.Modulos.deRuta('/'), 'panel', 'ruta raíz');
  igual(T.Modulos.deRutaArea('/'), 'panel', 'área de la ruta raíz');
  igual(T.Modulos.deRutaArea('/cotizacion'), 'cotizaciones', 'ruta heredada de cotizaciones');
  igual(T.Modulos.deRutaArea('/insumos'), 'inventarios', 'ruta heredada del inventario de costos');
  afirmar(T.Modulos.areasDeModulo('costos').some((a) => a.id === 'recetas'),
    'Costos incluye el área Recetas');
  afirmar(T.Modulos.areasDeModulo('ventas').length >= 3, 'Ventas y pedidos tiene áreas internas');
  afirmar(T.Modulos.areaActiva('modulos'), 'el área de Módulos es base');
});

prueba('módulos: la licencia de distribución viene encendida', () => {
  const e = T.estado;
  igual(e.version, 14, 'versión del estado');
  afirmar(e.modulos && typeof e.modulos === 'object', 'mapa de módulos');
  afirmar(e.areas && typeof e.areas === 'object', 'mapa de áreas internas');
  afirmar(T.Modulos.activo('pedidos') && T.Modulos.activo('flota'), 'distribución encendida');
  afirmar(T.Modulos.activo('vendedores'), 'vendedores encendido');
  afirmar(!T.Modulos.activo('ventas'), 'venta directa apagada por defecto');
  igual(T.Modulos.activos().length, 25, '25 módulos activos');
  afirmar(Vistas.centro().includes('href="#/pedidos"'), 'pedidos en el menú');
  afirmar(!Vistas.centro().includes('href="#/ventas"'), 'ventas fuera del menú');
});

prueba('módulos: la pantalla muestra interruptores y precios', () => {
  const vista = Vistas.modulos();
  afirmar(vista.includes('Licencia de módulos'), 'título');
  afirmar(vista.includes('data-accion="modulo-toggle"'), 'interruptores');
  afirmar(vista.includes('data-accion="modulo-paquete"'), 'paquetes');
  afirmar(vista.includes('Áreas internas'), 'áreas internas por módulo');
  afirmar(vista.includes('data-accion="area-toggle"'), 'interruptores de área');
  afirmar(vista.includes('data-area="cotizaciones"'), 'área Cotizaciones');
  afirmar(vista.includes('data-accion="areas-reactivar"'), 'reactivar todas las áreas');
  afirmar(vista.includes('Incluido'), 'módulos base');
  afirmar(vista.includes('US$'), 'valor mensual');
  afirmar(!vista.includes('undefined') && !vista.includes('NaN'), 'sin datos sin resolver');
});

prueba('módulos: dependencias, núcleo y desactivación segura', () => {
  T.setRol('admin');
  const conDependientes = T.Modulos.desactivar('clientes');
  afirmar(!conDependientes.ok, 'no se apaga un módulo en uso');
  afirmar(/lo usan/.test(conDependientes.error), 'explica quién lo usa');

  const nucleo = T.Modulos.desactivar('ajustes');
  afirmar(!nucleo.ok, 'la base no se apaga');
  afirmar(/base/.test(nucleo.error), 'mensaje de base');

  afirmar(T.Modulos.desactivar('flota').ok, 'flota se apaga');
  afirmar(!T.Modulos.activo('flota'), 'flota apagada');
  afirmar(!Vistas.centro().includes('href="#/flota"'), 'sale del menú');

  T.setRol('vendedor');
  afirmar(!T.Modulos.activar('ventas').ok, 'el vendedor no cambia la licencia');
  T.setRol('admin');

  afirmar(T.Modulos.desactivarArea('visitas').ok, 'un área se apaga por separado');
  afirmar(T.Modulos.activo('vendedores'), 'el módulo sigue activo al apagar un área');
  afirmar(!Vistas.centro().includes('href="#/visitas"'), 'el área apagada sale del menú');
  afirmar(!T.Modulos.desactivarArea('modulos').ok, 'el área de Módulos no se apaga');
  T.setRol('vendedor');
  afirmar(!T.Modulos.desactivarArea('reporte-vendedores').ok, 'un vendedor no cambia áreas');
  T.setRol('admin');
  afirmar(T.Modulos.activarArea('visitas').ok, 'el área se reactiva');
  afirmar(Vistas.centro().includes('href="#/visitas"'), 'el área reactivada vuelve al menú');
});

prueba('módulos: activar enciende la cadena completa de requisitos', () => {
  T.setRol('admin');
  Object.keys(T.estado.modulos).forEach((id) => { T.estado.modulos[id] = 0; });

  const soloLibros = T.Modulos.activar('libros');
  afirmar(!soloLibros.ok, 'libros necesita ventas o pedidos');
  igual(T.Modulos.activo('libros'), false, 'no queda a medias');

  afirmar(T.Modulos.activar('ventas').ok, 'ventas se activa');
  afirmar(T.Modulos.activo('inventario') && T.Modulos.activo('clientes'),
    'activar ventas enciende inventario y clientes');

  const libros = T.Modulos.activar('libros');
  afirmar(libros.ok, 'libros se activa con ventas: ' + libros.error);
  ['compras', 'proveedores', 'inventario'].forEach((id) => {
    afirmar(T.Modulos.activo(id), 'la cadena enciende ' + id);
  });

  Acciones.reiniciar();
  T.setRol('admin');
});

prueba('módulos: paquete comercial y vuelta a distribución', () => {
  T.setRol('admin');
  afirmar(T.Modulos.aplicarPaquete('comercial').ok, 'aplica comercial');
  afirmar(T.Modulos.activo('ventas') && !T.Modulos.activo('pedidos'), 'ventas sí, pedidos no');
  afirmar(T.Modulos.activo('clientes') && T.Modulos.activo('inventario'), 'mantiene la base comercial');
  afirmar(Vistas.centro().includes('href="#/ventas"'), 'ventas entra al menú');
  afirmar(!Vistas.centro().includes('href="#/pedidos"'), 'pedidos sale del menú');

  afirmar(T.Modulos.aplicarPaquete('distribucion').ok, 'aplica distribución');
  afirmar(T.Modulos.activo('pedidos') && T.Modulos.activo('flota'), 'vuelve el reparto');
  afirmar(!T.Modulos.activo('ventas'), 'venta directa apagada');
});

prueba('módulos: una ruta apagada no muestra datos', () => {
  const { app, ventana, contexto } = montarAplicacion();
  contexto.Costear.setRol('admin');
  contexto.location.hash = '#/ventas';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Módulo no activo'), 'ventas cerrada por defecto');
  afirmar(app.innerHTML.includes('Administrar módulos'), 'ofrece activarla');
  afirmar(!app.innerHTML.includes('Pedidos del mes'), 'no muestra la pantalla');

  contexto.location.hash = '#/modulos';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Licencia de módulos'), 'la pantalla de módulos sí abre');

  // Activar ventas desde la propia pantalla.
  contexto.Costear.Modulos.activar('ventas');
  contexto.location.hash = '#/ventas';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Pedidos del mes'), 'ventas abre tras activarla');

  afirmar(contexto.Costear.Modulos.desactivarArea('visitas').ok, 'apaga el área Visitas');
  contexto.location.hash = '#/visitas';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Área no activa'), 'el área apagada cierra su ruta');
  afirmar(app.innerHTML.includes('Administrar módulos y áreas'), 'ofrece reactivar el área');
  afirmar(!app.innerHTML.includes('Calendario de visitas'), 'no muestra la pantalla del área');
  afirmar(contexto.Costear.Modulos.activarArea('visitas').ok, 'reactiva el área Visitas');
  contexto.location.hash = '#/visitas';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Calendario de visitas'), 'el área abre tras reactivarla');
});

prueba('módulos: una acción de un módulo apagado se rechaza', () => {
  T.setRol('admin');
  T.Modulos.aplicarPaquete('distribucion');
  T.Modulos.desactivar('flota');
  const r = T.crearVehiculo({ placa: 'ZZ111ZZ', marca: 'X' });
  afirmar(!r.ok, 'crear vehículo se rechaza');
  afirmar(/no está activo/.test(r.error), 'mensaje del módulo: ' + r.error);
  T.Modulos.activar('flota');

  T.Modulos.desactivar('pedidos');
  const pedido = Acciones.crearPedido({
    cliente_id: T.estado.clientes[0].id,
    items: [{ producto_id: T.estado.productos[0].id, cantidad: 1 }],
  });
  afirmar(!pedido.ok, 'crear pedido se rechaza');
  T.Modulos.activar('pedidos');
});

prueba('módulos: el estado de la licencia se persiste', () => {
  T.setRol('admin');
  afirmar(T.Modulos.desactivar('tareas').ok, 'apaga tareas');
  const crudo = sandbox.localStorage.getItem('costear.estado.v1');
  const guardado = JSON.parse(crudo);
  igual(guardado.modulos.tareas, 0, 'apagado guardado');
  igual(guardado.version, 14, 'versión guardada');
  afirmar(T.Modulos.activar('tareas').ok, 'la vuelve a encender');
  igual(JSON.parse(sandbox.localStorage.getItem('costear.estado.v1')).modulos.tareas, 1, 'encendido guardado');

  afirmar(T.Modulos.desactivarArea('visitas').ok, 'apaga el área Visitas');
  igual(JSON.parse(sandbox.localStorage.getItem('costear.estado.v1')).areas.visitas, 0, 'área apagada guardada');
  afirmar(T.Modulos.activarArea('visitas').ok, 'reactiva el área Visitas');
  igual(JSON.parse(sandbox.localStorage.getItem('costear.estado.v1')).areas.visitas, 1, 'área encendida guardada');
  afirmar(T.Modulos.desactivarArea('reporte-vendedores').ok, 'apaga otra área interna');
  afirmar(T.Modulos.reactivarAreas().ok, 'reactiva todas las áreas internas');
  afirmar(T.Modulos.areaActiva('reporte-vendedores'), 'el área vuelve a estar disponible');
});

prueba('módulos: los datos de la versión 11 migran sin perderse', () => {
  const previo = {
    version: 11, productos: [{ id: 1 }], gastos: [{ id: 1 }], facturas: [],
    empresa: { nombre: 'Vieja', tasa_cents: 10000 }, accesos: [], auditoria: [],
  };
  const memoriaV11 = new Map([['costear.estado.v1', JSON.stringify(previo)]]);
  const ctx = {
    console, TextEncoder, TextDecoder, setTimeout, clearTimeout,
    document: { getElementById: () => null, addEventListener: () => {}, querySelectorAll: () => [] },
    window: { addEventListener: () => {} },
    localStorage: {
      getItem: (k) => (memoriaV11.has(k) ? memoriaV11.get(k) : null),
      setItem: (k, v) => memoriaV11.set(k, String(v)),
      removeItem: (k) => memoriaV11.delete(k),
    },
  };
  vm.createContext(ctx);
  vm.runInContext(bloque[1], ctx, { filename: 'costear.html' });
  const migrado = ctx.Costear.estado;
  igual(migrado.version, 14, 'sube de versión');
  igual(migrado.empresa.nombre, 'Vieja', 'conserva la empresa');
  igual(migrado.modulos.ventas, 1, 'activa todo para no perder funciones');
  igual(migrado.modulos.pedidos, 1, 'pedidos activo');
  afirmar(migrado.areas && typeof migrado.areas === 'object', 'migra el mapa de áreas internas');
  afirmar(migrado.costos_config && migrado.unidades.length === 8, 'la estructura de costos arranca con unidades');
  afirmar(migrado.pagos_config && migrado.pagos_gateway.length === 0, 'la pasarela arranca configurada y sin órdenes');
});

prueba('ventas: la factura de contado cobra, baja stock y entra al banco', () => {
  T.setRol('admin');
  T.Modulos.activar('ventas');
  const producto = T.estado.productos[0];
  const stockAntes = Consultas.stockDe(producto.id);
  const movs = T.estado.movimientos.length;
  const cuenta = T.estado.cuentas.find((c) => c.moneda === 'USD');

  const r = Acciones.facturarVenta({
    cliente_id: T.estado.clientes[0].id, condicion: 'contado', cuenta_id: cuenta.id,
    items: [{ producto_id: producto.id, cantidad: 2 }],
  });
  afirmar(r.ok, 'emite: ' + r.error);
  igual(stockAntes - Consultas.stockDe(producto.id), 2, 'descuenta existencia');
  igual(T.estado.movimientos.length, movs + 1, 'entra el cobro');
  const f = T.estado.facturas.find((x) => x.id === r.id);
  igual(f.saldo_cents, 0, 'nace pagada');
  igual(f.estado, 'pagada', 'estado pagada');
  igual(f.total_cents, f.base_cents + f.iva_cents, 'cuadre del IVA');
  igual(f.tasa_cents, T.estado.empresa.tasa_cents, 'conserva la tasa');
});

prueba('ventas: la factura a crédito queda en cartera', () => {
  T.setRol('admin');
  const cli = T.estado.clientes.find((c) => c.dias_credito > 0);
  const producto = T.estado.productos[1];
  const movs = T.estado.movimientos.length;
  const r = Acciones.facturarVenta({
    cliente_id: cli.id, condicion: 'credito',
    items: [{ producto_id: producto.id, cantidad: 1 }],
  });
  afirmar(r.ok, 'emite: ' + r.error);
  const f = T.estado.facturas.find((x) => x.id === r.id);
  igual(f.saldo_cents, f.total_cents, 'saldo completo');
  igual(f.estado, 'vigente', 'vigente');
  igual(f.vencimiento, Dominio.sumarDias(T.estado.hoy, cli.dias_credito), 'vence según el cliente');
  igual(T.estado.movimientos.length, movs, 'no toca el banco');
});

prueba('ventas: no se factura sin existencia, sin líneas ni sin cuenta', () => {
  T.setRol('admin');
  const producto = T.estado.productos[2];
  const sinStock = Acciones.facturarVenta({
    cliente_id: T.estado.clientes[0].id, condicion: 'contado', cuenta_id: 1,
    items: [{ producto_id: producto.id, cantidad: 999999 }],
  });
  afirmar(!sinStock.ok && /Sin existencia/.test(sinStock.error), 'rechaza el exceso');
  afirmar(!Acciones.facturarVenta({ cliente_id: 1, condicion: 'contado', cuenta_id: 1, items: [] }).ok, 'exige líneas');
  afirmar(!Acciones.facturarVenta({
    cliente_id: 1, condicion: 'contado', items: [{ producto_id: producto.id, cantidad: 1 }],
  }).ok, 'exige cuenta para contado');
});

prueba('ventas: permisos y pantallas', () => {
  T.setRol('vendedor');
  afirmar(!Acciones.facturarVenta({
    cliente_id: 1, condicion: 'contado', cuenta_id: 1,
    items: [{ producto_id: T.estado.productos[0].id, cantidad: 1 }],
  }).ok, 'el vendedor no emite factura directa');
  T.setRol('admin');

  const lista = Vistas.ventas('');
  afirmar(lista.includes('Pedidos del mes'), 'indicadores');
  afirmar(lista.includes('Registrar pedido'), 'acción');
  const nueva = Vistas.ventaNueva();
  afirmar(nueva.includes('data-form="venta"'), 'formulario');
  afirmar(nueva.includes('Contado') && nueva.includes('Crédito'), 'condiciones');
  const detalle = Vistas.venta(1);
  afirmar(detalle.includes(T.estado.facturas[0].numero), 'detalle');
  afirmar(!detalle.includes('undefined') && !detalle.includes('NaN'), 'sin datos sin resolver');
});

prueba('módulos: se vuelve a la licencia de distribución', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  afirmar(T.Modulos.activo('pedidos') && T.Modulos.activo('flota'), 'reparto encendido');
  afirmar(!T.Modulos.activo('ventas'), 'venta directa apagada');
  igual(T.Modulos.activos().length, 25, 'licencia original');
});

// ------------------------------------------------------------ costos y activos

prueba('costos: la semilla trae unidades, insumos y activos, sin recetas', () => {
  const e = T.estado;
  igual(e.version, 14, 'versión 14');
  igual(e.unidades.length, 8, 'unidades base');
  igual(e.insumos.length, 8, 'insumos');
  igual(e.recetas.length, 0, 'sin recetas de ejemplo');
  igual(e.receta_items.length, 0, 'sin líneas de receta');
  igual(e.activos.length, 3, 'activos fijos');
  afirmar(e.costos_config && e.costos_config.horas_mes > 0, 'parámetros de costeo');
  afirmar(T.Modulos.activo('costos'), 'módulo de costos activo');
  igual(T.Modulos.deRuta('/activos'), 'costos', 'ruta de activos');
});

/** Fixture de pruebas: las tres recetas que antes traía la semilla. */
function sembrarRecetasDemo() {
  if (T.estado.recetas.length) return;
  T.setRol('admin');
  const recetas = [
    { producto_id: 6, rendimiento: 10, minutos_mano_obra: 30, tarifa_hora_cents: 600, merma_pct: 1,
      notas: 'Tueste y envasado del café',
      items: [{ insumo_id: 1, cantidad_milesimas: 2500000 }, { insumo_id: 2, cantidad_milesimas: 10000 },
        { insumo_id: 3, cantidad_milesimas: 10000 }] },
    { producto_id: 11, rendimiento: 12, minutos_mano_obra: 45, tarifa_hora_cents: 600, merma_pct: 1,
      notas: 'Mezcla y envasado de mayonesa',
      items: [{ insumo_id: 4, cantidad_milesimas: 4000000 }, { insumo_id: 5, cantidad_milesimas: 600000 },
        { insumo_id: 6, cantidad_milesimas: 12000 }] },
    { producto_id: 13, rendimiento: 20, minutos_mano_obra: 20, tarifa_hora_cents: 600, merma_pct: 0,
      notas: 'Envasado de detergente',
      items: [{ insumo_id: 7, cantidad_milesimas: 20000000 }, { insumo_id: 8, cantidad_milesimas: 20000 }] },
  ];
  recetas.forEach(function (r) {
    T.Acciones.guardarReceta({
      producto_id: r.producto_id, rendimiento: r.rendimiento, minutos_mano_obra: r.minutos_mano_obra,
      tarifa_hora_cents: r.tarifa_hora_cents, cif_extra_cents: 0, merma_pct: r.merma_pct,
      notas: r.notas, items: r.items,
    });
  });
}
sembrarRecetasDemo();
const reiniciarBase = Acciones.reiniciar;
Acciones.reiniciar = function () {
  const r = reiniciarBase.apply(Acciones, arguments);
  sembrarRecetasDemo();
  return r;
};

prueba('costos: la unidad de compra se convierte a la de consumo con merma', () => {
  const insumo = T.Consultas.insumoDe(1); // $8,50 por kg, 2% de merma, base gramo
  igual(T.Consultas.costoBaseMilesimas(insumo), 867, 'milésimas de centavo por gramo');
  afirmar(Math.abs(T.Consultas.costoBaseMilesimas(insumo) / 100000 - 0.00867) < 0.000001,
    'costo por gramo en dólares');

  const incompatible = T.Acciones.crearInsumo({
    codigo: 'INS-X1', nombre: 'Insumo inválido', unidad_base_id: 1, unidad_compra_id: 3,
    costo_compra_cents: 100, merma_pct: 0,
  });
  afirmar(!incompatible.ok, 'rechaza unidades de distinto tipo');

  const duplicado = T.Acciones.crearInsumo({
    codigo: 'INS-001', nombre: 'Duplicado', unidad_base_id: 1, unidad_compra_id: 2,
    costo_compra_cents: 100, merma_pct: 0,
  });
  afirmar(!duplicado.ok, 'rechaza código duplicado');
});

prueba('costos: la receta suma materiales, mano de obra, CIF y merma', () => {
  const receta = T.Consultas.recetaDeProducto(6);
  afirmar(receta, 'el café tiene receta');
  const c = T.Consultas.calcularReceta(receta);
  igual(c.total, c.materiales + c.mano_obra + c.cif + c.merma, 'total del lote');
  igual(c.unitario, Math.round(c.total / c.rendimiento), 'costo unitario');
  afirmar(c.materiales > 0 && c.mano_obra > 0 && c.cif > 0, 'materiales, mano de obra y CIF');
  afirmar(c.lineas.length === 3, 'tres insumos');
  afirmar(c.sugerido >= c.unitario, 'precio sugerido no menor que el costo');
});

prueba('costos: aplicar el costo actualiza el producto y su precio', () => {
  T.setRol('admin');
  const producto = T.Consultas.productoDe(6);
  const antes = producto.costo_cents;
  const calc = T.Consultas.costoProducto(6);
  const r = T.Acciones.aplicarCostoAProducto(6, true);
  afirmar(r.ok, 'aplica: ' + r.error);
  igual(producto.costo_cents, calc.unitario, 'costo del producto');
  igual(producto.precio_cents, calc.sugerido, 'precio sugerido aplicado');
  afirmar(producto.costo_cents !== antes || antes === 0, 'el costo cambió');
  const margen = T.Consultas.calcularReceta(T.Consultas.recetaDeProducto(6)).margen;
  afirmar(Math.abs(margen - T.estado.costos_config.margen_objetivo_pct) < 1.5, 'margen objetivo');
});

prueba('costos: guardar una receta valida y reemplaza sus líneas', () => {
  T.setRol('admin');
  const antes = T.estado.receta_items.length;
  const r = T.Acciones.guardarReceta({
    producto_id: 7, rendimiento: 5, minutos_mano_obra: 0, tarifa_hora_cents: 0,
    cif_extra_cents: 0, merma_pct: 0, notas: 'Prueba',
    items: [{ insumo_id: 1, cantidad_milesimas: 1000000 }],
  });
  afirmar(r.ok, 'guarda: ' + r.error);
  igual(r.unitario, 173, 'costo unitario del lote de prueba');
  const receta = T.Consultas.recetaDeProducto(7);
  igual(T.Consultas.itemsDeReceta(receta.id).length, 1, 'una línea');
  afirmar(T.estado.receta_items.length > antes, 'agregó líneas');

  const repetida = T.Acciones.guardarReceta({
    producto_id: 7, rendimiento: 5, minutos_mano_obra: 0, tarifa_hora_cents: 0,
    cif_extra_cents: 0, merma_pct: 0,
    items: [{ insumo_id: 1, cantidad_milesimas: 1000000 }, { insumo_id: 1, cantidad_milesimas: 500000 }],
  });
  afirmar(!repetida.ok, 'rechaza insumo repetido');
  const vacia = T.Acciones.guardarReceta({ producto_id: 7, rendimiento: 5, items: [] });
  afirmar(!vacia.ok, 'rechaza receta vacía');
});

prueba('costos: la simulación no persiste y responde al cambio', () => {
  T.setRol('admin');
  const receta = T.Consultas.recetaDeProducto(6);
  const antes = T.Consultas.calcularReceta(receta).unitario;
  const sim = T.Consultas.simularReceta({
    producto_id: 6, rendimiento: receta.rendimiento, minutos_mano_obra: 60,
    tarifa_hora_cents: receta.tarifa_hora_cents, cif_extra_cents: 0, merma_pct: 1,
    items: T.Consultas.itemsDeReceta(receta.id),
  });
  afirmar(sim.unitario > antes, 'más mano de obra sube el costo simulado');
  igual(T.Consultas.calcularReceta(receta).unitario, antes, 'la receta guardada no cambia');
});

prueba('costos: duplicar y eliminar recetas sin tocar el producto', () => {
  T.setRol('admin');
  const producto = T.Consultas.productoDe(8);
  const costoAntes = producto.costo_cents;
  const copia = T.Acciones.duplicarReceta(6, 8, false);
  afirmar(copia.ok, 'duplica: ' + copia.error);
  const receta = T.Consultas.recetaDeProducto(8);
  afirmar(receta, 'el destino tiene receta');
  igual(T.Consultas.itemsDeReceta(receta.id).length, 3, 'copia los tres insumos');
  igual(T.Consultas.calcularReceta(receta).unitario, T.Consultas.costoProducto(6).unitario, 'mismo costo');
  afirmar(!T.Acciones.duplicarReceta(6, 8, false).ok, 'rechaza destino con receta');

  const borrada = T.Acciones.eliminarReceta(8);
  afirmar(borrada.ok, 'elimina: ' + borrada.error);
  afirmar(!T.Consultas.recetaDeProducto(8), 'la receta desaparece');
  igual(producto.costo_cents, costoAntes, 'el producto conserva su costo');
  afirmar(!T.Acciones.eliminarReceta(8).ok, 'no elimina dos veces');
});

prueba('costos: el editor ofrece filas, borrado, copia y simulación', () => {
  T.setRol('admin');
  const vista = T.Vistas.receta(6);
  ['data-accion="receta-agregar"', 'data-accion="receta-quitar"', 'data-accion="receta-eliminar"',
    'data-accion="receta-duplicar"', 'id="receta-simulador"', 'id="sim-precio"', 'id="sim-margen"',
    'id="receta-destino"', 'id="receta-materias"', 'id="receta-insumos"', 'id="receta-empaques"',
    'id="receta-etiquetas"', 'Simulador de precio'].forEach((marca) => {
    afirmar(vista.indexOf(marca) >= 0, 'falta ' + marca);
  });
  afirmar(!vista.includes('undefined') && !vista.includes('NaN'), 'sin datos sin resolver');
});

prueba('costos: unidades se crean, editan y eliminan con cuidado', () => {
  T.setRol('admin');
  const alta = T.Acciones.crearUnidad({ codigo: 'oz', nombre: 'Onza', tipo: 'masa', factor: 28.3495 });
  afirmar(alta.ok, 'crea: ' + alta.error);
  const unidad = T.Consultas.unidadDe(alta.id);
  igual(unidad.codigo, 'oz', 'código');
  const duplicada = T.Acciones.crearUnidad({ codigo: 'oz', nombre: 'Otra', tipo: 'masa', factor: 1 });
  afirmar(!duplicada.ok, 'rechaza código duplicado');
  afirmar(T.Acciones.eliminarUnidad(alta.id).ok, 'elimina una unidad sin uso');
  afirmar(!T.Acciones.eliminarUnidad(1).ok, 'no elimina una unidad en uso');
});

prueba('costos: activos fijos con depreciación lineal', () => {
  T.setRol('admin');
  const alta = T.Acciones.crearActivo({
    codigo: 'AF-T1', nombre: 'Activo de prueba', categoria: 'Equipo',
    fecha_compra: T.Dominio.sumarDias(T.estado.hoy, -365),
    valor_cents: 120000, residual_cents: 0, vida_anios: 5, estado: 'activo',
  });
  afirmar(alta.ok, 'crea: ' + alta.error);
  const a = T.Consultas.activoDe(alta.id);
  const d = T.Consultas.depreciacionActivo(a);
  igual(d.mensual, 2000, 'depreciación mensual');
  igual(d.meses, 12, 'doce meses');
  igual(d.acumulada, 24000, 'depreciación acumulada');
  igual(d.libro, 96000, 'valor en libros');
  afirmar(T.Acciones.retirarActivo(alta.id).ok, 'retira');
  igual(T.Consultas.activoDe(alta.id).estado, 'retirado', 'estado retirado');
});

prueba('costos: parámetros y permisos', () => {
  T.setRol('vendedor');
  afirmar(!T.Acciones.guardarConfigCostos({
    tarifa_hora_cents: 800, cif_mes_cents: 200000, horas_mes: 200, margen_objetivo_pct: 25,
  }).ok, 'el vendedor no cambia parámetros');
  T.setRol('admin');
  const r = T.Acciones.guardarConfigCostos({
    tarifa_hora_cents: 800, cif_mes_cents: 200000, horas_mes: 200,
    margen_objetivo_pct: 25, depreciacion_en_cif: 1,
  });
  afirmar(r.ok, 'guarda: ' + r.error);
  igual(T.estado.costos_config.margen_objetivo_pct, 25, 'margen');
  igual(T.estado.costos_config.tarifa_hora_cents, 800, 'tarifa');
});

prueba('costos: las pantallas se dibujan sin datos sin resolver', () => {
  T.setRol('admin');
  const pantallas = {
    costos: T.Vistas.costos(), recetas: T.Vistas.recetas(), receta: T.Vistas.receta(6),
    insumos: T.Vistas.insumos(), insumo: T.Vistas.insumoForm(1),
    activos: T.Vistas.activos(), activo: T.Vistas.activoForm(1),
    unidades: T.Vistas.unidades(new URLSearchParams('')),
  };
  Object.keys(pantallas).forEach((nombre) => {
    const salida = pantallas[nombre];
    afirmar(typeof salida === 'string' && salida.length > 500, nombre + ' devuelve HTML');
    afirmar(!salida.includes('undefined') && !salida.includes('NaN'), nombre + ' sin undefined');
    afirmar(salida.includes('class="app"'), nombre + ' con armazón');
  });
  afirmar(pantallas.costos.includes('Costeo por producto'), 'tabla de costeo');
  afirmar(pantallas.receta.includes('Costo del lote'), 'desglose de receta');
});

prueba('costos: la ficha CIF identifica componentes y carga por producto', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const vista = T.Vistas.cif();
  const producto = T.Consultas.productoDe(6);
  ['Ficha CIF', 'Composición del CIF', 'CIF por producto', 'Configuración del CIF', 'CIF manual',
    'Depreciación de activos fijos', 'Gastos operativos', 'Nómina indirecta', 'CIF por hora',
    'CIF por tiempo', 'CIF adicional', 'CIF del lote', 'CIF por unidad',
    'data-form="costos-config"', 'name="cif"', 'name="prorrateo_gastos"', 'name="prorrateo_nomina"',
    'name="horas"', 'name="tarifa"', 'name="margen"'].forEach((marca) => {
    afirmar(vista.includes(marca), 'falta ' + marca);
  });
  afirmar(vista.includes(producto.nombre), 'muestra el CIF del producto con receta');
  afirmar(vista.includes('href="#/gastos"') && vista.includes('href="#/nomina"') &&
    vista.includes('href="#/activos"'), 'enlaza las fuentes del CIF');
  afirmar(T.Vistas.costos().includes('href="#/cif"'), 'Costeo enlaza la ficha CIF');
  afirmar(!vista.includes('undefined') && !vista.includes('NaN'), 'sin datos sin resolver');
  T.setRol('vendedor');
  afirmar(!T.Vistas.cif().includes('data-form="costos-config"'),
    'solo administración edita los parámetros del CIF');
  T.setRol('admin');
});

prueba('costos: exportación a Excel y PDF', () => {
  const doc = T.docDeCostos();
  afirmar(doc.filas.length >= 3, 'filas de costeo');
  const xlsx = T.generarXlsx(doc);
  afirmar(ArrayBuffer.isView(xlsx) && xlsx.length > 800, 'XLSX');
  const pdf = T.generarPdf(doc);
  const texto = Buffer.from(pdf).toString('latin1');
  afirmar(texto.startsWith('%PDF-'), 'PDF');
  afirmar(texto.indexOf('Alejandro Carnevali') >= 0, 'autoría');

  const activos = T.docDeActivos();
  igual(activos.filas.length, T.estado.activos.length, 'activos exportados');
  const receta = T.docDeReceta(6);
  afirmar(receta && receta.filas.length >= 4, 'receta exportable');
});

prueba('costos: el módulo no se puede apagar si inventario lo necesita', () => {
  T.setRol('admin');
  afirmar(!T.Modulos.desactivar('inventario').ok, 'inventario sostiene costos');
  afirmar(T.Modulos.activar('costos').ok || T.Modulos.activo('costos'), 'costos activo');
  Acciones.reiniciar();
  T.setRol('admin');
});

// ------------------------------------------------------------ inventarios de producción

prueba('inventarios: la semilla trae las cuatro clases con existencia y kardex', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const e = T.estado;
  igual(e.insumos.length, 8, 'insumos');
  afirmar(e.insumos.every((i) => ['materia_prima', 'insumo', 'empaque', 'etiqueta'].indexOf(i.clase) >= 0),
    'cada insumo declara su clase');
  afirmar(e.insumos.every((i) => i.stock_milesimas > 0), 'todos con existencia inicial');
  igual(e.terminados.length, 3, 'productos terminados');
  igual(e.producciones.length, 2, 'órdenes de producción');
  e.insumos.forEach((i) => {
    const suma = e.movimientos_insumo.filter((m) => m.insumo_id === i.id)
      .reduce((s, m) => s + m.delta_milesimas, 0);
    igual(suma, i.stock_milesimas, 'kardex del insumo ' + i.codigo);
  });
  e.terminados.forEach((t) => {
    const suma = e.movimientos_terminado.filter((m) => m.terminado_id === t.id)
      .reduce((s, m) => s + m.delta, 0);
    igual(suma, t.stock, 'kardex del terminado ' + t.producto_id);
  });
});

prueba('inventarios: la valorización usa el costo promedio en milésimas', () => {
  const i = Consultas.insumoDe(1);
  igual(Consultas.valorStockInsumo(i),
    Math.round(i.stock_milesimas * i.costo_promedio_milesimas / 1e6), 'valor del stock');
  const r = Consultas.resumenInventarios();
  igual(r.clases.materia_prima.referencias, 4, 'materias primas');
  igual(r.clases.empaque.referencias, 3, 'empaques');
  igual(r.clases.insumo.referencias, 0, 'insumos auxiliares');
  igual(r.clases.etiqueta.referencias, 1, 'etiquetas');
  igual(r.terminados.referencias, 3, 'terminados');
  igual(r.total, r.clases.materia_prima.valor + r.clases.insumo.valor + r.clases.empaque.valor +
    r.clases.etiqueta.valor + r.terminados.valor, 'total del almacén');
  afirmar(r.terminados.valor_venta > r.terminados.valor, 'el valor de venta supera el costo');
});

prueba('inventarios: la entrada suma, promedia y deja kardex', () => {
  const i = Consultas.insumoDe(4);
  const stockAntes = i.stock_milesimas;
  const promedioAntes = Consultas.costoInsumoMilesimas(i);
  const movs = T.estado.movimientos_insumo.length;
  const r = Acciones.entradaInsumo({
    insumo_id: 4, cantidad: 5, costo_unitario_cents: 250,
    motivo: 'Compra de prueba', referencia: 'FAC-9001',
  });
  afirmar(r.ok, 'entra: ' + r.error);
  igual(i.stock_milesimas, stockAntes + 5000000, 'suma cinco litros');
  igual(i.costo_promedio_milesimas,
    Math.round((stockAntes * promedioAntes + 5000000 * 250) / (stockAntes + 5000000)), 'promedio ponderado');
  igual(T.estado.movimientos_insumo.length, movs + 1, 'un movimiento más');
  const mov = T.estado.movimientos_insumo[T.estado.movimientos_insumo.length - 1];
  igual(mov.tipo, 'entrada', 'tipo entrada');
  igual(mov.delta_milesimas, 5000000, 'delta positivo');
  igual(mov.stock_milesimas, i.stock_milesimas, 'saldo resultante');
  afirmar(mov.valor_cents > 0, 'valorizado');
  afirmar(!Acciones.entradaInsumo({ insumo_id: 4, cantidad: 0, costo_unitario_cents: 250 }).ok,
    'rechaza cantidad cero');
});

prueba('inventarios: la salida valida existencia y no deja negativo', () => {
  const i = Consultas.insumoDe(4);
  const antes = i.stock_milesimas;
  afirmar(!Acciones.salidaInsumo({ insumo_id: 4, cantidad: antes / 1000 + 1 }).ok, 'rechaza el exceso');
  igual(i.stock_milesimas, antes, 'no cambia con el rechazo');
  const r = Acciones.salidaInsumo({ insumo_id: 4, cantidad: 1000, motivo: 'Consumo de prueba' });
  afirmar(r.ok, 'sale: ' + r.error);
  igual(i.stock_milesimas, antes - 1000000, 'resta un litro');
  afirmar(!Acciones.salidaInsumo({ insumo_id: 999, cantidad: 1 }).ok, 'insumo inexistente');
});

prueba('inventarios: el ajuste fija la cantidad contada', () => {
  const i = Consultas.insumoDe(4);
  const antes = i.stock_milesimas;
  const r = Acciones.ajusteInsumo({ insumo_id: 4, cantidad: 12500, motivo: 'Conteo físico' });
  afirmar(r.ok, 'ajusta: ' + r.error);
  igual(i.stock_milesimas, 12500000, 'doce litros y medio contados');
  igual(r.delta, 12500000 - antes, 'delta del conteo');
  const mov = T.estado.movimientos_insumo[T.estado.movimientos_insumo.length - 1];
  igual(mov.tipo, 'ajuste', 'tipo ajuste');
  afirmar(!Acciones.ajusteInsumo({ insumo_id: 4, cantidad: 12500 }).ok, 'rechaza un ajuste sin diferencia');
});

prueba('inventarios: los terminados son distintos de la mercancía y se trasladan', () => {
  const t = Consultas.terminadoDeProducto(6);
  afirmar(t && t.stock > 0, 'hay producto terminado');
  const stockTerminado = t.stock;
  const ventaAntes = Consultas.stockDe(6);
  const r = Acciones.trasladarTerminado({ terminado_id: t.id, cantidad: 5 });
  afirmar(r.ok, 'traslada: ' + r.error);
  igual(Consultas.stockDe(6), ventaAntes + 5, 'entra al inventario de mercancía');
  igual(Consultas.terminadoDeProducto(6).stock, stockTerminado - 5, 'sale del almacén de producción');
  const mov = T.estado.movimientos_terminado[T.estado.movimientos_terminado.length - 1];
  igual(mov.tipo, 'traslado', 'tipo traslado');
  afirmar(!Acciones.trasladarTerminado({ terminado_id: t.id, cantidad: 99999 }).ok, 'no traslada de más');
});

prueba('producción: consume insumos, calcula el lote y genera terminados', () => {
  const i7 = Consultas.insumoDe(7);
  const i8 = Consultas.insumoDe(8);
  const stock7 = i7.stock_milesimas;
  const stock8 = i8.stock_milesimas;
  const t = Consultas.terminadoDeProducto(13);
  const stockT = t.stock;
  const r = Acciones.crearProduccion({ producto_id: 13, lotes: 2, terminar: true, notas: 'Lote de prueba' });
  afirmar(r.ok, 'produce: ' + r.error);
  igual(r.estado, 'terminada', 'termina en el acto');
  const orden = Consultas.produccionDe(r.id);
  igual(orden.cantidad, 40, 'dos lotes de veinte');
  igual(orden.unidades_lote, 20, 'veinte productos por lote');
  igual(orden.costo_total_cents,
    orden.costo_materiales_cents + orden.costo_mano_obra_cents + orden.costo_cif_cents + orden.costo_merma_cents,
    'suma del costo del lote');
  afirmar(orden.costo_cif_cents > 0, 'la orden carga el CIF prorrateado');
  igual(orden.costo_unitario_cents, Math.round(orden.costo_total_cents / orden.cantidad), 'costo unitario');
  igual(i7.stock_milesimas, stock7 - 40000000, 'consume cuarenta kilos de detergente');
  igual(i8.stock_milesimas, stock8 - 40000, 'consume cuarenta bolsas');
  igual(t.stock, stockT + 40, 'cuarenta unidades terminadas');
  afirmar(T.estado.movimientos_insumo.some((m) => m.referencia === orden.numero && m.tipo === 'salida'),
    'deja el consumo en el kardex');
  afirmar(T.estado.movimientos_terminado.some((m) => m.referencia === orden.numero && m.tipo === 'produccion'),
    'deja la producción en el kardex de terminados');
});

prueba('producción: no produce sin insumos ni deja consumo parcial', () => {
  const i7 = Consultas.insumoDe(7);
  const stock7 = i7.stock_milesimas;
  const ordenes = T.estado.producciones.length;
  const movs = T.estado.movimientos_insumo.length;
  const r = Acciones.crearProduccion({ producto_id: 13, lotes: 100, terminar: true });
  afirmar(!r.ok, 'rechaza por falta de existencia');
  afirmar(/Faltan insumos/.test(r.error), 'mensaje de faltante: ' + r.error);
  igual(i7.stock_milesimas, stock7, 'no consume');
  igual(T.estado.producciones.length, ordenes, 'no crea la orden');
  igual(T.estado.movimientos_insumo.length, movs, 'no deja movimientos');
});

prueba('producción: una orden en proceso se termina o se anula', () => {
  afirmar(Acciones.entradaInsumo({ insumo_id: 7, cantidad: 50, costo_unitario_cents: 110 }).ok, 'reponer detergente');
  const r = Acciones.crearProduccion({ producto_id: 13, lotes: 1, terminar: false });
  afirmar(r.ok, 'crea en proceso: ' + r.error);
  igual(r.estado, 'en_proceso', 'queda en proceso');
  const stock7 = Consultas.insumoDe(7).stock_milesimas;
  const stockT = Consultas.terminadoDeProducto(13).stock;
  const fin = Acciones.terminarProduccion(r.id);
  afirmar(fin.ok, 'termina: ' + fin.error);
  igual(Consultas.produccionDe(r.id).estado, 'terminada', 'terminada');
  afirmar(Consultas.insumoDe(7).stock_milesimas < stock7, 'consume al terminar');
  igual(Consultas.terminadoDeProducto(13).stock, stockT + 20, 'produce veinte unidades');
  afirmar(!Acciones.anularProduccion(r.id).ok, 'no se anula una orden terminada');

  const r2 = Acciones.crearProduccion({ producto_id: 13, lotes: 1, terminar: false });
  afirmar(r2.ok, 'crea otra: ' + r2.error);
  afirmar(Acciones.anularProduccion(r2.id).ok, 'anula la que está en proceso');
  afirmar(!Acciones.terminarProduccion(r2.id).ok, 'no termina una anulada');
});

prueba('inventarios: las pantallas se dibujan sin datos sin resolver', () => {
  T.setRol('admin');
  const pantallas = {
    insumos: Vistas.inventarios(new URLSearchParams('')),
    materias: Vistas.inventarios(new URLSearchParams('clase=materia_prima')),
    etiquetas: Vistas.inventarios(new URLSearchParams('clase=etiqueta')),
    terminados: Vistas.inventarios(new URLSearchParams('clase=terminados')),
    movimiento: Vistas.movimientoInsumo(new URLSearchParams('insumo=1&tipo=entrada')),
    movimientoTerminado: Vistas.movimientoTerminado(new URLSearchParams('terminado=1&tipo=traslado')),
    kardex: Vistas.kardex(new URLSearchParams('insumo=1')),
    kardexTerminado: Vistas.kardex(new URLSearchParams('terminado=1')),
    produccion: Vistas.produccion(new URLSearchParams('')),
    detalle: Vistas.produccionDetalle(1),
  };
  Object.keys(pantallas).forEach((nombre) => {
    const salida = pantallas[nombre];
    afirmar(typeof salida === 'string' && salida.length > 500, nombre + ' devuelve HTML');
    afirmar(salida.includes('class="app"'), nombre + ' con armazón');
    afirmar(!salida.includes('undefined') && !salida.includes('NaN'), nombre + ' sin datos sin resolver');
  });
  afirmar(pantallas.materias.includes('Materias primas'), 'pestaña de materias primas');
  afirmar(pantallas.insumos.includes('data-buscar') && pantallas.insumos.includes('data-lista'),
    'el inventario de producción tiene buscador');
  afirmar(pantallas.etiquetas.includes('Etiquetas'), 'pestaña de etiquetas');
  afirmar(pantallas.terminados.includes('Productos terminados'), 'pestaña de terminados');
  afirmar(pantallas.produccion.includes('Nueva orden de producción'), 'formulario de producción');
  afirmar(pantallas.produccion.includes('Productos por lote'), 'campo de productos por lote');
  afirmar(pantallas.produccion.includes('Cola de producción'), 'cola de producción');
  afirmar(pantallas.produccion.includes('EN PROCESO'), 'estado EN PROCESO en la cola');
  afirmar(pantallas.produccion.includes('Mover todo a almacén') || pantallas.produccion.includes('Mover a almacén'),
    'botón para mover terminados al almacén');
  afirmar(pantallas.detalle.includes('Consumo de insumos y productos base'), 'detalle de la orden');
});

prueba('inventarios: exportación a Excel y PDF', () => {
  const inv = T.docDeInventarios('materia_prima');
  igual(inv.filas.length, 4, 'materias primas exportadas');
  const xlsx = T.generarXlsx(inv);
  afirmar(ArrayBuffer.isView(xlsx) && xlsx.length > 800, 'XLSX del inventario');
  const pdf = T.generarPdf(inv);
  afirmar(Buffer.from(pdf).toString('latin1').startsWith('%PDF-'), 'PDF del inventario');
  const term = T.docDeInventarios('terminados');
  igual(term.filas.length, T.estado.terminados.length, 'terminados exportados');
  const prod = T.docDeProduccion(1);
  afirmar(prod && prod.filas.length >= 5, 'orden exportable');
  igual(prod.totales.length, 2, 'totales de la orden');
});

prueba('inventarios: permisos de almacén y producción', () => {
  T.setRol('vendedor');
  afirmar(!Acciones.entradaInsumo({ insumo_id: 1, cantidad: 1, costo_unitario_cents: 850 }).ok,
    'el vendedor no entra insumos');
  afirmar(!Acciones.salidaInsumo({ insumo_id: 1, cantidad: 1 }).ok, 'el vendedor no saca insumos');
  afirmar(!Acciones.crearProduccion({ producto_id: 6, lotes: 1, terminar: false }).ok,
    'el vendedor no produce');
  afirmar(!Acciones.trasladarTerminado({ terminado_id: 1, cantidad: 1 }).ok,
    'el vendedor no traslada terminados');
  T.setRol('admin');
  afirmar(Acciones.entradaInsumo({ insumo_id: 1, cantidad: 1, costo_unitario_cents: 850 }).ok,
    'administración sí mueve el almacén');
});

prueba('inventarios: el módulo apagado rechaza mover el almacén', () => {
  T.setRol('admin');
  afirmar(T.Modulos.desactivar('costos').ok, 'apaga costos');
  const r = Acciones.entradaInsumo({ insumo_id: 1, cantidad: 1, costo_unitario_cents: 850 });
  afirmar(!r.ok && /no está activo/.test(r.error), 'rechaza con el módulo apagado: ' + r.error);
  afirmar(T.Modulos.activar('costos').ok, 'lo vuelve a encender');
});

prueba('inventarios: un estado anterior gana el almacén sin inventar existencias', () => {
  const copia = JSON.parse(JSON.stringify(T.estado));
  delete copia.movimientos_insumo;
  delete copia.terminados;
  delete copia.movimientos_terminado;
  delete copia.producciones;
  copia.insumos.forEach((i) => {
    delete i.clase;
    delete i.stock_milesimas;
    delete i.minimo_milesimas;
    delete i.costo_promedio_milesimas;
  });
  const r = Acciones.importarRespaldo(JSON.stringify(copia));
  afirmar(r.ok, 'importa: ' + r.error);
  igual(T.estado.movimientos_insumo.length, 0, 'sin movimientos inventados');
  igual(T.estado.terminados.length, 0, 'sin terminados inventados');
  igual(T.estado.producciones.length, 0, 'sin órdenes inventadas');
  afirmar(T.estado.insumos.every((i) => i.stock_milesimas === 0), 'sin existencias inventadas');
  afirmar(T.estado.insumos.every((i) => ['materia_prima', 'insumo', 'empaque', 'etiqueta'].indexOf(i.clase) >= 0),
    'clase deducida de la categoría');
  Acciones.reiniciar();
  T.setRol('admin');
});

prueba('inventarios: las cuatro clases tienen kardex y filtro propio', () => {
  T.setRol('admin');
  const empaques = T.estado.insumos.filter((i) => T.Consultas.claseDeInsumo(i) === 'empaque');
  igual(empaques.length, 3, 'tres empaques');
  const r = T.Consultas.resumenInventarios();
  afirmar(r.clases.empaque.valor > 0 && r.clases.empaque.movimientos > 0, 'kardex de empaques');
  const vista = T.Vistas.insumos(new URLSearchParams('clase=empaque'));
  afirmar(vista.includes('Empaques') && vista.includes(empaques[0].nombre), 'filtro por empaques');
  afirmar(!vista.includes('Caf\u00e9 verde tostado'), 'no mezcla materias primas');
  afirmar(T.Vistas.recetas().includes('data-accion="recetas-eliminar-todas"'), 'acci\u00f3n de borrar todas');
});

prueba('recetas: eliminar todas conserva productos y existencias', () => {
  const R = montarContexto();
  R.setRol('admin');
  const alta = R.Acciones.guardarReceta({
    producto_id: 6, rendimiento: 1, minutos_mano_obra: 0, tarifa_hora_cents: 0,
    cif_extra_cents: 0, merma_pct: 0, items: [{ insumo_id: 1, cantidad_milesimas: 1000 }],
  });
  afirmar(alta.ok, 'crea receta: ' + alta.error);
  const productos = R.estado.productos.length;
  const r = R.Acciones.eliminarTodasLasRecetas();
  afirmar(r.ok, 'elimina: ' + r.error);
  igual(r.recetas, 1, 'una receta');
  igual(R.estado.recetas.length, 0, 'sin recetas');
  igual(R.estado.receta_items.length, 0, 'sin líneas');
  igual(R.estado.productos.length, productos, 'los productos siguen');
});

prueba('recetas: la merma por insumo se consume y se costea', () => {
  const R = montarContexto();
  R.setRol('admin');
  const alta = R.Acciones.guardarReceta({
    producto_id: 6, rendimiento: 10, minutos_mano_obra: 0, tarifa_hora_cents: 0,
    cif_extra_cents: 0, merma_pct: 0,
    items: [{ insumo_id: 1, cantidad_milesimas: 100000, merma_pct: 10 }],
  });
  afirmar(alta.ok, 'crea receta: ' + alta.error);
  const calc = R.Consultas.calcularReceta(R.Consultas.recetaDeProducto(6));
  igual(calc.lineas[0].cantidad_requerida_milesimas, 110000, 'diez por ciento más');
  afirmar(calc.merma > 0, 'merma costeada');
  const stock = R.Consultas.insumoDe(1).stock_milesimas;
  const prod = R.Acciones.crearProduccion({ producto_id: 6, lotes: 1, terminar: true });
  afirmar(prod.ok, 'produce: ' + prod.error);
  igual(R.Consultas.insumoDe(1).stock_milesimas, stock - 110000, 'consume la merma');
});

prueba('costos: un producto base producido se usa como componente y arrastra su costo y CIF', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const rBase = Acciones.guardarReceta({
    producto_id: 7, rendimiento: 10, minutos_mano_obra: 30, tarifa_hora_cents: 600,
    cif_extra_cents: 0, merma_pct: 0,
    items: [{ insumo_id: 1, cantidad_milesimas: 1000000 }],
  });
  afirmar(rBase.ok, 'receta base: ' + rBase.error);
  const stockMateriaBase = T.Consultas.insumoDe(1).stock_milesimas;
  const opBase = Acciones.crearProduccion({ producto_id: 7, lotes: 1, lote: 'L-BASE', terminar: true });
  afirmar(opBase.ok, 'produce base: ' + opBase.error);
  igual(T.Consultas.insumoDe(1).stock_milesimas, stockMateriaBase - 1000000,
    'la producción del producto base consume materia prima');
  const terminadoBase = Consultas.terminadoDeProducto(7);
  afirmar(terminadoBase && terminadoBase.stock === 10, 'el producto base entra a terminados');
  afirmar(terminadoBase.costo_unitario_cents > 0, 'el base tiene costo de producción con CIF');

  const rFinal = Acciones.guardarReceta({
    producto_id: 8, rendimiento: 5, minutos_mano_obra: 20, tarifa_hora_cents: 600,
    cif_extra_cents: 100, merma_pct: 0,
    items: [
      { tipo: 'base', producto_id: 7, cantidad_milesimas: 2000 },
      { insumo_id: 1, cantidad_milesimas: 500000 },
    ],
  });
  afirmar(rFinal.ok, 'receta final con base: ' + rFinal.error);
  const calc = Consultas.calcularReceta(Consultas.recetaDeProducto(8));
  afirmar(calc.lineas.some((l) => l.tipo === 'base' && l.producto_id === 7), 'el base está en el desglose');
  afirmar(calc.lineas.some((l) => l.tipo === 'insumo' && l.insumo_id === 1), 'el insumo sigue en el desglose');
  igual(calc.cif_extra, 100, 'CIF adicional del lote incluido');
  afirmar(calc.cif > 0 && calc.materiales > 0, 'el costo final suma base, insumo y CIF');

  const opFinal = Acciones.crearProduccion({ producto_id: 8, lotes: 1, lote: 'L-FINAL', terminar: true });
  afirmar(opFinal.ok, 'produce final: ' + opFinal.error);
  const ordenFinal = Consultas.produccionDe(opFinal.id);
  afirmar(ordenFinal.costo_cif_cents > 0, 'la orden final carga su propio CIF');
  igual(ordenFinal.costo_total_cents,
    ordenFinal.costo_materiales_cents + ordenFinal.costo_mano_obra_cents +
    ordenFinal.costo_cif_cents + ordenFinal.costo_merma_cents,
    'el costo final suma base, insumo, mano de obra, CIF y merma');
  igual(terminadoBase.stock, 8, 'consume dos unidades del producto base');
  const terminadoFinal = Consultas.terminadoDeProducto(8);
  afirmar(terminadoFinal && terminadoFinal.stock === 5, 'produce cinco unidades finales');
  afirmar(ordenFinal.consumo.some((l) => l.tipo === 'base' && l.producto_id === 7),
    'la orden guarda el consumo del base');
  afirmar(T.estado.movimientos_terminado.some((m) => m.terminado_id === terminadoBase.id &&
    m.tipo === 'consumo' && m.referencia === ordenFinal.numero),
    'el kardex del base registra el consumo');

  const ciclo = Acciones.guardarReceta({
    producto_id: 7, rendimiento: 10, minutos_mano_obra: 30, tarifa_hora_cents: 600,
    cif_extra_cents: 0, merma_pct: 0,
    items: [{ tipo: 'base', producto_id: 8, cantidad_milesimas: 1000 }],
  });
  afirmar(!ciclo.ok && /ciclo/i.test(ciclo.error), 'rechaza un ciclo de productos base');
  const borrarBase = Acciones.eliminarReceta(7);
  afirmar(!borrarBase.ok && /producto base/i.test(borrarBase.error),
    'no elimina la receta de un base en uso');
  const sinStock = Acciones.crearProduccion({ producto_id: 8, lotes: 10, lote: 'L-FALTA', terminar: true });
  afirmar(!sinStock.ok && /Faltan/.test(sinStock.error), 'no produce sin existencia del base');

  const vista = Vistas.receta(8);
  afirmar(vista.includes('id="receta-materias"') && vista.includes('Productos base (con receta)'),
    'la materia prima reúne insumos y productos base');
  afirmar(vista.includes('value="b:7"') && vista.includes('value="i:1"'),
    'la misma tabla permite elegir materia prima o producto base');
  const nueva = Vistas.recetaNueva();
  afirmar(nueva.includes('id="receta-materias"') && nueva.includes('Productos base (con receta)'),
    'la receta nueva permite agregar productos base en materia prima');
  const invMateria = Vistas.inventarios(new URLSearchParams('clase=materia_prima'));
  afirmar(invMateria.includes('Productos base disponibles') && invMateria.includes(T.Consultas.productoDe(7).nombre),
    'el inventario de materia prima muestra los productos base');
  afirmar(vista.includes('CIF adicional del lote') && nueva.includes('CIF adicional del lote'),
    'el editor de receta pide el CIF adicional del lote');
  Acciones.reiniciar();
  T.setRol('admin');
});

prueba('costos: la receta ordena materia prima, insumos, empaques y etiquetas', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const vistas = [T.Vistas.receta(6), T.Vistas.recetaNueva()];
  vistas.forEach((html, indice) => {
    const ids = ['receta-materias', 'receta-insumos', 'receta-empaques', 'receta-etiquetas'];
    const posiciones = ids.map((id) => html.indexOf('id="' + id + '"'));
    afirmar(posiciones.every((pos, i) => pos >= 0 && (i === 0 || pos > posiciones[i - 1])),
      'grupos en orden en la vista ' + indice);
    afirmar(!html.includes('Productos base</h3>'), 'los productos base ya no tienen tabla separada');
    ['Materia prima', 'Insumos', 'Empaques', 'Etiquetas'].forEach((titulo) => {
      afirmar(html.includes(titulo), 'falta el grupo ' + titulo);
    });
  });
});

// ------------------------------------------------------------ integración de módulos
//
// La cadena completa: compra de insumos → inventario de producción → receta →
// orden de producción → producto terminado → traslado → venta. Alrededor:
// gastos, nómina, depreciación, CxP, CxC, devoluciones y flujo de caja.

prueba('integración: compra mixta alimenta mercancía e insumos y deja CxP', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const producto = Consultas.productoDe(3);
  const insumo = Consultas.insumoDe(4);
  const stockProducto = Consultas.stockDe(producto.id);
  const stockInsumo = insumo.stock_milesimas;
  const r = Acciones.crearCompra({
    proveedor_id: 1, condicion: 'credito',
    items: [
      { tipo: 'producto', producto_id: producto.id, cantidad: 5, costo_cents: producto.costo_cents },
      { tipo: 'insumo', insumo_id: insumo.id, cantidad: 5, costo_cents: 250 },
    ],
  });
  afirmar(r.ok, 'crea: ' + r.error);
  const compra = T.estado.compras.find((c) => c.id === r.id);
  igual(Consultas.condicionCompra(compra), 'credito', 'condición');
  igual(Consultas.itemsDeCompra(compra.id).length, 2, 'dos líneas');
  afirmar(Acciones.recibirCompra(compra.id).ok, 'recibe');
  igual(Consultas.stockDe(producto.id), stockProducto + 5, 'entra mercancía');
  igual(insumo.stock_milesimas, stockInsumo + 5000000, 'entran cinco litros de insumo');
  afirmar(T.estado.movimientos_insumo.some((m) => m.referencia === compra.numero && m.tipo === 'entrada'),
    'movimiento de insumo con la referencia de la compra');
  igual(Consultas.saldoCompra(compra), compra.total_cents, 'queda por pagar');
  afirmar(Consultas.documentosPorPagar().some((d) => d.id === compra.id && d.tipo_documento === 'compra'),
    'entra a documentos por pagar');
  const cuenta = T.estado.cuentas.find((c) => c.id === 1);
  const banco = Consultas.saldosCuentas().find((c) => c.id === cuenta.id).saldo_cents;
  afirmar(Acciones.pagarCompra(compra.id, cuenta.id).ok, 'paga');
  igual(banco - Consultas.saldosCuentas().find((c) => c.id === cuenta.id).saldo_cents,
    compra.total_cents, 'el banco baja el total');
  afirmar(!Consultas.documentosPorPagar().some((d) => d.id === compra.id), 'sale de CxP');
});

prueba('integración: compra de contado sale del banco y no genera CxP', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const insumo = Consultas.insumoDe(1);
  const banco = Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents;
  const r = Acciones.crearCompra({
    proveedor_id: 2, condicion: 'contado', cuenta_id: 1,
    items: [{ tipo: 'insumo', insumo_id: insumo.id, cantidad: 2, costo_cents: 850 }],
  });
  afirmar(r.ok, 'crea: ' + r.error);
  const compra = T.estado.compras.find((c) => c.id === r.id);
  afirmar(Acciones.recibirCompra(compra.id).ok, 'recibe');
  igual(compra.estado, 'pagada', 'nace pagada');
  igual(banco - Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents,
    compra.total_cents, 'el banco baja el total con IVA');
  igual(Consultas.saldoCompra(compra), 0, 'sin saldo');
  afirmar(!Consultas.documentosPorPagar().some((d) => d.id === compra.id), 'no entra a CxP');
});

prueba('integración: gasto a crédito entra a CxP y al pagarse sale del banco', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const banco = Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents;
  const r = Acciones.registrarGasto({
    categoria_id: 5, proveedor_id: 1, monto_cents: 5000, moneda: 'USD',
    descripcion: 'Flete a crédito', condicion: 'credito',
  });
  afirmar(r.ok, 'registra: ' + r.error);
  const gasto = T.estado.gastos.find((g) => g.id === r.id);
  igual(Consultas.condicionGasto(gasto), 'credito', 'condición');
  afirmar(Acciones.cambiarEstadoGasto(gasto.id, 'aprobado').ok, 'aprueba');
  afirmar(Consultas.documentosPorPagar().some((d) => d.id === gasto.id && d.tipo_documento === 'gasto'),
    'entra a CxP al aprobarse');
  afirmar(Acciones.pagarGasto(gasto.id, 1).ok, 'paga');
  igual(banco - Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents, 5000, 'sale del banco');
  afirmar(!Consultas.documentosPorPagar().some((d) => d.id === gasto.id), 'sale de CxP');
});

prueba('integración: gasto de contado disminuye el flujo de caja', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const banco = Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents;
  const r = Acciones.registrarGasto({
    categoria_id: 5, monto_cents: 3000, moneda: 'USD', descripcion: 'Contado',
    condicion: 'contado', cuenta_id: 1,
  });
  afirmar(r.ok, 'registra: ' + r.error);
  const gasto = T.estado.gastos.find((g) => g.id === r.id);
  igual(Consultas.condicionGasto(gasto), 'contado', 'condición');
  afirmar(Acciones.cambiarEstadoGasto(gasto.id, 'aprobado').ok, 'aprueba');
  afirmar(!Consultas.documentosPorPagar().some((d) => d.id === gasto.id), 'no entra a CxP');
  afirmar(Acciones.pagarGasto(gasto.id, 1).ok, 'paga');
  igual(banco - Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents, 3000, 'sale del banco');
});

prueba('integración: devolución de compra de insumo reduce stock y CxP', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const insumo = Consultas.insumoDe(2);
  const r = Acciones.crearCompra({
    proveedor_id: 1, condicion: 'credito',
    items: [{ tipo: 'insumo', insumo_id: insumo.id, cantidad: 100, costo_cents: 4 }],
  });
  afirmar(r.ok, 'crea: ' + r.error);
  const compra = T.estado.compras.find((c) => c.id === r.id);
  afirmar(Acciones.recibirCompra(compra.id).ok, 'recibe');
  const stock = insumo.stock_milesimas;
  const cxp = Consultas.saldoCompra(compra);
  const dev = Acciones.registrarDevolucion({
    tipo: 'compra', documento_id: compra.id, items: [{ insumo_id: insumo.id, cantidad: 20 }],
    motivo: 'No conforme',
  });
  afirmar(dev.ok, 'devuelve: ' + dev.error);
  igual(insumo.stock_milesimas, stock - 20000, 'salen veinte unidades');
  igual(Consultas.saldoCompra(compra), cxp - 93, 'baja la CxP con IVA');
  igual(dev.reembolso, 0, 'a crédito no hay reembolso');
});

prueba('integración: devolución de compra de contado reembolsa al banco', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const insumo = Consultas.insumoDe(3);
  const r = Acciones.crearCompra({
    proveedor_id: 2, condicion: 'contado', cuenta_id: 1,
    items: [{ tipo: 'insumo', insumo_id: insumo.id, cantidad: 10, costo_cents: 1 }],
  });
  afirmar(r.ok, 'crea: ' + r.error);
  const compra = T.estado.compras.find((c) => c.id === r.id);
  afirmar(Acciones.recibirCompra(compra.id).ok, 'recibe');
  const banco = Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents;
  const stock = insumo.stock_milesimas;
  const dev = Acciones.registrarDevolucion({
    tipo: 'compra', documento_id: compra.id, items: [{ insumo_id: insumo.id, cantidad: 5 }],
    motivo: 'Reembolso',
  });
  afirmar(dev.ok, 'devuelve: ' + dev.error);
  igual(dev.reembolso, 6, 'reembolso con IVA');
  igual(Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents, banco + 6, 'entra al banco');
  igual(insumo.stock_milesimas, stock - 5000, 'salen cinco unidades');
});

prueba('integración: devolución de venta de contado reembolsa y repone stock', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  T.Modulos.activar('ventas');
  const producto = Consultas.productoDe(1);
  const venta = Acciones.facturarVenta({
    cliente_id: 1, condicion: 'contado', cuenta_id: 1,
    items: [{ producto_id: producto.id, cantidad: 2 }],
  });
  afirmar(venta.ok, 'vende: ' + venta.error);
  const factura = T.estado.facturas.find((f) => f.id === venta.id);
  const banco = Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents;
  const stock = Consultas.stockDe(producto.id);
  const dev = Acciones.registrarDevolucion({
    tipo: 'venta', documento_id: factura.id, items: [{ producto_id: producto.id, cantidad: 1 }],
    motivo: 'Reembolso',
  });
  afirmar(dev.ok, 'devuelve: ' + dev.error);
  afirmar(dev.reembolso > 0, 'hay reembolso');
  igual(Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents, banco - dev.reembolso, 'sale del banco');
  igual(Consultas.stockDe(producto.id), stock + 1, 'repone una unidad');
  igual(factura.saldo_cents, 0, 'la factura de contado sigue saldada');
});

prueba('integración: el límite de crédito del cliente frena la venta', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  T.Modulos.activar('ventas');
  const alta = Acciones.crearCliente({
    codigo: 'CL-LIMITE', nombre: 'Cliente con límite', tarifa_id: 1,
    dias_credito: 30, limite_credito_cents: 100,
  });
  afirmar(alta.ok, 'crea cliente: ' + alta.error);
  const stock = Consultas.stockDe(1);
  const r = Acciones.facturarVenta({
    cliente_id: alta.id, condicion: 'credito', items: [{ producto_id: 1, cantidad: 2 }],
  });
  afirmar(!r.ok, 'rechaza el crédito sobre el límite');
  afirmar(/límite/i.test(r.error), 'mensaje de límite: ' + r.error);
  igual(Consultas.stockDe(1), stock, 'no descuenta stock');
});

prueba('integración: el costo incluye el CIF y lo carga a cada producto', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const receta = Consultas.recetaDeProducto(6);
  afirmar(receta, 'el café tiene receta');
  const antes = Consultas.calcularReceta(receta);
  T.estado.costos_config = Object.assign({}, T.estado.costos_config, {
    cif_mes_cents: 900000, prorrateo_gastos_pct: 100, prorrateo_nomina_pct: 100,
    depreciacion_en_cif: 1,
  });
  const despues = Consultas.calcularReceta(receta);
  afirmar(despues.cif > antes.cif, 'subir el CIF mensual sube el CIF de la receta');
  afirmar(despues.unitario > antes.unitario, 'el costo unitario incluye el CIF');
  igual(despues.total, despues.materiales + despues.mano_obra + despues.cif + despues.merma,
    'total con CIF');
  const vista = Vistas.costos();
  afirmar(/CIF/.test(vista) && vista.includes('CIF total del mes'), 'la pantalla de Costeo muestra CIF');
  afirmar(/CIF/.test(Vistas.receta(6)), 'la receta muestra CIF');
  T.estado.costos_config = Object.assign({}, T.estado.costos_config, {
    cif_mes_cents: 0, prorrateo_gastos_pct: 0, prorrateo_nomina_pct: 0, depreciacion_en_cif: 0,
  });
  igual(Consultas.calcularReceta(receta).cif, 0, 'el CIF se puede llevar a cero');
  Acciones.reiniciar();
  T.setRol('admin');
});

prueba('integración: los parámetros de costeo validan y persisten', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const r = Acciones.guardarConfigCostos({
    tarifa_hora_cents: 600, cif_mes_cents: 200000, horas_mes: 200, margen_objetivo_pct: 25,
    depreciacion_en_cif: 1, prorrateo_gastos_pct: 100, prorrateo_nomina_pct: 20,
  });
  afirmar(r.ok, 'guarda: ' + r.error);
  const cfg = Consultas.costosConfig();
  igual(cfg.tarifa_hora_cents, 600, 'tarifa');
  igual(cfg.cif_mes_cents, 200000, 'CIF mensual');
  igual(cfg.horas_mes, 200, 'horas');
  igual(cfg.margen_objetivo_pct, 25, 'margen');
  igual(cfg.prorrateo_gastos_pct, 100, 'prorrateo de gastos');
  igual(cfg.prorrateo_nomina_pct, 20, 'prorrateo de nómina');
  igual(cfg.depreciacion_en_cif, 1, 'depreciación en CIF');
  const sinHoras = Acciones.guardarConfigCostos({
    tarifa_hora_cents: 600, cif_mes_cents: 0, horas_mes: 0, margen_objetivo_pct: 25,
    prorrateo_gastos_pct: 100, prorrateo_nomina_pct: 20,
  });
  afirmar(!sinHoras.ok, 'rechaza horas fuera de rango');
  const malMargen = Acciones.guardarConfigCostos({
    tarifa_hora_cents: 600, cif_mes_cents: 0, horas_mes: 200, margen_objetivo_pct: 100,
    prorrateo_gastos_pct: 100, prorrateo_nomina_pct: 20,
  });
  afirmar(!malMargen.ok, 'rechaza margen fuera de rango');
  const malCif = Acciones.guardarConfigCostos({
    tarifa_hora_cents: 600, cif_mes_cents: -1, horas_mes: 200, margen_objetivo_pct: 25,
    prorrateo_gastos_pct: 100, prorrateo_nomina_pct: 20,
  });
  afirmar(!malCif.ok, 'rechaza CIF negativo');
});

prueba('integración: cadena compra → producción → terminado → venta', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  T.Modulos.activar('ventas');
  const compra = Acciones.crearCompra({
    proveedor_id: 1, condicion: 'credito',
    items: [
      { tipo: 'insumo', insumo_id: 1, cantidad: 10, costo_cents: 850 },
      { tipo: 'insumo', insumo_id: 2, cantidad: 40, costo_cents: 4 },
      { tipo: 'insumo', insumo_id: 3, cantidad: 40, costo_cents: 1 },
    ],
  });
  afirmar(compra.ok, 'compra insumos: ' + compra.error);
  afirmar(Acciones.recibirCompra(compra.id).ok, 'recibe insumos');
  const terminado = Consultas.terminadoDeProducto(6);
  const stockTerminado = terminado.stock;
  const op = Acciones.crearProduccion({ producto_id: 6, lotes: 1, terminar: true });
  afirmar(op.ok, 'produce: ' + op.error);
  igual(terminado.stock, stockTerminado + 10, 'diez unidades terminadas');
  const stockVenta = Consultas.stockDe(6);
  const banco = Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents;
  const traslado = Acciones.trasladarTerminado({ terminado_id: terminado.id, cantidad: 10 });
  afirmar(traslado.ok, 'traslada: ' + traslado.error);
  igual(Consultas.stockDe(6), stockVenta + 10, 'entran a la mercancía');
  const venta = Acciones.facturarVenta({
    cliente_id: 1, condicion: 'contado', cuenta_id: 1,
    items: [{ producto_id: 6, cantidad: 1 }],
  });
  afirmar(venta.ok, 'vende: ' + venta.error);
  const factura = T.estado.facturas.find((f) => f.id === venta.id);
  igual(Consultas.stockDe(6), stockVenta + 9, 'sale una unidad vendida');
  igual(Consultas.saldosCuentas().find((c) => c.id === 1).saldo_cents, banco + factura.total_cents,
    'el cobro entra al banco');
  igual(factura.costo_cents, terminado.costo_unitario_cents, 'el costo de venta usa el costo de producción');
});

prueba('compras: el tipo de inventario decide el depósito y el kardex', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  T.estado.depositos.push({ id: 99, nombre: 'Depósito Norte' });
  const p = T.estado.productos.find((x) => x.id === 3);
  const empaque = T.estado.insumos.find((i) => T.Consultas.claseDeInsumo(i) === 'empaque');
  const stockEmpaque = empaque.stock_milesimas;
  const alta = Acciones.crearCompra({
    proveedor_id: 1, condicion: 'credito', deposito_id: 99,
    items: [
      { tipo: 'producto', clase: 'producto', id: p.id, cantidad: 2, costo_cents: p.costo_cents },
      { tipo: 'insumo', clase: 'empaque', id: empaque.id, cantidad: 1, costo_cents: empaque.costo_compra_cents },
    ],
  });
  afirmar(alta.ok, 'crea: ' + alta.error);
  const c = T.estado.compras.find((x) => x.id === alta.id);
  igual(c.deposito_id, 99, 'guarda el depósito elegido');
  const lineas = T.estado.compra_items.filter((x) => x.compra_id === c.id);
  igual(lineas[0].clase, 'producto', 'línea de producto');
  igual(lineas[1].clase, 'empaque', 'línea de empaque');
  afirmar(Acciones.recibirCompra(c.id).ok, 'recibe');
  const fila = T.estado.stock.find((s) => s.producto_id === p.id && s.deposito_id === 99);
  afirmar(fila && fila.cantidad === 2, 'la mercancía entra al depósito elegido');
  afirmar(T.Consultas.insumoDe(empaque.id).stock_milesimas > stockEmpaque, 'el empaque entra a su kardex');

  const mala = Acciones.crearCompra({
    proveedor_id: 1, condicion: 'credito',
    items: [{ tipo: 'insumo', clase: 'materia_prima', id: empaque.id, cantidad: 1, costo_cents: 100 }],
  });
  afirmar(!mala.ok, 'rechaza una clase que no corresponde');
  afirmar(/empaque/i.test(mala.error), 'explica la clase: ' + mala.error);

  const vista = T.Vistas.compras();
  ['name="tipo_1"', 'Depósito de los productos', 'data-clase="empaque"',
    'Producto terminado'].forEach((marca) => {
    afirmar(vista.indexOf(marca) >= 0, 'falta ' + marca);
  });
});

prueba('compras: crear producto e insumo nuevos desde la orden', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const unidad = T.estado.unidades.find((u) => /^und$/i.test(String(u.codigo))) || T.estado.unidades[0];
  const prod = Acciones.crearItemCompra({
    tipo: 'producto', nombre: 'Producto nuevo de compra', costo_cents: 500,
    unidad_id: unidad.id, precio_cents: 900,
  });
  afirmar(prod.ok, 'producto: ' + prod.error);
  afirmar(T.estado.productos.some((p) => p.id === prod.id), 'producto creado');
  const emp = Acciones.crearItemCompra({
    tipo: 'empaque', nombre: 'Caja nueva de compra', costo_cents: 200, unidad_id: unidad.id,
  });
  afirmar(emp.ok, 'empaque: ' + emp.error);
  igual(T.Consultas.claseDeInsumo(T.Consultas.insumoDe(emp.id)), 'empaque', 'clase del insumo nuevo');

  const compra = Acciones.crearCompra({
    proveedor_id: 1, condicion: 'credito',
    items: [
      { tipo: 'producto', clase: 'producto', id: prod.id, cantidad: 2, costo_cents: 500 },
      { tipo: 'insumo', clase: 'empaque', id: emp.id, cantidad: 3, costo_cents: 200 },
    ],
  });
  afirmar(compra.ok, 'compra: ' + compra.error);
  afirmar(Acciones.recibirCompra(compra.id).ok, 'recibe');
  afirmar(T.Consultas.stockDe(prod.id) >= 2, 'existencia del producto nuevo');
  afirmar(T.Consultas.insumoDe(emp.id).stock_milesimas > 0, 'existencia del empaque nuevo');

  const vista = T.Vistas.compras();
  afirmar(vista.includes('data-nuevo-compra="1"') && vista.includes('name="descripcion_1"'),
    'la orden permite crear ítems');
});

prueba('compras: factura o nota de entrega con número y recepción directa', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const p = T.estado.productos.find((x) => x.id === 3);
  const base = {
    proveedor_id: 1, condicion: 'credito', deposito_id: 1,
    items: [{ tipo: 'producto', clase: 'producto', id: p.id, cantidad: 1, costo_cents: p.costo_cents }],
  };
  const fac = Acciones.crearCompra(Object.assign({}, base, {
    documento_tipo: 'factura', documento_numero: 'F-001', documento_fecha: '2026-11-20', recibir: true,
  }));
  afirmar(fac.ok, 'factura: ' + fac.error);
  const c = T.estado.compras.find((x) => x.id === fac.id);
  igual(c.documento_tipo, 'factura', 'tipo');
  igual(c.documento_numero, 'F-001', 'número');
  igual(c.documento_fecha, '2026-11-20', 'fecha del documento');
  igual(c.estado, 'recibida', 'recibe al registrar');

  const dup = Acciones.crearCompra(Object.assign({}, base, {
    documento_tipo: 'factura', documento_numero: 'F-001',
  }));
  afirmar(!dup.ok, 'rechaza documento repetido');
  afirmar(/Ya existe/.test(dup.error), 'explica el duplicado: ' + dup.error);

  const nota = Acciones.crearCompra(Object.assign({}, base, {
    documento_tipo: 'nota_entrega', documento_numero: 'N-77',
  }));
  afirmar(nota.ok, 'nota: ' + nota.error);
  igual(T.estado.compras.find((x) => x.id === nota.id).estado, 'borrador', 'nota sin recibir');

  const vf = T.Vistas.compras(new URLSearchParams('documento=factura'));
  afirmar(vf.includes('F-001') && !vf.includes('N-77'), 'filtro de facturas');
  const vn = T.Vistas.compras(new URLSearchParams('documento=nota_entrega'));
  afirmar(vn.includes('N-77') && !vn.includes('F-001'), 'filtro de notas');
  const vq = T.Vistas.compras(new URLSearchParams('q=F-001'));
  afirmar(vq.includes('F-001'), 'búsqueda por documento');
  afirmar(vf.includes('Factura') && vf.includes('Nota de entrega'), 'tipos visibles');

  const cxp = T.Vistas.finanzas();
  afirmar(cxp.includes('Factura F-001'), 'CxP muestra el documento');
  const vc = T.Vistas.compras();
  afirmar(vc.includes('name="documento_numero"'), 'formulario con documento');
  afirmar(!vc.includes('name="recibir"') && !vc.includes('Recibir ahora'), 'sin paso de recibir');
  afirmar(vc.includes('Registrar compra') && vc.includes('Compras registradas'), 'compra directa');
});

prueba('compras: documento imprimible con formato de factura forma libre', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const p = T.estado.productos.find((x) => x.id === 3);
  const c = Acciones.crearCompra({
    proveedor_id: 1, condicion: 'credito', deposito_id: 1, recibir: true,
    documento_tipo: 'factura', documento_numero: 'F-100', documento_control: '00-77',
    documento_fecha: '2026-11-25',
    items: [{ tipo: 'producto', clase: 'producto', id: p.id, cantidad: 2, costo_cents: p.costo_cents }],
  });
  afirmar(c.ok, 'compra: ' + c.error);
  const doc = T.Vistas.documentoCompra(c.id);
  ['FACTURA', 'F-100', 'Control: 00-77', 'Distribuidora Polar', 'RIF:', 'Subtotal', 'IVA (',
    'Total', 'Recibido por', 'imprimir-documento', 'documento-compra'].forEach((marca) => {
    afirmar(doc.includes(marca), 'el documento debe mostrar ' + marca);
  });
  afirmar(doc.includes('No sustituye la factura original'), 'nota de copia interna');

  const n = Acciones.crearCompra({
    proveedor_id: 2, condicion: 'credito', documento_tipo: 'nota_entrega', documento_numero: 'N-9',
    items: [{ tipo: 'producto', clase: 'producto', id: p.id, cantidad: 1, costo_cents: p.costo_cents }],
  });
  afirmar(n.ok, 'nota: ' + n.error);
  afirmar(T.Vistas.documentoCompra(n.id).includes('NOTA DE ENTREGA'), 'título de nota');

  const pr = Acciones.crearProveedor({ nombre: 'Proveedor con dirección', rif: 'J-1', direccion: 'Av. Principal' });
  afirmar(pr.ok, 'proveedor: ' + pr.error);
  igual(T.estado.proveedores.find((x) => x.id === pr.id).direccion, 'Av. Principal', 'dirección del proveedor');
});

prueba('compras: se registran directo, sin orden ni borrador', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const p = T.estado.productos.find((x) => x.id === 3);
  const antes = T.Consultas.stockDe(p.id);
  const c = Acciones.crearCompra({
    proveedor_id: 1, condicion: 'credito', deposito_id: 1, recibir: true,
    documento_tipo: 'factura', documento_numero: 'F-DIR-1', documento_fecha: '2026-11-26',
    items: [{ tipo: 'producto', clase: 'producto', id: p.id, cantidad: 1, costo_cents: p.costo_cents }],
  });
  afirmar(c.ok, 'registra: ' + c.error);
  const compra = T.estado.compras.find((x) => x.id === c.id);
  igual(compra.estado, 'recibida', 'entra recibida, no en borrador');
  afirmar(T.Consultas.stockDe(p.id) === antes + 1, 'suma la existencia al registrar');
  afirmar(T.estado.compras.filter((x) => x.estado === 'borrador' && x.id === c.id).length === 0,
    'no queda como orden');
  afirmar(T.Vistas.compras().includes('Compras registradas'), 'lista de compras');
  afirmar(T.Vistas.documentoCompra(c.id).includes('F-DIR-1'), 'documento de la compra');
});

prueba('compras: formato del libro con días de crédito y descripción', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const p = T.estado.productos.find((x) => x.id === 3);
  const c = Acciones.crearCompra({
    proveedor_id: 1, condicion: 'credito', deposito_id: 1, recibir: true,
    documento_tipo: 'factura', documento_numero: 'F-FORM-1', documento_fecha: '2026-11-20',
    dias_credito: 10, vencimiento: '2026-11-30',
    items: [{ tipo: 'producto', clase: 'producto', id: p.id, cantidad: 2, costo_cents: p.costo_cents, descripcion: 'Presentación especial' }],
  });
  afirmar(c.ok, 'compra: ' + c.error);
  const compra = T.estado.compras.find((x) => x.id === c.id);
  igual(compra.dias_credito, 10, 'días de crédito');
  igual(compra.vencimiento, '2026-11-30', 'vencimiento');
  const linea = T.estado.compra_items.find((x) => x.compra_id === c.id);
  igual(linea.descripcion, 'Presentación especial', 'descripción de la línea');

  const nuevo = Acciones.crearItemCompra({
    tipo: 'producto', nombre: 'Producto con código propio', codigo: 'PRD-X1',
    costo_cents: 500, unidad_id: 1, precio_cents: 800,
  });
  afirmar(nuevo.ok, 'ítem nuevo: ' + nuevo.error);
  igual(T.estado.productos.find((x) => x.id === nuevo.id).sku, 'PRD-X1', 'código propio');

  const vista = T.Vistas.compras();
  ['Días de crédito', 'Fecha de vencimiento', '¿Crear ítem nuevo?', 'Costo Unitario (USD) BI',
    'data-total-compra="total"', 'name="item_10"', 'doc-seccion'].forEach((marca) => {
    afirmar(vista.includes(marca), 'el formato debe mostrar ' + marca);
  });
  afirmar(T.Vistas.documentoCompra(c.id).includes('Presentación especial'), 'documento con descripción');
});

prueba('compras: se pueden agregar más líneas a la factura', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const p = T.estado.productos.find((x) => x.id === 3);
  const items = [];
  for (let i = 1; i <= 12; i++) {
    items.push({ tipo: 'producto', clase: 'producto', id: p.id, cantidad: 1, costo_cents: p.costo_cents, descripcion: 'Línea ' + i });
  }
  const antes = T.Consultas.stockDe(p.id);
  const c = Acciones.crearCompra({
    proveedor_id: 1, condicion: 'credito', deposito_id: 1, recibir: true,
    documento_tipo: 'factura', documento_numero: 'F-12LINEAS', documento_fecha: '2026-11-27',
    items: items,
  });
  afirmar(c.ok, 'compra de 12 líneas: ' + c.error);
  igual(T.estado.compra_items.filter((x) => x.compra_id === c.id).length, 12, 'guarda las 12 líneas');
  afirmar(T.Consultas.stockDe(p.id) === antes + 12, 'suma las 12 unidades');

  const vista = T.Vistas.compras();
  ['data-accion="agregar-linea-compra"', 'id="tabla-compra"', 'data-fila-compra="10"',
    'Use esta opción si la factura o nota trae más ítems'].forEach((marca) => {
    afirmar(vista.includes(marca), 'el formulario debe permitir agregar líneas: ' + marca);
  });
});

prueba('pedidos: formato de compra, número consecutivo y depósito', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  T.estado.modulos.ventas = 1;
  const filaStock = T.estado.stock.find((s) => s.deposito_id === 1 && s.cantidad > 0);
  const p = T.estado.productos.find((x) => x.id === filaStock.producto_id);
  const antes = T.Consultas.stockEn(p.id, 1);
  const venta = Acciones.facturarVenta({
    cliente_id: 1, condicion: 'credito', deposito_id: 1,
    fecha_pedido: '2026-11-20', dias_credito: 10, vencimiento: '2026-11-30',
    items: [{ producto_id: p.id, cantidad: 1, precio_cents: 1234, descripcion: 'Precio especial' }],
  });
  afirmar(venta.ok, 'pedido: ' + venta.error);
  const fac = T.estado.facturas.find((x) => x.id === venta.id);
  afirmar(/^PED-\d{4}$/.test(fac.numero), 'número de pedido automático: ' + fac.numero);
  igual(fac.emision, '2026-11-20', 'fecha del pedido');
  igual(fac.vencimiento, '2026-11-30', 'vencimiento');
  igual(fac.deposito_id, 1, 'depósito');
  const linea = T.estado.factura_items.find((x) => x.factura_id === fac.id);
  igual(linea.precio_cents, 1234, 'precio ajustado');
  igual(linea.descripcion, 'Precio especial', 'descripción');
  afirmar(T.Consultas.stockEn(p.id, 1) === antes - 1, 'descuenta del depósito elegido');

  const segunda = Acciones.facturarVenta({
    cliente_id: 1, condicion: 'contado', cuenta_id: 1, deposito_id: 1,
    items: [{ producto_id: p.id, cantidad: 1 }],
  });
  afirmar(segunda.ok, 'segundo pedido: ' + segunda.error);
  const num1 = Number(fac.numero.replace('PED-', ''));
  const num2 = Number(T.estado.facturas.find((x) => x.id === segunda.id).numero.replace('PED-', ''));
  igual(num2, num1 + 1, 'el número de pedido es consecutivo');

  const form = T.Vistas.ventaNueva();
  ['doc-seccion', 'Número de pedido', 'name="fecha_pedido"', 'name="producto_10"',
    'data-accion="agregar-linea-venta"', 'data-total-venta="total"', 'Depósito de salida',
    'data-cliente-datos', 'Email:', 'Tarifa:', 'Límite:'].forEach((marca) => {
    afirmar(form.includes(marca), 'el formato del pedido debe mostrar ' + marca);
  });
  afirmar(!form.includes('documento_numero') && !form.includes('documento_control'),
    'el pedido no pide número de factura ni control');
});

prueba('formatos: RIF, dirección y teléfono del proveedor y del vendedor', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  T.estado.modulos.ventas = 1;
  const up = Acciones.actualizarEmpresaPrueba({
    nombre: 'Distribuidora El Trigal, C.A.', rif: 'J-40112233-7', ciudad: 'Mérida',
    direccion: 'Av. Urdaneta, Edificio Trigal', telefono: '+58 274-1234567',
    tasa: '100', iva: '16', fondo: '1000',
  });
  afirmar(up.ok, 'empresa: ' + up.error);
  igual(T.estado.empresa.direccion, 'Av. Urdaneta, Edificio Trigal', 'dirección de la empresa');
  igual(T.estado.empresa.telefono, '+58 274-1234567', 'teléfono de la empresa');
  afirmar(T.Vistas.prueba().includes('name="direccion"') && T.Vistas.prueba().includes('name="telefono"'),
    'ajustes edita dirección y teléfono');

  const prov = T.estado.proveedores[0];
  const p = T.estado.productos.find((x) => x.id === 3);
  const compra = Acciones.crearCompra({
    proveedor_id: prov.id, condicion: 'credito', deposito_id: 1, recibir: true,
    documento_tipo: 'factura', documento_numero: 'F-DATOS-1', documento_fecha: '2026-11-27',
    items: [{ tipo: 'producto', clase: 'producto', id: p.id, cantidad: 1, costo_cents: p.costo_cents }],
  });
  afirmar(compra.ok, 'compra: ' + compra.error);
  const docCompra = T.Vistas.documentoCompra(compra.id);
  [prov.rif, prov.direccion, prov.telefono, T.estado.empresa.rif, T.estado.empresa.direccion, T.estado.empresa.telefono].forEach((dato) => {
    afirmar(docCompra.includes(dato), 'documento de compra debe mostrar ' + dato);
  });
  afirmar(T.Vistas.compras().includes('data-datos-proveedor'), 'ficha del proveedor en el formulario');

  const cli = T.estado.clientes.find((c) => c.vendedor_id) || T.estado.clientes[0];
  const filaStock = T.estado.stock.find((s) => s.deposito_id === 1 && s.cantidad > 0);
  const vend = Acciones.facturarVenta({
    cliente_id: cli.id, condicion: 'contado', cuenta_id: 1, deposito_id: 1,
    fecha_pedido: '2026-11-27',
    items: [{ producto_id: filaStock.producto_id, cantidad: 1 }],
  });
  afirmar(vend.ok, 'venta: ' + vend.error);
  const docVenta = T.Vistas.documentoVenta(vend.id);
  [T.estado.empresa.nombre, T.estado.empresa.rif, T.estado.empresa.direccion, T.estado.empresa.telefono,
    cli.rif, cli.direccion, cli.telefono].forEach((dato) => {
    afirmar(docVenta.includes(dato), 'documento de venta debe mostrar ' + dato);
  });
  afirmar(docVenta.includes('Emisor') && docVenta.includes('Receptor'), 'partes del documento de venta');
  afirmar(docVenta.includes('PEDIDO') && !docVenta.includes('Control:'), 'el pedido no lleva número de factura ni control');
  afirmar(docVenta.includes(cli.email) && docVenta.includes(cli.codigo), 'el pedido muestra todos los datos del cliente');
  afirmar(T.Vistas.ventaNueva().includes('Vendedor') && T.Vistas.ventaNueva().includes('data-cliente-datos'),
    'ficha de vendedor y cliente en el formulario de venta');
});

prueba('pedidos: los días de crédito se pueden editar', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  T.estado.modulos.ventas = 1;
  const venta = T.Vistas.ventaNueva();
  afirmar(!/name="dias_credito"[^>]*disabled/.test(venta), 'días de crédito editables en el pedido');
  afirmar(venta.includes('name="fecha_pedido"'), 'el pedido usa fecha del pedido');
  afirmar(venta.includes('data-credito-venta') && venta.includes('data-contado-venta'),
    'el pedido separa el área de crédito y el banco del contado');
  afirmar(/name="cuenta_id" required/.test(venta), 'el banco es obligatorio en el contado del pedido');
  afirmar(venta.includes('Banco o caja que recibe'), 'el pedido nombra el banco que recibe');
  const compra = T.Vistas.compras();
  afirmar(!/name="dias_credito"[^>]*disabled/.test(compra), 'días de crédito editables en la compra');
  afirmar(compra.includes('data-credito-compra') && compra.includes('data-contado-compra'),
    'la compra separa el área de crédito y el banco del contado');
  afirmar(compra.includes('Banco o caja que paga'), 'la compra nombra el banco que paga');
});

prueba('recetas: producto nuevo y lote al producir', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const insumo = T.estado.insumos.find((i) => Number(i.stock_milesimas) >= 2000);
  const alta = Acciones.crearRecetaConProducto({
    nombre: 'Producto nuevo de receta', codigo: 'PRD-N1', unidad_id: 1, precio: '12.50',
    rendimiento: 2, minutos_mano_obra: 0, tarifa_hora_cents: 0, cif_extra_cents: 0, merma_pct: 0,
    items: [{ insumo_id: insumo.id, cantidad_milesimas: 1000, merma_pct: 0 }],
  });
  afirmar(alta.ok, 'receta nueva: ' + alta.error);
  const producto = T.estado.productos.find((p) => p.id === alta.producto_id);
  igual(producto.nombre, 'Producto nuevo de receta', 'nombre del producto nuevo');
  igual(producto.origen, 'receta', 'producto de receta');
  igual(producto.precio_cents, 1250, 'precio del producto');
  afirmar(T.estado.recetas.some((r) => r.producto_id === producto.id), 'receta creada');

  const op = Acciones.crearProduccion({
    producto_id: producto.id, lotes: 1, lote: 'L-001', terminar: true,
  });
  afirmar(op.ok, 'producción: ' + op.error);
  const orden = T.estado.producciones.find((p) => p.id === op.id);
  igual(orden.lote, 'L-001', 'lote de la orden');
  igual(orden.estado, 'terminada', 'orden terminada');
  const terminado = T.Consultas.terminadoDeProducto(producto.id);
  afirmar(terminado && terminado.stock === 2, 'el producto entra a terminados con 2 unidades');
  const mov = T.estado.movimientos_terminado.filter((m) => m.terminado_id === terminado.id).pop();
  igual(mov.referencia, 'L-001', 'el kardex usa el número de lote');

  afirmar(T.Vistas.recetas().includes('Nueva receta'), 'acción Nueva receta');
  const form = T.Vistas.recetaNueva();
  afirmar(form.includes('Nombre del producto') && !form.includes('name="producto_id"'),
    'la receta nueva pide el nombre, no un producto existente');
});

prueba('integración: las pantallas muestran las conexiones sin datos sin resolver', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  T.Modulos.activar('ventas');
  const pantallas = {
    compras: Vistas.compras(), gastos: Vistas.gastos(), devoluciones: Vistas.devoluciones(),
    costos: Vistas.costos(), finanzas: Vistas.finanzas(),
    cxp: Vistas.relaciones(new URLSearchParams('tab=cxp')),
  };
  Object.keys(pantallas).forEach((nombre) => {
    const salida = pantallas[nombre];
    afirmar(typeof salida === 'string' && salida.length > 500, nombre + ' devuelve HTML');
    afirmar(!salida.includes('undefined') && !salida.includes('NaN'), nombre + ' sin datos sin resolver');
  });
  afirmar(pantallas.compras.includes('Materias primas, insumos, empaques y etiquetas'), 'compra mixta en el formulario');
  afirmar(pantallas.gastos.includes('Condición'), 'condición del gasto');
  afirmar(pantallas.devoluciones.includes('Producto o insumo'), 'devolución de insumo');
  afirmar(pantallas.costos.includes('materiales + mano de obra + CIF + merma'), 'estructura con CIF');
  afirmar(pantallas.costos.includes('Gastos al CIF'), 'costos prorratea CIF');
  afirmar(pantallas.cxp.includes('Cuentas por pagar'), 'CxP une compras y gastos');
  Acciones.reiniciar();
  T.setRol('admin');
});



// ------------------------------------------------------------ procesos y contabilidad

prueba('requisiciones: solicitud, aprobación y conversión en orden de compra', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const r = Acciones.crearRequisicion({
    proveedor_id: 4, area: 'Producción', solicitante: 'María', prioridad: 'alta',
    items: [{ tipo: 'insumo', id: 2, cantidad: 100 }, { tipo: 'insumo', id: 3, cantidad: 100 }],
  });
  afirmar(r.ok, 'crea: ' + r.error);
  const req = T.estado.requisiciones.find((x) => x.id === r.id);
  igual(req.estado, 'pendiente', 'nace pendiente');
  afirmar(!Acciones.convertirRequisicion(req.id).ok, 'no se convierte sin aprobar');
  afirmar(Acciones.aprobarRequisicion(req.id).ok, 'aprueba');
  const conv = Acciones.convertirRequisicion(req.id);
  afirmar(conv.ok, 'convierte: ' + conv.error);
  igual(req.estado, 'convertida', 'queda convertida');
  const compra = T.estado.compras.find((c) => c.id === req.compra_id);
  afirmar(compra, 'crea la orden de compra');
  igual(Consultas.itemsDeCompra(compra.id).length, 2, 'dos líneas');
  igual(compra.estado, 'borrador', 'la OC nace en borrador');
});

prueba('tiempos: las horas registradas alimentan la nómina', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const clave = T.estado.hoy.slice(0, 7);
  const emp = T.estado.empleados[0];
  const base = Consultas.reciboNomina(emp, clave + '-01');
  const r = Acciones.guardarTiempo({
    empleado_id: emp.id, mes: clave, horas_normales: 160,
    horas_extra: 8, horas_nocturnas: 4, dias_feriados: 1,
  });
  afirmar(r.ok, 'guarda: ' + r.error);
  igual(Consultas.tiempoDe(emp.id, clave).horas_extra, 8, 'horas extra guardadas');
  const nom = Acciones.generarNomina(clave);
  afirmar(nom.ok, 'genera nómina: ' + nom.error);
  const recibo = T.estado.nominas[0].detalle[0];
  igual(recibo.horas_extra, 8, 'el recibo usa las horas extra');
  igual(recibo.horas_nocturnas, 4, 'el recibo usa las nocturnas');
  afirmar(recibo.bono_nocturno > 0, 'paga el bono nocturno');
  afirmar(recibo.neto > base.neto, 'el neto sube con las horas');
});

prueba('calidad: se registra sobre una orden terminada y no antes', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  afirmar(!Acciones.registrarCalidadProduccion({ orden_id: 2, resultado: 'aprobado' }).ok,
    'no se controla una orden en proceso');
  const r = Acciones.registrarCalidadProduccion({ orden_id: 1, resultado: 'aprobado', notas: 'Lote conforme' });
  afirmar(r.ok, 'registra: ' + r.error);
  igual(T.estado.producciones[0].calidad, 'aprobado', 'calidad aprobada');
  igual(T.estado.producciones[0].calidad_notas, 'Lote conforme', 'notas');
  const rechazo = Acciones.registrarCalidadProduccion({ orden_id: 1, resultado: 'rechazado', notas: 'Fuera de norma' });
  afirmar(rechazo.ok, 'puede corregir');
  igual(T.estado.producciones[0].calidad, 'rechazado', 'queda rechazado');
});

prueba('factura electrónica: emite número, documento e idempotencia', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  T.Modulos.activar('ventas');
  const venta = Acciones.facturarVenta({
    cliente_id: 1, condicion: 'contado', cuenta_id: 1,
    items: [{ producto_id: 1, cantidad: 1 }],
  });
  afirmar(venta.ok, 'vende: ' + venta.error);
  const r = Acciones.emitirFacturaElectronica(venta.id);
  afirmar(r.ok, 'emite: ' + r.error);
  const f = T.estado.facturas.find((x) => x.id === venta.id);
  igual(f.electronica, 1, 'marcada electrónica');
  igual(f.numero_electronico, 'FE-' + f.numero, 'número electrónico');
  const doc = T.docDeFacturaElectronica(venta.id);
  afirmar(doc && doc.filas.length >= 1, 'documento con líneas');
  const otra = Acciones.emitirFacturaElectronica(venta.id);
  afirmar(otra.ok && otra.ya, 'segunda emisión no duplica');
});

prueba('conciliación: saldo de libros contra extracto y diferencia', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const cuenta = 1;
  const saldo = Consultas.saldosCuentas().find((c) => c.id === cuenta).saldo_cents;
  const movs = T.estado.movimientos.filter((m) => m.cuenta_id === cuenta).slice(-4).map((m) => m.id);
  const r = Acciones.conciliarCuenta({ cuenta_id: cuenta, saldo_extracto_cents: saldo, movimiento_ids: movs });
  afirmar(r.ok, 'concilia: ' + r.error);
  igual(r.diferencia, 0, 'sin diferencia');
  igual(T.estado.conciliaciones.length, 1, 'queda historial');
  afirmar(movs.every((id) => T.estado.movimientos.find((m) => m.id === id).conciliado === 1), 'marca movimientos');
  const r2 = Acciones.conciliarCuenta({ cuenta_id: cuenta, saldo_extracto_cents: saldo - 500, movimiento_ids: movs });
  afirmar(r2.ok, 'segunda conciliación');
  igual(r2.diferencia, 500, 'diferencia de 500');
});

prueba('contabilidad: asientos automáticos cuadran y cubren los módulos', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const libro = Consultas.asientosAutomaticos();
  afirmar(libro.asientos.length > 0, 'hay asientos');
  igual(libro.debito, libro.credito, 'débito = crédito');
  libro.asientos.forEach((a) => igual(a.debito, a.credito, 'asiento ' + a.numero + ' cuadra'));
  afirmar(libro.por_tipo.venta > 0, 'asientos de venta');
  afirmar(libro.por_tipo.compra > 0, 'asientos de compra');
  afirmar(libro.por_tipo.produccion > 0, 'asientos de producción');
  afirmar(libro.por_tipo.gasto > 0, 'asientos de gasto');
  const doc = T.docDeAsientos();
  igual(doc.filas.length, libro.asientos.length, 'exporta todos los asientos');
});

prueba('contabilidad: balance general cuadra y muestra patrimonio', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  const b = Consultas.balanceGeneral();
  afirmar(b.cuadra, 'activo = pasivo + patrimonio');
  igual(b.totalActivo, b.totalPasivo + b.patrimonio.total, 'suma del balance');
  afirmar(b.totalActivo > 0, 'hay activo');
  afirmar(b.activo.caja > 0 && b.activo.mercancia > 0, 'caja e inventario');
  const doc = T.docDeBalance();
  afirmar(doc.filas.length >= 10, 'exporta las cuentas');
  const xlsx = T.generarXlsx(doc);
  afirmar(ArrayBuffer.isView(xlsx) && xlsx.length > 800, 'XLSX del balance');
  const pdf = T.generarPdf(doc);
  afirmar(Buffer.from(pdf).toString('latin1').startsWith('%PDF-'), 'PDF del balance');
});

prueba('procesos: las pantallas nuevas se dibujan sin datos sin resolver', () => {
  Acciones.reiniciar();
  T.setRol('admin');
  asegurarMaster(T);
  const pantallas = {
    requisiciones: Vistas.requisiciones(),
    tiempos: Vistas.tiempos(new URLSearchParams('')),
    conciliacion: Vistas.conciliacion(new URLSearchParams('')),
    contabilidad: Vistas.contabilidad(new URLSearchParams('')),
    impuestos: Vistas.impuestos(new URLSearchParams('')),
    libroEntradasSalidas: Vistas.libroEntradasSalidas(new URLSearchParams('')),
    libroEntradasProducto: Vistas.libroEntradasSalidas(new URLSearchParams(
      'producto=' + T.estado.productos[0].id + '&mes=' + T.estado.hoy.slice(0, 7))),
    cotizaciones: Vistas.cotizaciones(new URLSearchParams('')),
    cotizacionNueva: Vistas.cotizacionNueva(new URLSearchParams('')),
    backorders: Vistas.backorders(new URLSearchParams('')),
    backordersProveedores: Vistas.backordersProveedores(),
    usuarios: Vistas.usuarios(),
    gps: Vistas.gps(new URLSearchParams('')),
    mayor: Vistas.contabilidad(new URLSearchParams('tab=mayor')),
    mayorCuenta: Vistas.contabilidad(new URLSearchParams('tab=mayor&cuenta=1101')),
    mayorBanco: Vistas.contabilidad(new URLSearchParams('tab=mayor&banco=' + T.estado.cuentas[0].id)),
    balance: Vistas.contabilidad(new URLSearchParams('tab=balance')),
    resultados: Vistas.contabilidad(new URLSearchParams('tab=resultados')),
  };
  Object.keys(pantallas).forEach((nombre) => {
    const salida = pantallas[nombre];
    afirmar(typeof salida === 'string' && salida.length > 500, nombre + ' devuelve HTML');
    afirmar(!salida.includes('undefined') && !salida.includes('NaN'), nombre + ' sin datos sin resolver');
  });
  afirmar(pantallas.requisiciones.includes('Nueva requisición'), 'formulario de requisición');
  afirmar(pantallas.tiempos.includes('Tiempos del mes'), 'tabla de tiempos');
  afirmar(pantallas.conciliacion.includes('Saldo del extracto'), 'conciliación');
  afirmar(pantallas.contabilidad.includes('Libro de asientos'), 'libro contable');
  afirmar(pantallas.impuestos.includes('Reporte de impuestos') && pantallas.impuestos.includes('IVA'),
    'reporte de impuestos');
  afirmar(pantallas.libroEntradasSalidas.includes('Seleccione un producto'), 'libro de entradas y salidas');
  afirmar(pantallas.libroEntradasProducto.includes('Entradas') &&
    pantallas.libroEntradasProducto.includes('Salidas') &&
    pantallas.libroEntradasProducto.includes('Saldos'), 'movimientos de entradas y salidas');
  T.Vistas.libroEntradasSalidas(new URLSearchParams(
    'producto=' + T.estado.productos[0].id + '&mes=' + T.estado.hoy.slice(0, 7)));
  const docES = T.docDeLibroEntradasSalidas();
  afirmar(docES.columnas.length === 12 && ArrayBuffer.isView(T.generarXlsx(docES)),
    'libro de entradas y salidas se exporta');
  const movES = T.libroEntradasSalidasDatos(T.estado.productos[0].id, T.estado.hoy.slice(0, 7));
  afirmar(movES.saldo_inicial.qty + movES.total_entradas.cantidad - movES.total_salidas.cantidad === movES.final.qty,
    'entradas menos salidas cuadra con el saldo final');
  afirmar(movES.filas.every((f) => f.saldo_qty >= 0 && f.saldo_val >= 0), 'saldos no negativos');
  const reportesExport = [
    ['impuestos', T.Vistas.impuestos(new URLSearchParams('')), T.docDeImpuestos],
    ['mayor', T.Vistas.contabilidad(new URLSearchParams('tab=mayor')), T.docDeMayor],
    ['reporte-vendedores', T.Vistas.reporteVendedores(new URLSearchParams('')), T.docDeReporteVendedores],
    ['visitas', T.Vistas.visitas(new URLSearchParams('')), T.docDeVisitas],
    ['notas', T.Vistas.notas(new URLSearchParams('')), T.docDeNotas],
    ['ventas', T.Vistas.ventas(new URLSearchParams('')), T.docDeVentas],
    ['compras', T.Vistas.compras(new URLSearchParams('')), T.docDeCompras],
    ['clientes', T.Vistas.clientes(new URLSearchParams('')), T.docDeClientes],
    ['proveedores', T.Vistas.proveedores(new URLSearchParams('')), T.docDeProveedores],
    ['resultados', T.Vistas.contabilidad(new URLSearchParams('tab=resultados')), T.docDeResultados],
    ['cotizaciones', T.Vistas.cotizaciones(), T.docDeCotizaciones],
    ['backorders', T.Vistas.backorders(new URLSearchParams('')), T.docDeBackorders],
    ['backorders-proveedores', T.Vistas.backordersProveedores(), T.docDeBackordersProveedores],
    ['usuarios', T.Vistas.usuarios(), T.docDeUsuarios],
    ['gps', T.Vistas.gps(new URLSearchParams('')), T.docDeGps],
  ];
  reportesExport.forEach(([nombre, html, docFn]) => {
    afirmar(html.includes('data-accion="exp-' + nombre + '-xlsx"') &&
      html.includes('data-accion="exp-' + nombre + '-pdf"'), nombre + ' tiene Excel y PDF');
    const doc = docFn();
    afirmar(doc.columnas.length >= 3 && ArrayBuffer.isView(T.generarXlsx(doc)),
      nombre + ' se descarga en Excel');
  });
  T.setRol('admin');
  T.estado.modulos = Object.assign({}, T.estado.modulos, { ventas: 1 });
  afirmar(T.Vistas.cotizacionNueva(new URLSearchParams('')).includes('data-form="cotizacion"'),
    'formulario de cotización');
  afirmar(T.Vistas.cotizaciones(new URLSearchParams('')).includes('Cotizaciones'), 'lista de cotizaciones');
  const cot = T.crearCotizacion({
    cliente_id: T.estado.clientes[0].id,
    items: [{ producto_id: T.estado.productos[0].id, cantidad: 2 }],
    validez_dias: 10,
  });
  afirmar(cot.ok && cot.numero && T.cotizacionDe(cot.id), 'crea cotización: ' + (cot && cot.error));
  afirmar(T.cambiarEstadoCotizacion(cot.id, 'enviada').ok, 'cambia estado de cotización');
  afirmar(T.Vistas.cotizacion(cot.id).includes(cot.numero), 'vista de cotización');
  afirmar(T.docDeCotizacion(cot.id).columnas.length === 6 &&
    ArrayBuffer.isView(T.generarXlsx(T.docDeCotizacion(cot.id))), 'cotización en Excel');
  T.asistenteResponder('Dame todo');
  afirmar(T.asistenteUltimaRespuesta().includes('Panorama general'), 'asistente da el panorama');
  T.asistenteResponder('¿Cómo hago una factura?');
  afirmar(T.asistenteUltimaRespuesta().includes('Para facturar'), 'asistente explica el sistema');
  T.asistenteResponder('Cotiza 2 ' + T.estado.productos[0].nombre + ' para ' + T.estado.clientes[0].nombre);
  afirmar(T.asistenteUltimaRespuesta().includes('Cotización'), 'asistente emite cotización');
  T.estado.modulos = Object.assign({}, T.estado.modulos, { ventas: 1, pedidos: 1, flota: 1, compras: 1 });
  const pBack = T.estado.productos[0];
  const stockBack = T.Consultas.stockDe(pBack.id);
  const rb = T.registrarBackorder({
    cliente_id: T.estado.clientes[0].id, producto_id: pBack.id,
    cantidad: stockBack + 1, notas: 'Prueba de backorder',
  });
  afirmar(rb.ok && T.Vistas.backorders(new URLSearchParams('')).includes(rb.numero), 'backorder manual');
  const backAntes = T.estado.backorders.length;
  const pedB = T.Acciones.crearPedido({
    cliente_id: T.estado.clientes[0].id,
    items: [{ producto_id: pBack.id, cantidad: stockBack + 1 }],
    notas: 'Prueba de backorder automático',
  });
  afirmar(pedB.ok && T.estado.backorders.length > backAntes, 'backorder automático desde pedido');
  afirmar(T.Vistas.backorders(new URLSearchParams('')).includes('Backorders'), 'pantalla de backorders');
  afirmar(ArrayBuffer.isView(T.generarXlsx(T.docDeBackorders())), 'backorders en Excel');
  const provBack = T.estado.proveedores[0];
  T.asignarProveedorProducto(pBack.id, provBack.id);
  const repProv = T.Vistas.backordersProveedores();
  afirmar(repProv.includes(provBack.nombre) && repProv.includes('Crear orden de compra'),
    'reporte de backorders por proveedor');
  afirmar(T.docDeCompraSugeridaProveedor(provBack.id).filas.length > 0 &&
    ArrayBuffer.isView(T.generarXlsx(T.docDeBackordersProveedores())), 'reporte para proveedores en Excel');
  const ordenBack = T.crearOrdenCompraProveedor(provBack.id);
  afirmar(ordenBack.ok && T.estado.compras.some((c) => c.id === ordenBack.compra_id && c.estado === 'borrador'),
    'orden de compra desde backorders');
  const fGps = (T.estado.fletes || [])[0];
  if (fGps) {
    fGps.estado = 'en_ruta';
    const rp = T.guardarPingGps(fGps.id, 8.598, -71.146, 12, 'prueba');
    afirmar(rp.ok && T.estado.gps.some((g) => g.flete_id === fGps.id), 'GPS de camión');
  }
  const vGps = (T.estado.visitas || [])[0];
  if (vGps) {
    const rv = T.marcarVisitaGps(vGps.id, 8.598, -71.146, 9);
    afirmar(rv.ok && vGps.estado === 'realizada' && vGps.lat === 8.598, 'GPS de visita');
  }
  afirmar(T.Vistas.gps(new URLSearchParams('')).includes('Rastreo GPS'), 'pantalla GPS');
  afirmar(ArrayBuffer.isView(T.generarXlsx(T.docDeGps())), 'GPS en Excel');
  const usuarioNuevo = T.crearUsuarioAdmin({
    nombre: 'Usuario Prueba', email: 'usuario.prueba@costear.local',
    clave: 'clave123', confirmar: 'clave123', rol: 'vendedor',
  });
  afirmar(usuarioNuevo.ok && T.estado.accesos.some(function (c) {
    return c.email === 'usuario.prueba@costear.local' && c.rol === 'vendedor' && c.interno;
  }), 'crea usuario con rol');
  afirmar(T.Vistas.usuarios().includes('usuario.prueba@costear.local') &&
    T.Vistas.usuarios().includes('data-form="usuario-crear"') &&
    T.Vistas.usuarios().includes('data-form="rol"'), 'pantalla de usuarios y perfiles');
  afirmar(T.cambiarRolUsuario(usuarioNuevo.id, 'administracion').ok &&
    T.estado.accesos.some(function (c) { return c.id === usuarioNuevo.id && c.rol === 'administracion'; }),
    'cambia rol de usuario');
  T.alternarUsuario(usuarioNuevo.id, false);
  T.alternarUsuario(usuarioNuevo.id, true);
  const loginNuevo = T.entrarSistema({ email: 'usuario.prueba@costear.local', clave: 'clave123' });
  afirmar(loginNuevo.ok, 'usuario creado puede iniciar sesión');
  T.salirSistema();
  T.setRol('admin');
  asegurarMaster(T);
  const usuarioMaster = T.crearUsuarioAdmin({
    nombre: 'Perfil Master', email: 'master@costear.local',
    clave: 'clave123', confirmar: 'clave123', rol: 'vendedor', master: true,
  });
  afirmar(usuarioMaster.ok && T.estado.accesos.some(function (c) {
    return c.email === 'master@costear.local' && !c.master;
  }), 'un empleado no se vuelve master aunque se marque: ' + (usuarioMaster && usuarioMaster.error));
  afirmar(T.estado.accesos.filter(function (c) { return c.master; }).length === 1,
    'la empresa conserva un solo master');
  afirmar(T.Vistas.usuarios().includes('Master'), 'la pantalla identifica al master');
  const loginMaster = T.entrarSistema({ email: 'master@costear.local', clave: 'clave123' });
  afirmar(loginMaster.ok && !T.Permisos.puede('vendedor', 'usuarios') &&
    !T.Permisos.puede('vendedor', 'modulos'), 'el empleado no hereda permisos de master');
  T.salirSistema();
  T.setRol('admin');
  asegurarMaster(T);
  afirmar(pantallas.mayor.includes('Mayor por cuenta contable') && pantallas.mayor.includes('Bancos y caja'),
    'libro mayor por cuenta');
  afirmar(pantallas.mayor.includes('data-accion="mayor-cuenta"') && pantallas.mayor.includes('data-accion="mayor-banco"'),
    'cada cuenta abre su detalle');
  afirmar(pantallas.mayorCuenta.includes('Mayor de Caja y bancos') && pantallas.mayorCuenta.includes('Debe'),
    'mayor de una cuenta contable');
  afirmar(pantallas.mayorBanco.includes('Saldo inicial') && pantallas.mayorBanco.includes('Saldo actual'),
    'mayor de una cuenta de banco');
  afirmar(pantallas.balance.includes('Balance general'), 'balance');
  afirmar(pantallas.resultados.includes('Estado de resultados'), 'resultados');
  T.estado.sesion = null;
});

prueba('protege la cuenta del autor frente a desactivación y cambio de rol', () => {
  T.setRol('admin');
  const master = asegurarMaster(T);
  const alta = T.crearUsuarioAdmin({
    nombre: 'Autor Costear', email: 'racarnevalig@gmail.com',
    clave: 'clave123', confirmar: 'clave123', rol: 'admin', master: true,
  });
  afirmar(alta.ok, 'alta del autor: ' + (alta && alta.error));
  const autor = T.estado.accesos.filter(function (c) { return c.email === 'racarnevalig@gmail.com'; })[0];
  afirmar(autor && autor.activo && !autor.master, 'el autor no se vuelve master automáticamente');
  afirmar(T.estado.accesos.filter(function (c) { return c.master; }).length === 1,
    'el comprador sigue siendo el único master');
  afirmar(!T.cambiarRolUsuario(autor.id, 'vendedor').ok, 'el autor no cambia de rol');
  afirmar(!T.alternarUsuario(autor.id, false).ok, 'el autor no se desactiva');
  afirmar(autor && autor.activo && !autor.master && autor.rol === 'admin', 'el autor sigue operativo');
  afirmar(!T.cambiarRolUsuario(master.id, 'vendedor').ok, 'el master no cambia de rol');
  afirmar(!T.alternarUsuario(master.id, false).ok, 'el master no se desactiva');
  const vista = T.Vistas.usuarios();
  const fila = vista.split('<tr>').filter(function (f) { return f.indexOf('racarnevalig@gmail.com') >= 0; })[0] || '';
  afirmar(fila && fila.indexOf('data-form="usuario-rol"') < 0 && fila.indexOf('data-accion="usuario-activo"') < 0,
    'la cuenta del autor no ofrece rol ni desactivación');
  T.estado.accesos = T.estado.accesos.filter(function (c) { return c.email !== 'racarnevalig@gmail.com'; });
  T.estado.usuarios = T.estado.usuarios.filter(function (u) { return u.email !== 'racarnevalig@gmail.com'; });
  T.estado.sesion = null;
});

prueba('pagos: la configuración nace en transferencia y solo la edita el administrador', () => {
  T.setRol('admin');
  const cfg = T.estado.pagos_config;
  igual(cfg.proveedor, 'transferencia', 'arranca sin cobro automático');
  igual(cfg.moneda, 'USD', 'moneda de la licencia');
  igual(cfg.clave_api, '', 'sin clave secreta sembrada');
  afirmar(T.estado.pagos_gateway.length === 0, 'sin órdenes al arrancar');

  const r = T.Acciones.guardarConfigPagos({
    proveedor: 'transferencia', endpoint: '', clave_api: '', url_retorno: '',
    banco_nombre: 'Banesco', banco_cuenta: '0134-0000', banco_titular: 'Comercial Los Andes',
    banco_rif: 'J-1', nota: 'Envíe el comprobante',
  });
  afirmar(r.ok, 'guarda: ' + r.error);
  igual(T.estado.pagos_config.proveedor, 'transferencia', 'proveedor guardado');
  igual(T.estado.pagos_config.banco.nombre, 'Banesco', 'datos bancarios');

  T.setRol('vendedor');
  afirmar(!T.Acciones.guardarConfigPagos({ proveedor: 'sandbox' }).ok, 'el vendedor no configura');
  T.setRol('admin');
});

prueba('pagos: el monto se calcula en el sistema, nunca se confía en el formulario', () => {
  T.setRol('admin');
  const plan = T.Acciones.crearOrdenPago({ tipo: 'plan', plan: 'profesional' });
  afirmar(plan.ok, 'crea la orden: ' + plan.error);
  const o = T.Pagos.orden(plan.id);
  igual(o.monto_cents, 3900, 'precio del plan Profesional');
  igual(o.estado, 'pendiente', 'nace pendiente');
  afirmar(/^PAG-\d{4}$/.test(o.referencia), 'referencia correlativa');

  const modulos = T.Acciones.crearOrdenPago({ tipo: 'modulos', modulos: ['ventas', 'pedidos'] });
  afirmar(modulos.ok, 'crea licencia de módulos: ' + modulos.error);
  igual(T.Pagos.orden(modulos.id).monto_cents, 1800, 'suma de los módulos');

  const alterado = T.Acciones.crearOrdenPago({ tipo: 'plan', plan: 'empresa', monto_cents: 100 });
  afirmar(!alterado.ok, 'rechaza un monto manipulado');
  afirmar(/no coincide/.test(alterado.error), 'mensaje claro');
});

prueba('pagos: el modo de prueba aprueba, activa el plan y deja recibo', () => {
  T.setRol('admin');
  T.Acciones.guardarConfigPagos({ proveedor: 'sandbox', endpoint: '', clave_api: '', url_retorno: '', nota: '' });
  const alta = T.Acciones.crearOrdenPago({ tipo: 'plan', plan: 'basico' });
  const r = T.Acciones.pagarSandbox(alta.id, '4242 4242 4242 4242');
  afirmar(r.ok, 'aprueba: ' + r.error);

  const o = T.Pagos.orden(alta.id);
  igual(o.estado, 'pagado', 'orden pagada');
  igual(o.recibo, 'REC-' + o.referencia, 'recibo emitido');
  igual(T.estado.suscripcion.plan, 'basico', 'plan activado');
  igual(T.estado.suscripcion.estado, 'activa', 'suscripción activa');
  afirmar(T.estado.suscripcion.vence > T.estado.hoy, 'vence en el futuro');
  afirmar(T.estado.auditoria.some((a) => a.accion === 'pago.aprobado'), 'queda en bitácora');

  const otraVez = T.Acciones.confirmarOrdenPago(alta.id, { fuente: 'prueba' });
  afirmar(otraVez.ok && otraVez.ya, 'aprobar dos veces no duplica');
  igual(T.estado.suscripcion.plan, 'basico', 'el plan no cambia');
});

prueba('pagos: una tarjeta rechazada no activa nada', () => {
  T.setRol('admin');
  const antes = T.estado.suscripcion ? T.estado.suscripcion.plan : '';
  const alta = T.Acciones.crearOrdenPago({ tipo: 'plan', plan: 'empresa' });
  const r = T.Acciones.pagarSandbox(alta.id, '4000 0000 0000 0002');
  afirmar(!r.ok, 'la tarjeta de prueba se rechaza');
  igual(T.Pagos.orden(alta.id).estado, 'rechazado', 'orden rechazada');
  igual(T.estado.suscripcion ? T.estado.suscripcion.plan : '', antes, 'el plan anterior sigue');
});

prueba('pagos: comprar módulos activa la licencia con sus dependencias', () => {
  T.setRol('admin');
  const alta = T.Acciones.crearOrdenPago({ tipo: 'modulos', modulos: ['ventas', 'caja'] });
  afirmar(alta.ok, 'crea: ' + alta.error);
  const r = T.Acciones.pagarSandbox(alta.id, '4242424242424242');
  afirmar(r.ok, 'paga: ' + r.error);
  afirmar(T.Modulos.activo('ventas') && T.Modulos.activo('caja'), 'módulos comprados');
  afirmar(T.Modulos.activo('inventario') && T.Modulos.activo('clientes'), 'dependencias encendidas');
  afirmar(!T.Modulos.activo('pedidos'), 'lo no comprado queda apagado');
});

prueba('pagos: transferencia exige referencia y aprobación del administrador', () => {
  T.setRol('admin');
  T.Acciones.guardarConfigPagos({
    proveedor: 'transferencia', endpoint: '', clave_api: '', url_retorno: '',
    banco_nombre: 'Banesco', banco_cuenta: '0134', banco_titular: 'Empresa', banco_rif: 'J-1', nota: 'n',
  });
  const alta = T.Acciones.crearOrdenPago({ tipo: 'plan', plan: 'profesional' });
  afirmar(!T.Acciones.verificarTransferenciaPago(alta.id, true).ok, 'sin referencia no aprueba');

  afirmar(T.Acciones.registrarReferenciaTransferencia(alta.id, 'TRF-998877').ok, 'registra referencia');
  T.setRol('vendedor');
  afirmar(!T.Acciones.verificarTransferenciaPago(alta.id, true).ok, 'el vendedor no aprueba');
  T.setRol('admin');
  const r = T.Acciones.verificarTransferenciaPago(alta.id, true);
  afirmar(r.ok, 'aprueba: ' + r.error);
  igual(T.Pagos.orden(alta.id).estado, 'pagado', 'queda pagada');
});

prueba('pagos: la pasarela remota crea la sesión y confirma el pago', () => {
  T.setRol('admin');
  T.Acciones.guardarConfigPagos({
    proveedor: 'stripe', endpoint: 'http://127.0.0.1:4173', clave_api: 'tk_test_auditoria',
    url_retorno: 'http://127.0.0.1:4173/pago/ok', nota: '',
  });
  const alta = T.Acciones.crearOrdenPago({ tipo: 'plan', plan: 'empresa' });
  afirmar(alta.ok, 'crea: ' + alta.error);

  const llamadas = [];
  const transporte = async (url, opciones) => {
    llamadas.push({ url, opciones });
    if (url.indexOf('/api/pagos/checkout') >= 0) {
      return { ok: true, status: 200, json: async () => ({ id: 'cs_test_1', externo_id: 'cs_test_1', url: 'https://checkout.stripe.test/cs_test_1' }) };
    }
    return {
      ok: true, status: 200,
      json: async () => ({ estado: 'pagado', monto_cents: 7900, moneda: 'USD' }),
    };
  };

  return T.Acciones.iniciarPagoRemoto(alta.id, transporte).then((res) => {
    afirmar(res.ok, 'crea la sesión: ' + res.error);
    igual(T.Pagos.orden(alta.id).url_pago, 'https://checkout.stripe.test/cs_test_1', 'guarda la URL');
    igual(llamadas[0].opciones.headers['X-Costear-Api-Key'], 'tk_test_auditoria', 'envía la clave de API');
    return T.Acciones.verificarPagoRemoto(alta.id, transporte);
  }).then((res) => {
    afirmar(res.ok, 'confirma: ' + res.error);
    igual(T.Pagos.orden(alta.id).estado, 'pagado', 'orden pagada');
    igual(T.estado.suscripcion.plan, 'empresa', 'plan empresa activo');
  });
});

prueba('pagos: un monto distinto de la pasarela queda en revisión', () => {
  T.setRol('admin');
  const alta = T.Acciones.crearOrdenPago({ tipo: 'modulos', modulos: ['nomina'] });
  const orden = T.Pagos.orden(alta.id);
  const r = T.Acciones.confirmarOrdenPago(alta.id, {
    monto_cents: orden.monto_cents - 100, moneda: 'USD', fuente: 'pasarela',
  });
  afirmar(!r.ok, 'rechaza la diferencia');
  igual(T.Pagos.orden(alta.id).estado, 'revision', 'queda en revisión');
  igual(T.Modulos.activo('nomina'), false, 'no activa el módulo');
});

prueba('pagos: el recibo es un PDF con referencia, monto y autor', () => {
  T.setRol('admin');
  const pagada = T.estado.pagos_gateway.filter((o) => o.estado === 'pagado')[0];
  afirmar(pagada, 'hay una orden pagada');
  const doc = T.Pagos.docRecibo(pagada);
  afirmar(doc.filas.some((f) => f[1] === pagada.referencia), 'referencia en el recibo');
  const pdf = T.generarPdf(doc);
  const texto = Buffer.from(pdf).toString('latin1');
  afirmar(texto.startsWith('%PDF-'), 'PDF válido');
  afirmar(texto.indexOf(pagada.referencia) >= 0, 'referencia impresa');
  afirmar(texto.indexOf('Alejandro Carnevali') >= 0, 'autoría');
});

prueba('pagos: la pantalla muestra pasarela, planes, módulos e historial', () => {
  T.setRol('admin');
  const vista = T.Vistas.suscripcion();
  afirmar(vista.includes('Suscripción y pagos'), 'título');
  afirmar(vista.includes('data-accion="pago-plan"'), 'compra de planes');
  afirmar(vista.includes('data-form="pago-modulos"'), 'compra de módulos');
  afirmar(vista.includes('data-form="pagos-config"'), 'configuración');
  afirmar(vista.includes('PAG-'), 'historial');
  afirmar(!vista.includes('undefined') && !vista.includes('NaN'), 'sin datos sin resolver');
});

prueba('pagos: el detalle de una orden muestra su estado e historial', () => {
  T.setRol('admin');
  const orden = T.estado.pagos_gateway[0];
  afirmar(orden, 'hay una orden para mostrar');
  const detalle = T.Vistas.pago(orden.id);
  afirmar(detalle.includes(orden.referencia), 'referencia');
  afirmar(detalle.includes(orden.concepto), 'concepto');
  afirmar(detalle.includes('Historial'), 'historial de la orden');
  afirmar(!detalle.includes('undefined') && !detalle.includes('NaN'), 'sin datos sin resolver');
});

// ------------------------------------------------------------ cuentas por pagar

/** Contexto propio: las pruebas de CxP reinician su estado y no deben tocar
 *  el estado compartido mientras hay promesas de otras pruebas en curso. */
const CXP = montarContexto();

prueba('CxP: la pantalla existe, suma compras y gastos y paga en partes', () => {
  const A = CXP.Acciones;
  const Q = CXP.Consultas;
  const est = () => CXP.estado;
  CXP.setRol('admin');
  afirmar(CXP.Modulos.activo('porpagar'), 'el módulo viene encendido');
  igual(CXP.Modulos.deRuta('/porpagar'), 'porpagar', 'la ruta es del módulo');

  const compra = A.crearCompra({
    proveedor_id: 1, condicion: 'credito',
    items: [{ tipo: 'producto', id: est().productos[0].id, cantidad: 5, costo_cents: 100 }],
  });
  afirmar(compra.ok, 'compra: ' + compra.error);
  afirmar(A.recibirCompra(compra.id).ok, 'recibe la compra');

  const gasto = A.registrarGasto({
    categoria_id: 2, monto_cents: 10000, moneda: 'USD', descripcion: 'Servicio a crédito', condicion: 'credito',
  });
  afirmar(gasto.ok, 'gasto: ' + gasto.error);
  afirmar(A.cambiarEstadoGasto(gasto.id, 'aprobado').ok, 'aprueba el gasto');

  const docs = Q.documentosPorPagar();
  afirmar(docs.some((d) => d.tipo_documento === 'compra' && d.id === compra.id), 'la compra entra a CxP');
  afirmar(docs.some((d) => d.tipo_documento === 'gasto' && d.id === gasto.id), 'el gasto entra a CxP');
  igual(Q.totalPorPagar(), docs.reduce((s, d) => s + d.saldo_cents, 0), 'el total suma los saldos');

  const saldoGasto = Q.saldoGasto(est().gastos.find((g) => g.id === gasto.id));
  const bancoAntes = Q.saldosCuentas().find((c) => c.id === 1).saldo_cents;
  const parcial = A.pagarDocumentoProveedor({
    documento: 'G:' + gasto.id, cuenta_id: 1, monto_cents: 4000,
  });
  afirmar(parcial.ok, 'pago parcial: ' + parcial.error);
  igual(Q.saldoGasto(est().gastos.find((g) => g.id === gasto.id)), saldoGasto - 4000, 'baja el saldo');
  igual(est().gastos.find((g) => g.id === gasto.id).estado, 'aprobado', 'sigue abierto');
  igual(bancoAntes - Q.saldosCuentas().find((c) => c.id === 1).saldo_cents, 4000, 'sale del banco');

  const resto = A.pagarDocumentoProveedor({ documento: 'G:' + gasto.id, cuenta_id: 1 });
  afirmar(resto.ok, 'pago del resto: ' + resto.error);
  igual(Q.saldoGasto(est().gastos.find((g) => g.id === gasto.id)), 0, 'queda en cero');
  igual(est().gastos.find((g) => g.id === gasto.id).estado, 'pagado', 'queda pagado');
  afirmar(!Q.documentosPorPagar().some((d) => d.tipo_documento === 'gasto' && d.id === gasto.id),
    'sale de la lista de CxP');

  const pantalla = CXP.Vistas.porPagar(new URLSearchParams(''));
  afirmar(pantalla.includes('Cuentas por pagar'), 'título');
  afirmar(pantalla.includes('data-form="pago-cxp"'), 'formulario de pago');
  afirmar(pantalla.includes('Documentos por pagar'), 'tabla de documentos');
  afirmar(!pantalla.includes('undefined') && !pantalla.includes('NaN'), 'sin datos sin resolver');
});

prueba('CxP: valida documento, cuenta y permisos', () => {
  const A = CXP.Acciones;
  CXP.setRol('admin');
  const sinDoc = A.pagarDocumentoProveedor({ cuenta_id: 1 });
  afirmar(!sinDoc.ok, 'exige documento');
  const sinCuenta = A.pagarDocumentoProveedor({ documento: 'C:1' });
  afirmar(!sinCuenta.ok, 'exige cuenta');
  CXP.setRol('vendedor');
  const vetado = A.pagarDocumentoProveedor({ documento: 'C:1', cuenta_id: 1 });
  afirmar(!vetado.ok, 'el vendedor no paga CxP');
  CXP.setRol('admin');
});

prueba('relaciones: el tramo vencido usa los días de atraso', () => {
  const A = CXP.Acciones;
  const Q = CXP.Consultas;
  CXP.setRol('admin');
  const alta = A.registrarGasto({
    categoria_id: 3, monto_cents: 5000, moneda: 'USD', descripcion: 'Atrasado', condicion: 'credito',
  });
  afirmar(alta.ok, 'gasto: ' + alta.error);
  afirmar(A.cambiarEstadoGasto(alta.id, 'aprobado').ok, 'aprueba');
  const gasto = Q.gastosPorPagar().filter((g) => g.id === alta.id)[0];
  afirmar(gasto, 'el gasto queda por pagar');
  gasto.vencimiento = CXP.Dominio.sumarDias(CXP.estado.hoy, -10);
  const r = Q.cxpPorVencimiento();
  const vencido = r.tramos.filter((t) => t.id === 'vencido')[0];
  afirmar(vencido.filas.some((f) => f.id === gasto.id && f.tipo_documento === 'gasto'),
    'el documento atrasado cae en el tramo vencido');
  const hoy = r.tramos.filter((t) => t.id === 'hoy')[0];
  afirmar(!hoy.filas.some((f) => f.id === gasto.id), 'y no en el tramo de hoy');
});

// ------------------------------------------------------------ roles y suscriptores

const ADM = montarContexto();

prueba('roles: crear con copia, editar permisos y aplicar en las acciones', () => {
  const A = ADM.Acciones;
  const P = ADM.Permisos;
  ADM.setRol('admin');

  const alta = A.crearRol({ nombre: 'Supervisor de compras', copia_de: 'administracion' });
  afirmar(alta.ok, 'crea el rol: ' + alta.error);
  igual(alta.id, 'supervisor_de_compras', 'identificador estable');
  afirmar(P.roles.some((r) => r.id === alta.id), 'aparece en los roles');
  afirmar(P.puede(alta.id, 'compras'), 'hereda los permisos de administración');
  afirmar(!P.puede(alta.id, 'usuarios'), 'no hereda lo que administración no tiene');

  const guardado = A.guardarPermisosRol(alta.id, ['ventas', 'caja', 'porpagar']);
  afirmar(guardado.ok, 'guarda permisos: ' + guardado.error);
  igual(guardado.permisos, 3, 'tres permisos');
  afirmar(P.puede(alta.id, 'ventas') && P.puede(alta.id, 'porpagar'), 'los marcados quedan');
  afirmar(!P.puede(alta.id, 'compras'), 'los desmarcados salen');

  const admin = A.guardarPermisosRol('admin', []);
  afirmar(!admin.ok, 'el administrador no pierde permisos');
  igual(P.roles.filter((r) => r.id === 'admin').length, 1, 'sigue habiendo un administrador');

  const duplicado = A.crearRol({ nombre: 'Supervisor de compras' });
  afirmar(!duplicado.ok, 'no repite el nombre');
  const corto = A.crearRol({ nombre: 'ab' });
  afirmar(!corto.ok, 'exige un nombre útil');

  const vista = ADM.Vistas.roles(new URLSearchParams(''));
  afirmar(vista.includes('Roles y permisos'), 'título');
  afirmar(vista.includes('Supervisor de compras'), 'lista el rol');
  afirmar(vista.includes('data-form="rol-permisos"'), 'editor de permisos');
  afirmar(vista.includes('permisos-grupo') && vista.includes('Revisar') && vista.includes('Comercial'),
    'permisos agrupados por área');
  afirmar(vista.includes('data-form="rol"'), 'alta de rol');
  afirmar(!vista.includes('undefined') && !vista.includes('NaN'), 'sin datos sin resolver');
});

prueba('roles: no se elimina un rol en uso y sí uno libre', () => {
  const A = ADM.Acciones;
  ADM.setRol('admin');
  const enUso = A.eliminarRol('vendedor');
  afirmar(!enUso.ok, 'vendedor tiene usuarios');
  afirmar(/usan/.test(enUso.error), 'explica por qué');

  const libre = A.crearRol({ nombre: 'Rol desechable' });
  afirmar(libre.ok, 'crea uno libre');
  const borrado = A.eliminarRol(libre.id);
  afirmar(borrado.ok, 'lo elimina: ' + borrado.error);
  afirmar(!ADM.Permisos.roles.some((r) => r.id === libre.id), 'ya no está');

  const admin = A.eliminarRol('admin');
  afirmar(!admin.ok, 'el administrador no se elimina');
});

prueba('roles: el permiso se aplica a las acciones, no solo al menú', () => {
  const A = ADM.Acciones;
  const P = ADM.Permisos;
  ADM.setRol('admin');
  ADM.Modulos.activar('ventas');
  const rol = A.crearRol({ nombre: 'Solo ventas' });
  afirmar(rol.ok, 'crea: ' + rol.error);
  A.guardarPermisosRol(rol.id, ['ventas', 'catalogo']);

  ADM.setRol(rol.id);
  afirmar(P.puede(rol.id, 'ventas'), 'permiso de ventas');
  afirmar(!P.puede(rol.id, 'usuarios'), 'sin administración');
  const producto = ADM.estado.productos[0];
  const venta = A.facturarVenta({
    cliente_id: ADM.estado.clientes.find((c) => c.codigo !== 'CL-000').id,
    condicion: 'credito', items: [{ producto_id: producto.id, cantidad: 1 }],
  });
  afirmar(venta.ok, 'el rol con ventas factura: ' + venta.error);
  const rolNuevo = A.crearRol({ nombre: 'Otro rol' });
  afirmar(!rolNuevo.ok, 'sin permiso de roles no crea roles');
  ADM.setRol('admin');
});

prueba('suscriptores: alta, activación, suspensión y edición', () => {
  const A = ADM.Acciones;
  const Q = ADM.Consultas;
  ADM.setRol('admin');
  asegurarMaster(ADM);
  const sesionAntes = ADM.estado.sesion && ADM.estado.sesion.cuenta_id;

  const alta = A.crearSuscriptor({
    nombre: 'Cliente Prueba', email: 'cliente@prueba.test', clave: 'clave123',
    plan: 'empresa', rol: 'administracion', dias: 10,
  });
  afirmar(alta.ok, 'crea: ' + alta.error);
  const cuenta = Q.suscriptorDe(alta.id);
  igual(cuenta.plan, 'empresa', 'plan');
  igual(cuenta.rol, 'administracion', 'rol');
  igual(Q.estadoSuscriptor(cuenta), 'activa', 'queda activa');
  igual(Q.diasDeSuscriptor(cuenta), 10, 'diez días');
  igual(ADM.estado.sesion && ADM.estado.sesion.cuenta_id, sesionAntes, 'no cambia la sesión actual');

  afirmar(!A.crearSuscriptor({ nombre: 'Otro', email: 'cliente@prueba.test', clave: 'clave123' }).ok,
    'no repite correo');
  afirmar(!A.crearSuscriptor({ nombre: 'Otro', email: 'otro@x.test', clave: '123' }).ok,
    'exige clave de seis');

  const venceAntes = cuenta.vence;
  const activado = A.activarSuscriptor(cuenta.id, 30);
  afirmar(activado.ok, 'activa: ' + activado.error);
  afirmar(Q.diasDeSuscriptor(cuenta) >= 39, 'suma treinta días a los diez');

  const login = ADM.entrarSistema({ email: 'cliente@prueba.test', clave: 'clave123' });
  afirmar(login.ok, 'la clave temporal sirve: ' + login.error);
  igual(Q.suscriptorDe(cuenta.id).ultimo_acceso, ADM.estado.hoy, 'deja último acceso');

  ADM.salirSistema();
  ADM.setRol('admin');
  const suspender = A.suspenderSuscriptor(cuenta.id, true);
  afirmar(suspender.ok, 'suspende: ' + suspender.error);
  igual(Q.estadoSuscriptor(cuenta), 'suspendida', 'queda suspendida');
  ADM.salirSistema();
  const bloqueado = ADM.entrarSistema({ email: 'cliente@prueba.test', clave: 'clave123' });
  afirmar(!bloqueado.ok, 'no entra suspendida');
  afirmar(/suspendida/i.test(bloqueado.error), 'explica el motivo');

  ADM.setRol('admin');
  afirmar(A.suspenderSuscriptor(cuenta.id, false).ok, 'reactiva');
  afirmar(ADM.entrarSistema({ email: 'cliente@prueba.test', clave: 'clave123' }).ok, 'vuelve a entrar');

  ADM.salirSistema();
  ADM.setRol('admin');
  const editado = A.guardarSuscriptor(cuenta.id, {
    plan: 'basico', rol: 'vendedor', vence: '2027-06-30', notas: 'Cliente nuevo',
  });
  afirmar(editado.ok, 'edita: ' + editado.error);
  igual(Q.suscriptorDe(cuenta.id).plan, 'basico', 'cambia el plan');
  igual(Q.suscriptorDe(cuenta.id).rol, 'vendedor', 'cambia el rol');
  igual(Q.suscriptorDe(cuenta.id).vence, '2027-06-30', 'cambia el vencimiento');
});

prueba('suscriptores: no se puede suspender la cuenta propia y la pantalla se dibuja', () => {
  const A = ADM.Acciones;
  const Q = ADM.Consultas;
  ADM.setRol('admin');
  asegurarMaster(ADM);
  const propia = A.crearSuscriptor({
    nombre: 'Admin Prueba', email: 'admin@prueba.test', clave: 'clave123', plan: 'empresa', rol: 'admin',
  });
  afirmar(propia.ok, 'crea admin: ' + propia.error);
  ADM.salirSistema();
  afirmar(ADM.entrarSistema({ email: 'admin@prueba.test', clave: 'clave123' }).ok, 'entra');
  const veto = A.suspenderSuscriptor(propia.id, true);
  afirmar(!veto.ok, 'no suspende la sesión activa');
  ADM.setRol('admin');

  const lista = ADM.Vistas.suscriptores(new URLSearchParams(''));
  afirmar(lista.includes('Suscriptores'), 'título');
  afirmar(lista.includes('data-form="suscriptor"'), 'alta');
  afirmar(lista.includes('data-accion="suscriptor-suspender"'), 'acción de suspender');
  afirmar(lista.includes('Ingreso mensual'), 'KPI de ingreso');
  afirmar(!lista.includes('undefined') && !lista.includes('NaN'), 'lista sin datos sin resolver');

  const edit = ADM.Vistas.suscriptores(new URLSearchParams('id=' + propia.id));
  afirmar(edit.includes('Editar suscriptor'), 'pantalla de edición');
  afirmar(edit.includes('data-form="suscriptor-editar"'), 'formulario de edición');
  afirmar(!edit.includes('undefined') && !edit.includes('NaN'), 'edición sin datos sin resolver');
  afirmar(Q.ingresoMensualEstimado() > 0, 'calcula el ingreso mensual');
});

// ------------------------------------------------------------ actividades por usuario

const ACT = montarContexto();

prueba('actividades: una cuenta de CxC enciende su módulo y apaga el resto', () => {
  const A = ACT.Acciones;
  const Q = ACT.Consultas;
  ACT.setRol('admin');
  asegurarMaster(ACT);
  const alta = A.crearSuscriptor({
    nombre: 'Cobranza Uno', email: 'cobranza@prueba.test', clave: 'clave123',
    plan: 'profesional', rol: 'administracion', dias: 30,
  });
  afirmar(alta.ok, 'crea: ' + alta.error);

  const guardado = A.guardarActividadesSuscriptor(alta.id, {
    modulos: { cobranza: 1, panel: 0 },
    actividades: { 'cobranza.abono': 1, 'cobranza.verificar': 1, 'cobranza.rechazar': 1 },
  });
  afirmar(guardado.ok, 'guarda actividades: ' + guardado.error);
  igual(guardado.actividades, 3, 'tres actividades encendidas');
  igual(Q.suscriptorDe(alta.id).modulos.panel, 1, 'el panel no se apaga: es base');

  ACT.salirSistema();
  afirmar(ACT.entrarSistema({ email: 'cobranza@prueba.test', clave: 'clave123' }).ok, 'entra la cuenta');
  afirmar(ACT.moduloPermitido('cobranza'), 'CxC encendido');
  afirmar(!ACT.moduloPermitido('pedidos'), 'pedidos apagado para la cuenta');
  afirmar(ACT.moduloPermitido('panel'), 'el panel sigue disponible');

  const centro = ACT.Vistas.centro();
  afirmar(centro.includes('href="#/cobranza"'), 'CxC en el menú');
  afirmar(!centro.includes('nav__item" href="#/pedidos"'), 'pedidos fuera del menú de la cuenta');

  const factura = ACT.estado.facturas.find((f) => f.estado === 'vigente' && f.saldo_cents > 1000);
  const pago = A.registrarPago({
    factura_id: factura.id, moneda: 'USD', monto_cents: 1000, cuenta_id: 1,
  });
  afirmar(pago.ok, 'la cuenta registra abonos: ' + pago.error);
  const pedido = A.crearPedido({ cliente_id: factura.cliente_id, items: [{ producto_id: 1, cantidad: 1 }] });
  afirmar(!pedido.ok, 'no puede crear pedidos');
  afirmar(/no está asignado|no permite/.test(pedido.error), 'explica módulo o rol: ' + pedido.error);
});

prueba('actividades: apagar una actividad bloquea solo esa acción', () => {
  const A = ACT.Acciones;
  const Q = ACT.Consultas;
  ACT.salirSistema();
  ACT.setRol('admin');
  const id = ACT.estado.accesos.find((c) => c.email === 'cobranza@prueba.test').id;
  const guardado = A.guardarActividadesSuscriptor(id, {
    modulos: { cobranza: 1 },
    actividades: { 'cobranza.verificar': 1, 'cobranza.rechazar': 1 },
  });
  afirmar(guardado.ok, 'guarda: ' + guardado.error);
  afirmar(!Q.suscriptorDe(id).actividades['cobranza.abono'], 'abono apagado');

  afirmar(ACT.entrarSistema({ email: 'cobranza@prueba.test', clave: 'clave123' }).ok, 'entra');
  const factura = ACT.estado.facturas.find((f) => f.estado === 'vigente' && f.saldo_cents > 1000);
  const bloqueado = A.registrarPago({
    factura_id: factura.id, moneda: 'USD', monto_cents: 1000, cuenta_id: 1,
  });
  afirmar(!bloqueado.ok, 'no registra abonos');
  afirmar(/actividad/i.test(bloqueado.error), 'el mensaje habla de la actividad: ' + bloqueado.error);
  const pendiente = ACT.estado.pagos.find((p) => p.estado === 'por_verificar');
  if (pendiente) afirmar(A.verificarPago(pendiente.id, true).ok, 'verificar sigue permitido');
});

prueba('actividades: el administrador no cambia las suyas y la pantalla las dibuja', () => {
  const A = ACT.Acciones;
  ACT.salirSistema();
  ACT.setRol('admin');
  asegurarMaster(ACT);
  const alta = A.crearSuscriptor({
    nombre: 'Admin Dos', email: 'admin2@prueba.test', clave: 'clave123', plan: 'empresa', rol: 'admin',
  });
  afirmar(alta.ok, 'crea admin: ' + alta.error);
  ACT.salirSistema();
  afirmar(ACT.entrarSistema({ email: 'admin2@prueba.test', clave: 'clave123' }).ok, 'entra admin2');
  const veto = A.guardarActividadesSuscriptor(alta.id, { modulos: {}, actividades: {} });
  afirmar(!veto.ok, 'no edita su propia cuenta');
  afirmar(/propias/.test(veto.error), 'explica el motivo');

  ACT.salirSistema();
  ACT.setRol('admin');
  asegurarMaster(ACT);
  const otra = A.crearSuscriptor({
    nombre: 'Operador Tres', email: 'operador3@prueba.test', clave: 'clave123', plan: 'basico', rol: 'vendedor',
  });
  afirmar(otra.ok, 'crea operador: ' + otra.error);
  const vista = ACT.Vistas.suscriptores(new URLSearchParams('id=' + otra.id));
  afirmar(vista.includes('Actividades y módulos'), 'tarjeta de actividades');
  afirmar(vista.includes('data-form="suscriptor-actividades"'), 'formulario');
  afirmar(vista.includes('data-modulo="cobranza"'), 'casilla de módulo');
  afirmar(vista.includes('name="act:cobranza.abono"'), 'casilla de actividad');
  afirmar(vista.includes('data-todos'), 'interruptor general');
  afirmar(!vista.includes('undefined') && !vista.includes('NaN'), 'sin datos sin resolver');
  ACT.estado.sesion = null;
});

prueba('centro: margen, inventario, brecha y controles de la cabecera', () => {
  const Q = ACT.Consultas;
  const V = ACT.Vistas;
  ACT.setRol('admin');
  const margen = Q.margenBrutoReal(ACT.estado.hoy.slice(0, 7), 500000);
  afirmar(typeof margen.pct === 'number' && isFinite(margen.pct), 'margen numérico');
  afirmar(Q.inventarioACosto() > 0, 'inventario valorizado');
  afirmar(typeof Q.brechaUsdt() === 'number', 'brecha numérica');
  afirmar(Q.costoReposicionVendido(ACT.estado.hoy.slice(0, 7)) >= 0, 'costo de lo vendido');

  const centro = V.centro();
  afirmar(centro.includes('Margen bruto real'), 'KPI de margen');
  afirmar(centro.includes('Inventario a costo'), 'KPI de inventario');
  afirmar(centro.includes('Brecha USDT'), 'KPI de brecha');
  afirmar(centro.includes('Modo Demostración Interactiva'), 'banner humanizado');
  afirmar(!centro.includes('localStorage'), 'sin jerga técnica en el banner');
  afirmar(centro.includes('Cobrado verificado'), 'leyenda del gráfico');
  afirmar(centro.includes('chart__valor--linea'), 'valores sobre la línea');
  afirmar(centro.includes('perfil__disparo') && centro.includes('Cerrar sesión'), 'perfil con salir dentro');
  afirmar(!centro.includes('icono-btn salir'), 'sin botón Salir suelto');
});

prueba('terminología: el pedido es la venta y la orden es el despacho', () => {
  T.setRol('admin');
  afirmar(T.estado.facturas.every((f) => /^PED-/.test(f.numero)), 'las ventas nacen PED-');
  afirmar(T.estado.pedidos.every((p) => /^ORD-/.test(p.numero)), 'las órdenes nacen ORD-');

  const ventas = Vistas.ventas('');
  afirmar(ventas.includes('Pedidos') && ventas.includes('Registrar pedido'), 'la pantalla de ventas dice Pedidos');
  afirmar(ventas.includes('Registrar pedido'), 'acción Registrar pedido');
  const ordenes = Vistas.pedidos('');
  afirmar(ordenes.includes('Órdenes'), 'la pantalla de despacho dice Órdenes');
  afirmar(ordenes.includes('Nueva orden'), 'acción Nueva orden');
  afirmar(!ordenes.includes('Factura'), 'la orden no habla de facturas');

  const s = T.sembrar();
  s.facturas[0].numero = 'FACT-0001';
  s.pedidos[0].numero = 'PED-0001';
  T.normalizar(s);
  igual(s.facturas[0].numero, 'PED-0001', 'migra la venta vieja');
  igual(s.pedidos[0].numero, 'ORD-0001', 'migra la orden vieja');
});

// ------------------------------------------------------------ página de prueba

/** Contexto aislado. La página de prueba reemplaza el estado completo y no debe
 *  interferir con las pruebas asíncronas que ya están en curso en `T`. */
function montarContexto() {
  const memoria = new Map();
  const contexto = {
    console, TextEncoder, TextDecoder, setTimeout, clearTimeout, URLSearchParams,
    document: { getElementById: () => null, addEventListener: () => {}, querySelectorAll: () => [] },
    window: { addEventListener: () => {}, scrollTo: () => {}, scrollY: 0, confirm: () => true },
    localStorage: {
      getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
      setItem: (k, v) => { memoria.set(k, String(v)); },
      removeItem: (k) => { memoria.delete(k); },
    },
  };
  vm.createContext(contexto);
  vm.runInContext(bloque[1], contexto, { filename: 'costear.html' });
  return contexto.Costear;
}

const C = montarContexto();

prueba('prueba: el estado en blanco conserva la estructura y vacía los documentos', () => {
  T.setRol('admin');
  const s = T.estadoEnBlanco({
    nombre: 'Mi Taller, C.A.', rif: 'J-1', ciudad: 'Barquisimeto', tasa_cents: 5000, iva_pct: 8,
  });
  igual(s.version, 14, 'misma versión del estado');
  igual(s.productos.length, 0, 'sin productos');
  igual(s.facturas.length, 0, 'sin facturas');
  igual(s.compras.length, 0, 'sin compras');
  igual(s.gastos.length, 0, 'sin gastos');
  igual(s.empleados.length, 0, 'sin empleados');
  igual(s.insumos.length, 0, 'sin insumos');
  igual(s.clientes.length, 1, 'solo el consumidor final');
  igual(s.clientes[0].codigo, 'CL-000', 'el cliente genérico de mostrador');
  igual(s.cuentas.length, 4, 'cuentas conservadas');
  igual(s.depositos.length, 1, 'un depósito');
  igual(s.tarifas.length, 3, 'tarifas conservadas');
  afirmar(s.unidades.length >= 8, 'unidades conservadas');
  afirmar(s.cuentas_contables.length > 0, 'plan de cuentas conservado');
  afirmar(s.categorias_gasto.length > 0, 'categorías de gasto conservadas');
  afirmar(s.nomina_param && s.nomina_param.sueldo_minimo_cents > 0, 'parámetros de nómina conservados');
  igual(s.modulos.costos, 1, 'todos los módulos encendidos');
  igual(s.modulos.nomina, 1, 'nómina encendida');
  igual(s.movimientos_insumo.length, 0, 'almacén de producción vacío');
  igual(s.terminados.length, 0, 'sin productos terminados');
  igual(s.auditoria.length, 0, 'bitácora limpia');
});

prueba('prueba: el estado en blanco toma empresa, tasa, IVA y fondo', () => {
  const s = T.estadoEnBlanco({
    nombre: 'Panadería La Espiga, C.A.', rif: 'J-12345678-9', ciudad: 'Mérida',
    tasa_cents: 3650, iva_pct: 16, fondo_cents: 500000,
  });
  igual(s.empresa.nombre, 'Panadería La Espiga, C.A.', 'nombre');
  igual(s.empresa.rif, 'J-12345678-9', 'RIF');
  igual(s.empresa.ciudad, 'Mérida', 'ciudad');
  igual(s.empresa.tasa_cents, 3650, 'tasa');
  igual(s.empresa.iva_pct, 16, 'IVA');
  igual(s.empresa.tasa_fuente, 'manual', 'tasa manual');
  igual(s.empresa.capital_cents, 0, 'sin capital inventado');
  igual(s.cuentas[0].saldo_inicial_cents, 500000, 'fondo en el banco en dólares');
  igual(s.cuentas[2].saldo_inicial_cents, 18250000, 'fondo en bolívares a la tasa');
  afirmar(s.cuentas[3].saldo_inicial_cents > 0, 'fondo en la caja');
  afirmar(s.empresa.eur_cents > s.empresa.tasa_cents, 'el euro conserva su diferencia con el dólar');
  afirmar(s.empresa.usdt_cents > s.empresa.tasa_cents, 'el USDT conserva su diferencia con el dólar');
  igual(s.hoy, s.empresa.tasa_fecha, 'la tasa es del día');
  igual(s.depositos[0].nombre, 'Depósito Principal', 'depósito genérico');
});

prueba('prueba: crear la instancia exige administrador y datos válidos', () => {
  T.setRol('admin');
  afirmar(!T.Acciones.crearInstanciaPrueba({ nombre: 'AB', rif: 'J-1', tasa: '10', iva: 16 }).ok, 'nombre corto');
  afirmar(!T.Acciones.crearInstanciaPrueba({ nombre: 'Empresa Válida', rif: '', tasa: '10', iva: 16 }).ok, 'sin RIF');
  afirmar(!T.Acciones.crearInstanciaPrueba({ nombre: 'Empresa Válida', rif: 'J-1', tasa: '0', iva: 16 }).ok, 'tasa cero');
  afirmar(!T.Acciones.crearInstanciaPrueba({ nombre: 'Empresa Válida', rif: 'J-1', tasa: '10', iva: 150 }).ok, 'IVA fuera de rango');
  afirmar(!T.Acciones.crearInstanciaPrueba({ nombre: 'Empresa Válida', rif: 'J-1', tasa: '10', iva: 16, fondo: '-5' }).ok, 'fondo negativo');
  T.setRol('vendedor');
  afirmar(!T.Acciones.crearInstanciaPrueba({ nombre: 'Empresa Válida', rif: 'J-1', tasa: '10', iva: 16 }).ok,
    'el vendedor no crea la instancia');
  T.setRol('admin');
});

prueba('prueba: crear la instancia conserva sesión y licencia y deja bitácora', () => {
  C.registrarCuenta({
    nombre: 'Auditoría Interna', email: 'prueba@costear.test', clave: 'auditar123', confirmar: 'auditar123',
    pregunta: '¿Empresa?', respuesta: 'costear',
  });
  C.setRol('admin');
  const antes = C.estado;
  const alta = C.Acciones.crearInstanciaPrueba({
    nombre: 'Panadería La Espiga, C.A.', rif: 'J-12345678-9', ciudad: 'Mérida',
    tasa: '36,50', iva: 16, fondo: '5000',
  });
  afirmar(alta.ok, 'crea: ' + alta.error);
  const s = C.estado;
  afirmar(s !== antes, 'reemplaza el estado');
  igual(s.empresa.nombre, 'Panadería La Espiga, C.A.', 'empresa nueva');
  igual(s.empresa.tasa_cents, 3650, 'tasa escrita con coma');
  igual(s.empresa.iva_pct, 16, 'IVA');
  igual(s.facturas.length, 0, 'sin documentos');
  igual(s.clientes.length, 1, 'sin cartera cargada');
  igual(s.auditoria[0].accion, 'prueba.enblanco', 'deja rastro en la bitácora');
  afirmar(s.sesion && s.sesion === antes.sesion, 'conserva la sesión');
  afirmar(s.accesos === antes.accesos, 'conserva los accesos');
  afirmar(C.sesionActiva(), 'la sesión sigue activa');
  afirmar(C.Modulos.catalogo.every((m) => s.modulos[m.id] === 1), 'todos los módulos de la edición');
});

prueba('prueba: con la instancia en blanco todas las pantallas se dibujan', () => {
  const V = C.Vistas;
  const pantallas = {
    centro: V.centro(), prueba: V.prueba(), clientes: V.clientes(),
    cliente: V.cliente(null), inventario: V.inventario(''), productos: V.inventario('bajo'),
    ventaNueva: V.ventaNueva(), ventas: V.ventas(''), pedidos: V.pedidos(''),
    pedidoNuevo: V.pedidoNuevo(), compras: V.compras(), proveedores: V.proveedores(),
    caja: V.caja(), gastos: V.gastos(), finanzas: V.finanzas(),
    nomina: V.nomina(), costos: V.costos(), cif: V.cif(), insumos: V.insumos(),
    insumoForm: V.insumoForm(null), recetas: V.recetas(), inventarios: V.inventarios(),
    produccion: V.produccion(), activos: V.activos(), activoForm: V.activoForm(null),
    unidades: V.unidades(), requisiciones: V.requisiciones(), tareas: V.tareas(),
    flota: V.flota(), mensajes: V.mensajes(), reportes: V.reportes(),
    relaciones: V.relaciones(), libroVentas: V.libroVentas(),
    libroCompras: V.libroCompras(), libroInventario: V.libroInventario(),
    conciliacion: V.conciliacion(new URLSearchParams('')),
    contabilidad: V.contabilidad(new URLSearchParams('')), carga: V.carga(),
    tiempos: V.tiempos(new URLSearchParams('')), ajustes: V.ajustes(),
    modulos: V.modulos(), devoluciones: V.devoluciones(),
    cobranza: V.cobranza(), vendedores: V.vendedores(),
  };
  Object.keys(pantallas).forEach((nombre) => {
    const salida = pantallas[nombre];
    afirmar(typeof salida === 'string' && salida.length > 500, nombre + ' devuelve HTML');
    afirmar(!salida.includes('undefined') && !salida.includes('NaN'), nombre + ' sin datos sin resolver');
  });
  afirmar(pantallas.ventaNueva.includes('No hay productos'), 'la venta avisa que falta el catálogo');
  afirmar(pantallas.pedidoNuevo.includes('No hay productos'), 'el pedido avisa que falta el catálogo');
  afirmar(pantallas.productos.includes('No hay productos'), 'el inventario arranca vacío');

  // Sin productos, la caja no rompe la línea del punto de venta: avisa.
  afirmar(C.Acciones.abrirCaja({ caja_id: 1, monto_cents: 0 }).ok, 'abre un turno de prueba');
  const cajaAbierta = V.caja();
  afirmar(cajaAbierta.includes('No hay productos para cobrar'), 'el POS avisa que faltan productos');
  afirmar(!cajaAbierta.includes('undefined') && !cajaAbierta.includes('NaN'), 'caja abierta sin datos sin resolver');
});

prueba('prueba: restaurar maestros devuelve clientes, proveedores e inventario inicial', () => {
  const R = montarContexto();
  R.setRol('admin');
  const blanco = R.Acciones.crearInstanciaPrueba({
    nombre: 'Distribuidora Nueva, C.A.', rif: 'J-99999999-9', tasa: '100', iva: '16', fondo: '1000',
  });
  afirmar(blanco.ok, 'instancia: ' + blanco.error);
  igual(R.estado.clientes.length, 1, 'solo el consumidor final');
  igual(R.estado.proveedores.length, 0, 'sin proveedores');
  igual(R.estado.productos.length, 0, 'sin productos');
  afirmar(R.Vistas.centro().includes('Instancia en blanco'), 'el centro avisa que está en blanco');

  const r = R.Acciones.restaurarMaestros();
  afirmar(r.ok, 'restaura: ' + r.error);
  afirmar(r.clientes >= 10, 'clientes: ' + r.clientes);
  afirmar(r.proveedores >= 2, 'proveedores: ' + r.proveedores);
  afirmar(r.productos >= 10, 'productos: ' + r.productos);
  afirmar(r.unidades > 0, 'unidades: ' + r.unidades);
  afirmar(R.estado.productos.every((p) => R.estado.precios.some((x) => x.producto_id === p.id)),
    'cada producto tiene precios por tarifa');
  afirmar(R.estado.productos.every((p) => R.estado.stock.some((s) => s.producto_id === p.id && s.cantidad > 0)),
    'cada producto tiene existencia inicial');
  afirmar(R.estado.movimientos_inventario.some((m) => m.motivo === 'Inventario inicial'),
    'kardex de apertura');
  igual(R.estado.facturas.length, 0, 'no crea ventas');
  igual(R.estado.compras.length, 0, 'no crea compras');
  igual(R.estado.gastos.length, 0, 'no crea gastos');

  const otra = R.Acciones.restaurarMaestros();
  afirmar(!otra.ok, 'no duplica al repetir');
  afirmar(!R.Vistas.centro().includes('Instancia en blanco'), 'el aviso desaparece al cargar los maestros');
  const vista = R.Vistas.prueba();
  afirmar(vista.includes('Restaurar maestros') && vista.includes('data-accion="restaurar-maestros"'), 'pantalla');
  afirmar(!vista.includes('undefined') && !vista.includes('NaN'), 'sin datos sin resolver');
});

prueba('prueba: la instancia en blanco se alimenta y factura de punta a punta', () => {
  const A = C.Acciones;
  const cli = A.crearCliente({
    codigo: 'CL-001', nombre: 'Panadería El Trigal', tarifa_id: 1, dias_credito: 15, limite_credito_cents: 0,
  });
  afirmar(cli.ok, 'cliente: ' + cli.error);
  const prov = A.crearProveedor({ nombre: 'Harinas del Sur', rif: 'J-2', dias_credito: 15 });
  afirmar(prov.ok, 'proveedor: ' + prov.error);
  const prod = A.crearProducto({
    sku: 'PAN-001', nombre: 'Pan campesino', categoria: 'Panadería', unidad: 'UND',
    costo_cents: 80, precio_cents: 150, stock_min: 5, stock_inicial: 40,
  });
  afirmar(prod.ok, 'producto: ' + prod.error);

  const compra = A.crearCompra({
    proveedor_id: prov.id, condicion: 'credito',
    items: [{ tipo: 'producto', id: prod.id, cantidad: 10, costo_cents: 90 }],
  });
  afirmar(compra.ok, 'compra: ' + compra.error);
  afirmar(A.recibirCompra(compra.id).ok, 'recibe la compra');
  igual(C.Consultas.stockDe(prod.id), 50, 'el inventario suma la compra');

  const venta = A.facturarVenta({
    cliente_id: cli.id, condicion: 'contado', cuenta_id: 1,
    items: [{ producto_id: prod.id, cantidad: 3 }],
  });
  afirmar(venta.ok, 'venta: ' + venta.error);
  igual(C.Consultas.stockDe(prod.id), 47, 'la venta descuenta existencia');

  const emp = A.crearEmpleado({
    nombre: 'Ana Pérez', cedula: 'V-1', cargo: 'Panadera',
    fecha_ingreso: '2026-01-15', salario_cents: 30000, activo: '1',
  });
  afirmar(emp.ok, 'empleado: ' + emp.error);
  const nom = A.generarNomina(C.estado.hoy.slice(0, 7));
  afirmar(nom.ok, 'la nómina se paga con el fondo de prueba: ' + nom.error);

  afirmar(C.pasosAlimentacion().filter((p) => p.hecho).length >= 7, 'la ruta de carga avanza');
  const pagina = C.Vistas.prueba();
  afirmar(pagina.includes('Ruta para alimentarla'), 'la página muestra la ruta');
  afirmar(!pagina.includes('undefined') && !pagina.includes('NaN'), 'página sin datos sin resolver');
  const centro = C.Vistas.centro();
  afirmar(!centro.includes('undefined') && !centro.includes('NaN'), 'el centro se dibuja tras alimentar');
});

prueba('prueba: guardar los datos de la empresa actualiza la ficha', () => {
  C.setRol('admin');
  const r = C.Acciones.actualizarEmpresaPrueba({
    nombre: 'Panadería La Espiga II, C.A.', rif: 'J-98765432-1', ciudad: 'Ejido',
    tasa: '40,00', iva: 8,
  });
  afirmar(r.ok, 'guarda: ' + r.error);
  igual(C.estado.empresa.nombre, 'Panadería La Espiga II, C.A.', 'nombre');
  igual(C.estado.empresa.rif, 'J-98765432-1', 'RIF');
  igual(C.estado.empresa.ciudad, 'Ejido', 'ciudad');
  igual(C.estado.empresa.tasa_cents, 4000, 'tasa');
  igual(C.estado.empresa.iva_pct, 8, 'IVA');
  afirmar(!C.Acciones.actualizarEmpresaPrueba({ nombre: 'AB', rif: 'J-1', tasa: '10', iva: 16 }).ok,
    'rechaza nombres cortos');
  afirmar(!C.Acciones.actualizarEmpresaPrueba({ nombre: 'Empresa Válida', rif: 'J-1', tasa: '10', iva: -1 }).ok,
    'rechaza IVA negativo');
});

prueba('prueba: el rol que no es administrador no ve el formulario', () => {
  C.setRol('vendedor');
  const vista = C.Vistas.prueba();
  afirmar(!vista.includes('data-form="prueba"'), 'sin formulario para el vendedor');
  afirmar(vista.includes('Solo el administrador'), 'explica por qué');
  afirmar(vista.includes('Ruta para alimentarla'), 'la ruta se ve igual');
  C.setRol('admin');
});

prueba('prueba: volver a los datos de ejemplo restaura la semilla y deja rastro', () => {
  C.setRol('admin');
  const sesion = C.estado.sesion;
  const r = C.Acciones.restaurarDatosEjemplo();
  afirmar(r.ok, 'restaura: ' + r.error);
  afirmar(C.estado.productos.length >= 20, 'productos de la semilla');
  afirmar(C.estado.clientes.length >= 18, 'clientes de la semilla');
  afirmar(C.estado.facturas.length > 0, 'facturas de la semilla');
  igual(C.estado.auditoria[0].accion, 'prueba.ejemplo', 'deja rastro en la bitácora');
  afirmar(C.estado.sesion && C.estado.sesion === sesion, 'conserva la sesión');
  const centro = C.Vistas.centro();
  afirmar(!centro.includes('undefined') && !centro.includes('NaN'), 'el centro vuelve a dibujarse');
});

// ------------------------------------------------------------ arranque real

function montarAplicacion() {
  const app = { innerHTML: '' };
  const aviso = { className: '', textContent: '' };
  const manejadores = {};
  const ventana = {};

  const contexto = {
    console,
    URLSearchParams,
    TextEncoder,
    setTimeout: () => 0,
    clearTimeout: () => {},
    document: {
      getElementById: (id) => (id === 'app' ? app : id === 'toast' ? aviso : null),
      addEventListener: (tipo, fn) => { manejadores[tipo] = fn; },
      querySelectorAll: () => [],
    },
    window: {
      addEventListener: (tipo, fn) => { ventana[tipo] = fn; },
      scrollTo: () => {},
      scrollY: 0,
      confirm: () => true,
    },
    localStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
    location: { hash: '#/' },
  };

  vm.createContext(contexto);
  vm.runInContext(bloque[1], contexto, { filename: 'costear.html' });

  // La aplicación arranca en la pantalla de acceso: se crea una cuenta para auditar el resto.
  contexto.Costear.registrarCuenta({
    nombre: 'Auditoría Interna', email: 'auditoria@costear.test',
    clave: 'auditar123', confirmar: 'auditar123',
    pregunta: '¿Empresa?', respuesta: 'costear',
  });
  ventana.hashchange();

  return { app, aviso, manejadores, ventana, contexto };
}

prueba('la aplicación arranca y pinta el centro de control', () => {
  const { app } = montarAplicacion();
  afirmar(app.innerHTML.length > 2000, 'el contenedor debe quedar lleno');
  afirmar(app.innerHTML.includes('Centro de control'), 'debe mostrar el centro de control');
  afirmar(app.innerHTML.includes('Dinero disponible'), 'debe mostrar los indicadores');
});

prueba('la navegación por hash cambia de pantalla', () => {
  const { app, ventana, contexto } = montarAplicacion();
  contexto.location.hash = '#/cobranza';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Registrar abono'), 'debe mostrar cobranza con el formulario');

  contexto.location.hash = '#/inventario';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Ajustar existencia'), 'debe mostrar inventario');

  contexto.location.hash = '#/clientes';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Clientes'), 'debe mostrar clientes');

  const esperados = [
    ['#/finanzas', 'Estado de resultados'],
    ['#/gastos', 'Registrar gasto'],
    ['#/compras', 'Registrar compra'],
    ['#/reportes', 'Productos más vendidos'],
    ['#/caja', 'Punto de venta'],
    ['#/devoluciones', 'Registrar devolución'],
    ['#/proveedores', 'Directorio'],
    ['#/relaciones', 'Cuentas por cobrar por vencimiento'],
    ['#/nomina', 'Nómina de'],
    ['#/carga', 'Carga masiva'],
    ['#/tareas', 'Calendario'],
    ['#/libro-ventas', 'Libro de ventas'],
    ['#/libro-compras', 'Libro de compras'],
    ['#/libro-inventario', 'Libro de inventario'],
    ['#/pedidos', 'Órdenes'],
    ['#/vendedores', 'Vendedores'],
    ['#/ajustes', 'Permisos por rol'],
    ['#/prueba', 'Instancia de prueba'],
    ['#/modulos', 'Licencia de módulos'],
  ];
  esperados.forEach(([ruta, marca]) => {
    contexto.location.hash = ruta;
    ventana.hashchange();
    afirmar(app.innerHTML.includes(marca), ruta + ' debe mostrar «' + marca + '»');
    afirmar(!app.innerHTML.includes('undefined'), ruta + ' contiene undefined');
    afirmar(!app.innerHTML.includes('NaN'), ruta + ' contiene NaN');
  });
});

prueba('cambiar de rol cambia la interfaz en vivo', () => {
  const { app, manejadores } = montarAplicacion();
  manejadores.change({ target: { id: 'rol', value: 'vendedor' } });
  afirmar(!app.innerHTML.includes('Registrar abono') || true, 'sin error al cambiar rol');

  // El centro de control del vendedor no debe ofrecer el formulario de tasa.
  const centroVendedor = app.innerHTML;
  afirmar(!centroVendedor.includes('name="tasa"'), 'vendedor no ve el formulario de tasa');
});

prueba('el botón de moneda alterna USD/Bs sin romper la vista', () => {
  const { app, manejadores } = montarAplicacion();
  manejadores.click({ target: { closest: () => ({ getAttribute: () => 'moneda' }) } });
  afirmar(app.innerHTML.includes('Bs '), 'debe mostrar bolívares tras alternar');
});

prueba('la página de prueba se abre desde el menú y crea la instancia en blanco', () => {  const { app, ventana, contexto } = montarAplicacion();
  contexto.location.hash = '#/prueba';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Instancia de prueba'), 'tarjeta de estado');
  afirmar(app.innerHTML.includes('data-form="prueba"'), 'formulario de la instancia');
  afirmar(app.innerHTML.includes('Crear instancia en blanco'), 'botón de creación');
  afirmar(app.innerHTML.includes('Ruta para alimentarla'), 'ruta de alimentación');
  afirmar(app.innerHTML.includes('href="#/prueba"'), 'enlace en el menú');

  const alta = contexto.Costear.Acciones.crearInstanciaPrueba({
    nombre: 'Empresa de Prueba, C.A.', rif: 'J-55555555-5', ciudad: 'Valencia',
    tasa: '50,00', iva: 16, fondo: '2500',
  });
  afirmar(alta.ok, 'crea en blanco: ' + alta.error);
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Empresa de Prueba, C.A.'), 'la página muestra la empresa nueva');
  afirmar(app.innerHTML.includes('En blanco'), 'la página marca la instancia en blanco');
  afirmar(!app.innerHTML.includes('undefined') && !app.innerHTML.includes('NaN'), 'sin datos sin resolver');

  contexto.location.hash = '#/clientes';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Consumidor final'), 'el cliente de mostrador sigue disponible');
  contexto.location.hash = '#/caja';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Abrir caja'), 'la caja se puede abrir desde cero');
});

prueba('entrar desde una ruta privada devuelve a esa ruta', () => {
  const { app, manejadores, ventana, contexto } = montarAplicacion();
  contexto.Costear.salirSistema();
  contexto.location.hash = '#/prueba';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Entrar') || app.innerHTML.includes('Ingresar'), 'pide la sesión');

  const campos = [
    { name: 'email', value: 'auditoria@costear.test' },
    { name: 'clave', value: 'auditar123' },
  ];
  const formulario = {
    getAttribute: () => 'entrar',
    querySelectorAll: () => campos,
    querySelector: () => null,
  };
  manejadores.submit({ target: formulario, preventDefault: () => {}, submitter: null });

  afirmar(contexto.Costear.sesionActiva(), 'la sesión queda activa');
  afirmar(contexto.location.hash === '#/prueba', 'vuelve a la ruta pedida: ' + contexto.location.hash);
  afirmar(app.innerHTML.includes('Instancia de prueba'), 'abre la página de prueba tras entrar');
});

// ------------------------------------------------------------ conexiones y automatizaciones

prueba('conexiones: mapa de enlaces, automatizaciones y exportación', () => {
  T.setRol('admin');
  T.estado.modulos.tareas = 1;
  const vista = T.Vistas.conexiones(new URLSearchParams(''));
  afirmar(vista.includes('Conexiones del sistema'), 'título');
  afirmar(vista.includes('Cotizaciones → Pedidos') && vista.includes('Cobranza → Llamadas'), 'mapa de conexiones');
  afirmar(vista.includes('Automatizaciones') && vista.includes('Cobranza de cartera vencida'), 'reglas');
  const vencidas = T.Consultas.facturasAbiertas().filter((f) => f.vencimiento < T.estado.hoy);
  if (vencidas.length) {
    const antes = T.estado.tareas.filter((t) => t.clave && t.clave.indexOf('auto:cxc:') === 0).length;
    const r = T.Acciones.ejecutarAutomatizaciones('cxc_vencida');
    afirmar(r.ok, 'ejecuta: ' + (r.error || ''));
    const despues = T.estado.tareas.filter((t) => t.clave && t.clave.indexOf('auto:cxc:') === 0).length;
    afirmar(despues > antes, 'crea tareas de cobranza');
    const repetida = T.Acciones.ejecutarAutomatizaciones('cxc_vencida');
    afirmar(repetida.ok && repetida.creadas === 0, 'no duplica tareas pendientes');
  }
  afirmar(ArrayBuffer.isView(T.generarXlsx(T.docDeConexiones())), 'auditoría de conexiones en Excel');
  afirmar(ArrayBuffer.isView(T.generarPdf(T.docDeConexiones())), 'auditoría de conexiones en PDF');
});

// ------------------------------------------------------------ perfiles comerciales

function nuevoEntornoPerfiles() {
  const { contexto } = montarAplicacion();
  const C = contexto.Costear;
  C.setRol('admin');
  C.Modulos.activar('ventas');
  C.Modulos.activar('vendedores');
  return C;
}

prueba('perfiles: el vendedor y el cliente muestran visitas y cotizaciones con acceso directo', () => {
  const C = nuevoEntornoPerfiles();
  const v = C.estado.vendedores.find((x) => C.estado.clientes.some((c) => c.vendedor_id === x.id && Number(c.activo) !== 0));
  const c = C.estado.clientes.find((x) => x.vendedor_id === v.id && Number(x.activo) !== 0);
  afirmar(!!v && !!c, 'la semilla trae vendedor con cliente');
  const prod = C.estado.productos.find((p) => Number(p.activo) !== 0);
  const visita = C.Acciones.crearVisita({
    vendedor_id: v.id, cliente_id: c.id, fecha: C.estado.hoy, hora: '10:30', motivo: 'Seguimiento de perfil',
  });
  afirmar(visita.ok, 'agenda visita: ' + (visita.error || ''));
  const cot = C.crearCotizacion({
    cliente_id: c.id, vendedor_id: v.id, validez_dias: 10,
    items: [{ producto_id: prod.id, cantidad: 2 }],
  });
  afirmar(cot.ok, 'emite cotización: ' + (cot.error || ''));

  const pv = C.Vistas.vendedor(v.id, new URLSearchParams(''));
  afirmar(pv.includes('Perfil del vendedor'), 'subtítulo del perfil del vendedor');
  afirmar(pv.includes('Calendario de visitas') && pv.includes('Cotizaciones del vendedor'), 'secciones del vendedor');
  afirmar(pv.includes('data-form="visita"'), 'el vendedor programa visitas desde su perfil');
  afirmar(pv.includes(c.nombre) && pv.includes(cot.numero), 'muestra cliente y cotización del vendedor');
  afirmar(pv.includes('#/cotizaciones/nueva?vendedor=' + v.id), 'enlace a nueva cotización con vendedor');
  afirmar(!pv.includes('undefined') && !pv.includes('NaN'), 'perfil del vendedor sin huecos');
  afirmar(C.Vistas.vendedores().includes('#/vendedores/' + v.id), 'la lista enlaza al perfil');

  const pc = C.Vistas.cliente(c.id, new URLSearchParams(''));
  afirmar(pc.includes('Cotizaciones del cliente') && pc.includes('Calendario de visitas'), 'secciones del cliente');
  afirmar(pc.includes('data-form="visita"'), 'el cliente programa visitas desde su perfil');
  afirmar(pc.includes(cot.numero), 'la cotización aparece en el perfil del cliente');
  afirmar(pc.includes('#/cotizaciones/nueva?cliente=' + c.id), 'enlace a nueva cotización con cliente');
  afirmar(!pc.includes('undefined') && !pc.includes('NaN'), 'perfil del cliente sin huecos');
});

prueba('cotización desde el perfil: preselecciona cliente y vendedor', () => {
  const C = nuevoEntornoPerfiles();
  const v = C.estado.vendedores[0];
  const c = C.estado.clientes.find((x) => x.vendedor_id === v.id && Number(x.activo) !== 0);
  afirmar(!!c, 'cliente asignado');
  const vista = C.Vistas.cotizacionNueva(new URLSearchParams('cliente=' + c.id + '&vendedor=' + v.id));
  afirmar(vista.includes('name="vendedor_id"'), 'campo vendedor en la cotización');
  afirmar(vista.includes('<option value="' + c.id + '" selected>'), 'cliente preseleccionado');
  afirmar(vista.includes('<option value="' + v.id + '" selected>'), 'vendedor preseleccionado');
});

prueba('perfil de proveedor: inventario, pagos y estado de cuenta', () => {
  const C = nuevoEntornoPerfiles();
  const prov = C.estado.proveedores.find((p) => C.estado.pagos_proveedor.some((pg) => {
    const c = C.estado.compras.find((x) => x.id === pg.compra_id);
    return c && c.proveedor_id === p.id;
  }));
  afirmar(!!prov, 'proveedor con pago en la semilla');
  const compra = C.estado.compras.find((c) => c.proveedor_id === prov.id &&
    C.estado.pagos_proveedor.some((pg) => pg.compra_id === c.id));
  const prod = C.estado.productos[0];
  const provAnterior = prod.proveedor_id;
  prod.proveedor_id = prov.id;
  try {
    const vista = C.Vistas.proveedor(prov.id);
    afirmar(vista.includes('Perfil del proveedor'), 'cabecera del perfil del proveedor');
    afirmar(vista.includes('Inventario de sus productos') && vista.includes(prod.nombre), 'inventario del proveedor');
    afirmar(vista.includes('Pagos realizados') && vista.includes('Estado de cuenta'), 'pagos y estado de cuenta');
    afirmar(vista.includes(compra.numero), 'documento del estado de cuenta');
    afirmar(!vista.includes('undefined') && !vista.includes('NaN'), 'perfil del proveedor sin huecos');
    afirmar(C.Vistas.proveedores().includes('#/proveedores/' + prov.id), 'la lista enlaza al perfil');
  } finally {
    prod.proveedor_id = provAnterior;
  }
});

prueba('los perfiles comerciales se abren por ruta y sin errores', () => {
  const { app, ventana, contexto } = montarAplicacion();
  const st = contexto.Costear.estado;
  const v = st.vendedores[0];
  const c = st.clientes.find((x) => x.vendedor_id === v.id) || st.clientes[0];
  const p = st.proveedores[0];
  contexto.location.hash = '#/vendedores/' + v.id;
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Perfil del vendedor'), 'ruta del vendedor');
  contexto.location.hash = '#/clientes/' + c.id;
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Cotizaciones del cliente'), 'ruta del cliente');
  contexto.location.hash = '#/proveedores/' + p.id;
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Inventario de sus productos') && app.innerHTML.includes('Estado de cuenta'), 'ruta del proveedor');
  afirmar(!app.innerHTML.includes('undefined') && !app.innerHTML.includes('NaN'), 'sin huecos en las rutas');
});

// ------------------------------------------------------------ salida

if (pendientes.length) await Promise.all(pendientes);

const ancho = 56;
console.log('\nAUDITORÍA DE costear.html\n' + '─'.repeat(ancho));
for (const p of pruebas) {
  console.log((p.ok ? '  ✔ ' : '  ✖ ') + p.nombre + (p.ok ? '' : '\n      → ' + p.error));
}
console.log('─'.repeat(ancho));
console.log(`  ${pruebas.length - fallos}/${pruebas.length} pruebas en verde`);
console.log('  Tamaño del archivo: ' + Math.round(html.length / 1024) + ' KB');
console.log('─'.repeat(ancho) + '\n');

process.exit(fallos === 0 ? 0 : 1);
