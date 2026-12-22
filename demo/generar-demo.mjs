// Genera el estado de la demo guiada de Costear y su resumen.
// Ejecutar desde costear/:  node demo/generar-demo.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const aqui = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(aqui, '..');
const HTML = join(RAIZ, 'costear.html');

const html = readFileSync(HTML, 'utf8');
const bloque = /<script>([\s\S]*?)<\/script>/.exec(html);
if (!bloque) throw new Error('No se encontró el script de costear.html');

const memoria = new Map();
const sandbox = {
  console, TextEncoder, TextDecoder, setTimeout, clearTimeout,
  document: { getElementById: () => null, addEventListener: () => {}, querySelectorAll: () => [] },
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
const C = T.Consultas;
const A = T.Acciones;
const fallos = [];

function hacer(nombre, fn) {
  const r = fn();
  if (!r || !r.ok) {
    fallos.push(nombre + ': ' + ((r && r.error) || 'sin resultado'));
    console.error('✖ ' + nombre + ': ' + ((r && r.error) || 'sin resultado'));
    return null;
  }
  console.log('✔ ' + nombre);
  return r;
}

// Cuenta demo y licencia completa.
const reg = T.registrarCuenta({
  nombre: 'Demo Costear', email: 'demo@costear.test', clave: 'demo1234',
  confirmar: 'demo1234', pregunta: '¿Empresa?', respuesta: 'Costear',
});
if (!reg.ok) throw new Error('No se pudo crear la cuenta demo: ' + reg.error);
T.setRol('admin');
T.Modulos.catalogo.forEach(function (m) {
  try {
    if (!T.Modulos.activo(m.id)) T.Modulos.activar(m.id);
  } catch (e) { /* módulo no incluido en el perfil */ }
});
console.log('Módulos activos: ' + T.Modulos.activos().length);

const clave = T.estado.hoy.slice(0, 7);

// 1. Tiempos del mes. La nómina se deja sin generar a propósito: es la primera
// acción interactiva de la demo (Nómina → Generar nómina).
[[1, 160, 8, 4, 1], [2, 160, 4, 2, 0], [3, 150, 0, 6, 1]].forEach(function (f) {
  hacer('tiempo empleado ' + f[0], function () {
    return A.guardarTiempo({
      empleado_id: f[0], mes: clave, horas_normales: f[1],
      horas_extra: f[2], horas_nocturnas: f[3], dias_feriados: f[4],
      notas: 'Registro demo',
    });
  });
});
const nomina = null;

// 2. Compra mixta a crédito: producto + insumo.
const p3 = C.productoDe(3);
const compraMixta = hacer('compra mixta a crédito', function () {
  return A.crearCompra({
    proveedor_id: 1, condicion: 'credito',
    items: [
      { tipo: 'producto', id: p3.id, cantidad: 2, costo_cents: p3.costo_cents },
      { tipo: 'insumo', id: 4, cantidad: 5, costo_cents: 250 },
    ],
    notas: 'Compra demo: mercancía y aceite',
  });
});
if (compraMixta) hacer('recibir compra mixta', function () { return A.recibirCompra(compraMixta.id); });

// 3. Compra de contado de un insumo.
const compraContado = hacer('compra de contado', function () {
  return A.crearCompra({
    proveedor_id: 2, condicion: 'contado', cuenta_id: 1,
    items: [{ tipo: 'insumo', id: 1, cantidad: 2, costo_cents: 850 }],
    notas: 'Compra demo al contado',
  });
});
if (compraContado) hacer('recibir compra de contado', function () { return A.recibirCompra(compraContado.id); });

// 4. Gastos: uno a crédito y uno de contado.
const gastoCredito = hacer('gasto a crédito', function () {
  return A.registrarGasto({
    categoria_id: 5, proveedor_id: 3, monto_cents: 4500, moneda: 'USD',
    descripcion: 'Flete demo a crédito', condicion: 'credito',
  });
});
if (gastoCredito) hacer('aprobar gasto a crédito', function () { return A.cambiarEstadoGasto(gastoCredito.id, 'aprobado'); });

const gastoContado = hacer('gasto de contado', function () {
  return A.registrarGasto({
    categoria_id: 3, monto_cents: 2500, moneda: 'USD',
    descripcion: 'Servicio demo de contado', condicion: 'contado', cuenta_id: 1,
  });
});
if (gastoContado) {
  hacer('aprobar gasto de contado', function () { return A.cambiarEstadoGasto(gastoContado.id, 'aprobado'); });
  hacer('pagar gasto de contado', function () { return A.pagarGasto(gastoContado.id, 1); });
}

// 5. Producción: la semilla ya no trae recetas; se crean para la demo y se
// termina la orden en proceso.
[
  { producto_id: 6, rendimiento: 10, minutos: 30, merma: 1,
    items: [{ insumo_id: 1, cantidad_milesimas: 2500000 }, { insumo_id: 2, cantidad_milesimas: 10000 },
      { insumo_id: 3, cantidad_milesimas: 10000 }] },
  { producto_id: 11, rendimiento: 12, minutos: 45, merma: 1,
    items: [{ insumo_id: 4, cantidad_milesimas: 4000000 }, { insumo_id: 5, cantidad_milesimas: 600000 },
      { insumo_id: 6, cantidad_milesimas: 12000 }] },
  { producto_id: 13, rendimiento: 20, minutos: 20, merma: 0,
    items: [{ insumo_id: 7, cantidad_milesimas: 20000000 }, { insumo_id: 8, cantidad_milesimas: 20000 }] },
].forEach(function (r) {
  hacer('receta producto ' + r.producto_id, function () {
    return A.guardarReceta({
      producto_id: r.producto_id, rendimiento: r.rendimiento, minutos_mano_obra: r.minutos,
      tarifa_hora_cents: 600, cif_extra_cents: 0, merma_pct: r.merma, items: r.items,
    });
  });
});

hacer('terminar OP-0002', function () { return A.terminarProduccion(2); });
hacer('calidad OP-0002', function () {
  return A.registrarCalidadProduccion({ orden_id: 2, resultado: 'aprobado', notas: 'Lote demo conforme' });
});

// 6. Traslado de terminados a la venta.
const t13 = C.terminadoDeProducto(13);
if (t13) hacer('traslado de terminados', function () {
  return A.trasladarTerminado({ terminado_id: t13.id, cantidad: 20 });
});

// 7. Venta de contado + factura electrónica.
const ventaContado = hacer('venta de contado', function () {
  return A.facturarVenta({
    cliente_id: 1, condicion: 'contado', cuenta_id: 1,
    items: [{ producto_id: 13, cantidad: 2 }],
    notas: 'Venta demo de mostrador',
  });
});
if (ventaContado) hacer('factura electrónica', function () { return A.emitirFacturaElectronica(ventaContado.id); });

// 8. Venta a crédito y devolución de una unidad.
const ventaCredito = hacer('venta a crédito', function () {
  return A.facturarVenta({
    cliente_id: 2, condicion: 'credito',
    items: [{ producto_id: 1, cantidad: 3 }],
    notas: 'Venta demo a crédito',
  });
});
if (ventaCredito) hacer('devolución de venta a crédito', function () {
  return A.registrarDevolucion({
    tipo: 'venta', documento_id: ventaCredito.id,
    items: [{ producto_id: 1, cantidad: 1 }], motivo: 'Devolución demo',
  });
});

// 9. Devolución de compra de insumo.
if (compraMixta) hacer('devolución de compra de insumo', function () {
  return A.registrarDevolucion({
    tipo: 'compra', documento_id: compraMixta.id,
    items: [{ insumo_id: 4, cantidad: 2 }], motivo: 'Devolución demo a proveedor',
  });
});

// 10. Conciliación bancaria de los últimos movimientos.
const saldo = C.saldosCuentas().find(function (c) { return c.id === 1; }).saldo_cents;
const movs = T.estado.movimientos.filter(function (m) { return m.cuenta_id === 1; }).slice(-5).map(function (m) { return m.id; });
if (movs.length) hacer('conciliación bancaria', function () {
  return A.conciliarCuenta({ cuenta_id: 1, saldo_extracto_cents: saldo, movimiento_ids: movs });
});

const estado = JSON.parse(JSON.stringify(T.estado));
estado.demo = true;
memoria.set('costear.estado.v1', JSON.stringify(estado));
writeFileSync(join(aqui, 'estado-demo.json'), JSON.stringify(estado), 'utf8');

const libro = C.asientosAutomaticos();
const balance = C.balanceGeneral();
const resumen = {
  generado: new Date().toISOString(),
  cuenta: { email: 'demo@costear.test', clave: 'demo1234', nombre: 'Demo Costear' },
  empresa: T.estado.empresa.nombre,
  modulos_activos: T.Modulos.activos().length,
  productos: T.estado.productos.length,
  clientes: T.estado.clientes.length,
  proveedores: T.estado.proveedores.length,
  facturas: T.estado.facturas.length,
  compras: T.estado.compras.length,
  requisiciones: T.estado.requisiciones.length,
  ordenes_produccion: T.estado.producciones.length,
  terminados: T.estado.terminados.length,
  nominas: T.estado.nominas.length,
  tiempos: T.estado.registros_tiempo.length,
  conciliaciones: T.estado.conciliaciones.length,
  asientos: libro.asientos.length,
  balance: {
    activo: balance.totalActivo, pasivo: balance.totalPasivo,
    patrimonio: balance.patrimonio.total, cuadra: balance.cuadra,
  },
  nomina_demo: nomina ? nomina.costo : 0,
  compra_mixta: compraMixta ? 'OC-' + String(compraMixta.id).padStart(4, '0') : '',
  compra_contado: compraContado ? 'OC-' + String(compraContado.id).padStart(4, '0') : '',
  venta_contado: ventaContado ? 'FACT-' + String(ventaContado.id).padStart(4, '0') : '',
  venta_credito: ventaCredito ? 'FACT-' + String(ventaCredito.id).padStart(4, '0') : '',
};
writeFileSync(join(aqui, 'resumen.json'), JSON.stringify(resumen, null, 2), 'utf8');

console.log('\nDemo generada:');
console.log('  Cuenta: demo@costear.test / demo1234');
console.log('  Pedidos: ' + resumen.facturas + ' · Compras: ' + resumen.compras +
  ' · Producción: ' + resumen.ordenes_produccion + ' · Asientos: ' + resumen.asientos);
console.log('  Balance: activo ' + (resumen.balance.activo / 100).toFixed(2) +
  ' · pasivo ' + (resumen.balance.pasivo / 100).toFixed(2) +
  ' · patrimonio ' + (resumen.balance.patrimonio / 100).toFixed(2) +
  ' · cuadra: ' + (resumen.balance.cuadra ? 'sí' : 'no'));
if (fallos.length) {
  console.error('\nFallos en la demo:');
  fallos.forEach(function (f) { console.error(' - ' + f); });
  process.exit(1);
}
