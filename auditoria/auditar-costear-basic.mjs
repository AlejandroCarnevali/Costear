// Auditoría de la edición Basic (`costear-basic.html`).
//
// Comprueba dos cosas a la vez:
//   1. Que el archivo generado sea autónomo y arranque como aplicación.
//   2. Que la edición básica venda, compre y cobre sin Costos, Flota, Nómina
//      ni Vendedores, y que esos módulos estén realmente bloqueados.
//
// Ejecutar:  node auditoria/auditar-costear-basic.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const aqui = dirname(fileURLToPath(import.meta.url));
const RUTA = join(aqui, '..', 'costear-basic.html');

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
        (err) => { entrada.ok = false; entrada.error = err.message; fallos += 1; },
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
  console.error('No se encontró el bloque <script> en costear-basic.html');
  process.exit(2);
}

const memoria = new Map();
const sandbox = {
  console, TextEncoder, TextDecoder, setTimeout, clearTimeout,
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
vm.runInContext(bloque[1], sandbox, { filename: 'costear-basic.html' });

const T = sandbox.Costear;
if (!T) {
  console.error('El archivo no expuso globalThis.Costear; no se puede auditar.');
  process.exit(2);
}

const { Dominio, Consultas, Acciones, Vistas, Permisos, Modulos } = T;

// ------------------------------------------------------------ estructura

prueba('el archivo es autocontenido y de una sola pieza (tasas, pasarela, Telegram y empresa en línea)', () => {
  afirmar(/^<!doctype html>/i.test(html.trim()), 'debe empezar con doctype');
  afirmar(/<\/html>\s*$/.test(html), 'debe cerrar html');
  afirmar(!/<script[^>]+src=/i.test(html), 'sin scripts externos');
  afirmar(!/<link[^>]+href=["']https?:/i.test(html), 'sin hojas externas');
  const script = /<script>/g.test(html);
  afirmar(script, 'un script');
  const llamadas = (bloque[1].match(/fetch\s*\(/g) || []).length;
  igual(llamadas, 2, 'dos llamadas directas: tasas y la API de empresa en línea; la pasarela usa un transporte explícito');
  afirmar(/fetch\('\/api\/nube'/.test(bloque[1]), 'la empresa en línea usa la API /api/nube');
  const urls = bloque[1].match(/https?:\/\/[^\s'"`)]+/g) || [];
  const externas = urls.filter((u) => !/openxmlformats\.org|purl\.org|w3\.org|dolarapi\.com|127\.0\.0\.1|localhost|api\.telegram\.org/.test(u));
  afirmar(externas.length === 0, 'URLs no permitidas: ' + externas.slice(0, 3).join(', '));
});

prueba('el archivo se identifica como edición Basic', () => {
  afirmar(html.includes('<title>Costear Basic'), 'título propio');
  afirmar(html.includes('Software de gestión para empresas que venden, compran y cobran'), 'aviso del giro');
  afirmar(html.includes('herramientas/generar-basic.mjs'), 'aviso de archivo generado');
  afirmar(!html.includes('Distribuidora El Trigal'), 'no arrastra la empresa de la otra edición');
  afirmar(html.includes('Comercial Los Andes, C.A.'), 'empresa de la semilla');
});

prueba('el perfil declara la edición Basic', () => {
  igual(T.PERFIL.edicion, 'basic', 'edición');
  igual(T.PERFIL.producto, 'Costear Basic', 'producto');
  igual(T.PERFIL.giro, 'Comercio', 'giro');
  igual(T.estado.perfil, 'basic', 'perfil del estado');
  afirmar(T.PERFIL.bloqueados.length === 4, 'cuatro módulos bloqueados');
  afirmar(T.PERFIL.tagline.indexOf('cobre') >= 0, 'propuesta de valor de la edición');
});

// ------------------------------------------------------------ semilla

prueba('la semilla es de un comercio que compra y vende', () => {
  const e = T.estado;
  igual(e.version, 14, 'versión del estado');
  igual(e.empresa.nombre, 'Comercial Los Andes, C.A.', 'empresa');
  igual(e.tarifas.length, 2, 'dos niveles de precio');
  igual(e.tarifas[0].nombre, 'Detal', 'precio detal');
  igual(e.tarifas[1].nombre, 'Mayor', 'precio mayor');
  afirmar(!e.tarifas.some((t) => /distribuidor/i.test(t.nombre)), 'sin tarifa de distribuidor');
  igual(e.productos.length, 24, 'productos');
  igual(e.clientes.length, 17, '16 clientes + consumidor final');
  afirmar(e.clientes.some((c) => c.codigo === 'CL-000'), 'consumidor final');
  afirmar(e.productos.filter((p) => p.exento).length >= 2, 'productos exentos para probar el IVA');
});

prueba('la edición Basic no incluye Costos, Flota, Nómina ni Vendedores', () => {
  T.setRol('admin');
  ['costos', 'flota', 'nomina', 'vendedores'].forEach((id) => {
    afirmar(T.PERFIL.bloqueados.indexOf(id) >= 0, id + ' está bloqueado en el perfil');
    afirmar(!Modulos.activo(id), id + ' apagado');
    const r = Modulos.activar(id);
    afirmar(!r.ok, id + ' no se puede activar');
    afirmar(/no está incluido/.test(r.error), 'mensaje de bloqueo para ' + id + ': ' + r.error);
  });
  afirmar(Modulos.activo('ventas') && Modulos.activo('pedidos'), 'ventas y pedidos siguen disponibles');
  afirmar(Modulos.activo('inventario') && Modulos.activo('caja'), 'inventario y caja siguen disponibles');
});

prueba('la semilla Basic no trae reparto ni flota', () => {
  const e = T.estado;
  igual(e.pedidos.length, 0, 'sin pedidos de ejemplo');
  igual(e.pedido_items.length, 0, 'sin líneas de pedido');
  igual(e.vehiculos.length, 0, 'sin vehículos');
  igual(e.fletes.length, 0, 'sin fletes');
  igual(e.mantenimientos.length, 0, 'sin mantenimientos');
});

prueba('el historial nace facturado y cuadra', () => {
  const e = T.estado;
  afirmar(e.facturas.length >= 40, 'al menos 40 facturas, hay ' + e.facturas.length);
  afirmar(e.facturas.every((f) => f.saldo_cents >= 0), 'sin saldos negativos');
  afirmar(e.facturas.every((f) => f.saldo_cents <= f.total_cents), 'saldo dentro del total');
  e.facturas.forEach((f) => {
    igual(f.base_cents + f.iva_cents, f.total_cents, 'cuadre de ' + f.numero);
    igual(typeof f.contado, 'number', 'condición de ' + f.numero);
  });
  afirmar(e.facturas.some((f) => f.contado === 1), 'hay ventas de contado');
  afirmar(e.facturas.some((f) => f.contado === 0), 'hay ventas a crédito');
  afirmar(e.facturas.every((f) => f.pedido_id === null), 'ninguna factura viene de un pedido');
});

prueba('la cartera y el kardex cuadran con la semilla', () => {
  const cartera = Consultas.facturasAbiertas().reduce((s, f) => s + f.saldo_cents, 0);
  igual(Consultas.cxcPorVencimiento().total, cartera, 'CxC contra cartera abierta');
  const producto = T.estado.productos.find((p) => Consultas.movimientosDeProducto(p.id).length > 2);
  afirmar(producto, 'hay un producto con movimientos');
  const k = Consultas.kardexDe(producto.id);
  igual(k.apertura + k.entradas - k.salidas, Consultas.stockDe(producto.id), 'kardex del producto');
});

// ------------------------------------------------------------ módulos

prueba('la licencia Basic enciende 22 módulos y bloquea cuatro', () => {
  afirmar(Modulos.activo('ventas'), 'ventas activo');
  afirmar(Modulos.activo('clientes') && Modulos.activo('inventario'), 'base comercial');
  afirmar(Modulos.activo('caja') && Modulos.activo('libros'), 'caja y libros');
  afirmar(Modulos.activo('pedidos'), 'pedidos activo');
  afirmar(!Modulos.activo('vendedores'), 'vendedores bloqueado');
  afirmar(!Modulos.activo('flota'), 'flota bloqueada');
  afirmar(!Modulos.activo('nomina'), 'nómina bloqueada');
  afirmar(!Modulos.activo('costos'), 'costos bloqueado');
  igual(Modulos.activos().length, 22, '22 módulos encendidos');
  igual(Modulos.inactivos().length, 4, '4 módulos apagados');
});

prueba('el menú solo muestra los módulos de la licencia Basic', () => {
  T.setRol('admin');
  const centro = Vistas.centro();
  afirmar(centro.includes('href="#/ventas"'), 'ventas en el menú');
  afirmar(centro.includes('href="#/pedidos"'), 'pedidos en el menú');
  afirmar(!centro.includes('href="#/flota"'), 'flota fuera del menú');
  afirmar(!centro.includes('href="#/vendedores"'), 'vendedores fuera del menú');
  afirmar(!centro.includes('href="#/nomina"'), 'nómina fuera del menú');
  afirmar(!centro.includes('href="#/costos"'), 'costos fuera del menú');
  igual((centro.match(/class="nav__grupo"/g) || []).length, 7, 'siete áreas visibles');
  const finanzasNav = /<details class="nav-grupo" data-grupo="Administración y finanzas"[^>]*>([\s\S]*?)<\/details>/.exec(centro);
  const almacenNav = /<details class="nav-grupo" data-grupo="Almacén y logística"[^>]*>([\s\S]*?)<\/details>/.exec(centro);
  afirmar(finanzasNav && finanzasNav[1].includes('href="#/proveedores"'), 'proveedores en administración y finanzas');
  afirmar(almacenNav && !almacenNav[1].includes('href="#/proveedores"'), 'proveedores fuera de Almacén y logística');
  afirmar(centro.includes('Costear Basic'), 'marca de la edición');
});

prueba('la pantalla de módulos explica y permite la licencia', () => {
  const vista = Vistas.modulos();
  afirmar(vista.includes('Licencia de módulos'), 'título');
  afirmar(vista.includes('data-accion="modulo-toggle"'), 'interruptores');
  afirmar(vista.includes('data-accion="modulo-paquete"'), 'paquetes');
  afirmar(vista.includes('Áreas internas'), 'áreas internas');
  afirmar(vista.includes('data-accion="area-toggle"'), 'interruptores de área');
  afirmar(vista.includes('data-area="gerencia"'), 'área Gerencia');
  afirmar(vista.includes('data-accion="areas-reactivar"'), 'reactivar áreas');
  afirmar(vista.includes('US$'), 'valor de la licencia');
  afirmar(vista.includes('Incluido'), 'módulos base');
  afirmar(vista.includes('Sus datos quedan guardados') || vista.includes('no borra sus datos'), 'aviso de datos');
  afirmar(!vista.includes('undefined') && !vista.includes('NaN'), 'sin datos sin resolver');
});

prueba('activar y desactivar módulos respeta dependencias', () => {
  T.setRol('admin');
  const dependientes = Modulos.desactivar('clientes');
  afirmar(!dependientes.ok, 'no se apaga un módulo que otros usan');
  afirmar(/lo usan/.test(dependientes.error), 'mensaje claro');

  const nucleo = Modulos.desactivar('panel');
  afirmar(!nucleo.ok, 'el núcleo no se apaga');

  afirmar(Modulos.desactivar('relaciones').ok, 'relaciones se apaga');
  afirmar(!Modulos.activo('relaciones'), 'relaciones apagado');
  afirmar(Modulos.activar('relaciones').ok, 'relaciones se activa');
  afirmar(Modulos.activo('relaciones'), 'relaciones encendido');

  afirmar(!Modulos.activar('nomina').ok, 'nómina sigue bloqueada');

  afirmar(Modulos.desactivarArea('gerencia').ok, 'gerencia se apaga como área');
  afirmar(Modulos.activo('reportes'), 'reportes sigue activo');
  afirmar(!Vistas.centro().includes('href="#/gerencia"'), 'el área apagada sale del menú');
  afirmar(Modulos.activarArea('gerencia').ok, 'gerencia se reactiva');
  afirmar(Vistas.centro().includes('href="#/gerencia"'), 'el área reactivada vuelve al menú');
});

prueba('los paquetes respetan los módulos bloqueados de Basic', () => {
  T.setRol('admin');
  afirmar(Modulos.aplicarPaquete('empresa').ok, 'aplica empresa completa');
  igual(Modulos.activos().length, 22, 'solo los 22 disponibles');
  igual(Modulos.inactivos().length, 4, 'los cuatro bloqueados siguen apagados');
  afirmar(Modulos.aplicarPaquete('comercial').ok, 'aplica comercial');
  afirmar(Modulos.activo('ventas') && !Modulos.activo('pedidos') && !Modulos.activo('flota'),
    'comercial deja ventas sin reparto');
  afirmar(!Modulos.activo('costos'), 'costos no entra por el paquete');
});

prueba('un módulo bloqueado cierra su ruta y sus acciones', () => {
  T.setRol('admin');
  afirmar(!Modulos.activar('flota').ok, 'flota no se puede contratar en Basic');
  const off = T.crearVehiculo({ placa: 'AA000AA', marca: 'X' });
  afirmar(!off.ok, 'crear vehículo se rechaza');
  afirmar(/no está activo/.test(off.error), 'mensaje del módulo: ' + off.error);

  const centro = Vistas.centro();
  afirmar(!centro.includes('href="#/flota"'), 'el menú no muestra flota');
});

// ------------------------------------------------------------ ventas

prueba('factura de contado: cobra, descuenta stock y entra al banco', () => {
  T.setRol('admin');
  const producto = T.estado.productos[0];
  const stockAntes = Consultas.stockDe(producto.id);
  const movsAntes = T.estado.movimientos.length;
  const cuenta = T.estado.cuentas.find((c) => c.moneda === 'USD');

  const r = Acciones.facturarVenta({
    cliente_id: T.estado.clientes[0].id, condicion: 'contado', cuenta_id: cuenta.id,
    items: [{ producto_id: producto.id, cantidad: 3 }],
  });
  afirmar(r.ok, 'emite: ' + r.error);
  igual(stockAntes - Consultas.stockDe(producto.id), 3, 'descuenta existencia');

  const f = T.estado.facturas.find((x) => x.id === r.id);
  igual(f.saldo_cents, 0, 'nace pagada');
  igual(f.estado, 'pagada', 'estado pagada');
  igual(f.total_cents, f.base_cents + f.iva_cents, 'total = base + IVA');
  igual(T.estado.movimientos.length, movsAntes + 1, 'entra un ingreso al banco');
  afirmar(f.numero === 'PED-' + String(f.id).padStart(4, '0'), 'numeración correlativa');
});

prueba('factura a crédito: queda en cartera con vencimiento', () => {
  T.setRol('admin');
  const cli = T.estado.clientes.find((c) => c.dias_credito > 0);
  const producto = T.estado.productos[1];
  const movsAntes = T.estado.movimientos.length;

  const r = Acciones.facturarVenta({
    cliente_id: cli.id, condicion: 'credito',
    items: [{ producto_id: producto.id, cantidad: 2 }],
  });
  afirmar(r.ok, 'emite: ' + r.error);
  const f = T.estado.facturas.find((x) => x.id === r.id);
  igual(f.saldo_cents, f.total_cents, 'nace con saldo completo');
  igual(f.estado, 'vigente', 'estado vigente');
  igual(f.vencimiento, Dominio.sumarDias(T.estado.hoy, cli.dias_credito), 'vence según el cliente');
  igual(T.estado.movimientos.length, movsAntes, 'no toca el banco todavía');
});

prueba('no se factura sin existencia ni sin líneas', () => {
  T.setRol('admin');
  const producto = T.estado.productos[2];
  const sinStock = Acciones.facturarVenta({
    cliente_id: T.estado.clientes[0].id, condicion: 'contado', cuenta_id: 1,
    items: [{ producto_id: producto.id, cantidad: 999999 }],
  });
  afirmar(!sinStock.ok, 'rechaza el exceso');
  afirmar(/Sin existencia/.test(sinStock.error), 'mensaje de existencia');

  const vacia = Acciones.facturarVenta({ cliente_id: T.estado.clientes[0].id, condicion: 'contado', cuenta_id: 1, items: [] });
  afirmar(!vacia.ok, 'rechaza factura vacía');

  const sinCuenta = Acciones.facturarVenta({
    cliente_id: T.estado.clientes[0].id, condicion: 'contado',
    items: [{ producto_id: producto.id, cantidad: 1 }],
  });
  afirmar(!sinCuenta.ok, 'contado exige cuenta');
});

prueba('la venta facturada se ve en la lista y en el detalle', () => {
  T.setRol('admin');
  const lista = Vistas.ventas('');
  afirmar(lista.includes('Pedidos del mes'), 'indicadores');
  afirmar(lista.includes('Registrar pedido'), 'acción de alta');
  afirmar(lista.includes('PED-'), 'lista facturas');

  const f = T.estado.facturas[0];
  const detalle = Vistas.venta(f.id);
  afirmar(detalle.includes(f.numero), 'detalle de la factura');
  afirmar(detalle.includes('base imponible') || detalle.includes('Base imponible'), 'base imponible');
  afirmar(!detalle.includes('undefined') && !detalle.includes('NaN'), 'sin datos sin resolver');

  const nueva = Vistas.ventaNueva();
  afirmar(nueva.includes('data-form="venta"'), 'formulario de factura');
  afirmar(nueva.includes('Contado') && nueva.includes('Crédito'), 'condiciones');
});

prueba('el cajero factura y cobra, pero no aprueba gastos', () => {
  T.setRol('cajero');
  const cli = T.estado.clientes[0];
  const producto = T.estado.productos[3];
  const r = Acciones.facturarVenta({
    cliente_id: cli.id, condicion: 'contado', cuenta_id: 1,
    items: [{ producto_id: producto.id, cantidad: 1 }],
  });
  afirmar(r.ok, 'el cajero factura: ' + r.error);
  afirmar(!Acciones.cambiarEstadoGasto(1, 'aprobado').ok, 'no aprueba gastos');
  afirmar(!Acciones.crearCliente({ codigo: 'XX', nombre: 'X', dias_credito: 0 }).ok, 'no crea clientes');
  T.setRol('admin');
});

// ------------------------------------------------------------ caja y POS

prueba('el punto de venta cobra y deja turno abierto', () => {
  T.setRol('admin');
  const turno = Consultas.turnoAbierto();
  afirmar(turno, 'turno abierto en la semilla');
  const producto = T.estado.productos[4];
  const stockAntes = Consultas.stockDe(producto.id);
  const facturasAntes = T.estado.facturas.length;

  const r = Acciones.venderPos({ turno_id: turno.id, items: [{ producto_id: producto.id, cantidad: 2 }] });
  afirmar(r.ok, 'vende: ' + r.error);
  igual(T.estado.facturas.length, facturasAntes + 1, 'emite factura');
  igual(stockAntes - Consultas.stockDe(producto.id), 2, 'descuenta stock');
  const f = T.estado.facturas[T.estado.facturas.length - 1];
  igual(f.saldo_cents, 0, 'cobrada al contado');
});

prueba('el cajero opera la caja', () => {
  T.setRol('cajero');
  const turno = Consultas.turnoAbierto();
  const r = Acciones.cerrarCaja({ turno_id: turno.id, declarado_cents: Consultas.totalTurno(turno.id) });
  afirmar(r.ok, 'cierra: ' + r.error);
  T.setRol('admin');
  afirmar(Acciones.abrirCaja({ caja_id: 1, monto_cents: 100000 }).ok, 'vuelve a abrir');
});

// ------------------------------------------------------------ roles y acceso

prueba('los roles son de mostrador', () => {
  igual(Permisos.roles.length, 4, 'cuatro roles');
  const ids = Permisos.roles.map((r) => r.id);
  ['admin', 'administracion', 'cajero', 'almacen'].forEach((id) => afirmar(ids.indexOf(id) >= 0, 'falta ' + id));
  afirmar(!ids.some((id) => id === 'despacho' || id === 'vendedor'), 'sin roles de reparto');
  afirmar(Permisos.puede('cajero', 'ventas'), 'cajero factura');
  afirmar(Permisos.puede('cajero', 'caja'), 'cajero maneja caja');
  afirmar(!Permisos.puede('cajero', 'gastos.aprobar'), 'cajero no aprueba');
  afirmar(!Permisos.puede('administracion', 'usuarios'), 'administración no crea usuarios');
  afirmar(Permisos.puede('almacen', 'compras'), 'almacén recibe compras');
});

prueba('la cuenta nueva entra como cajero y la primera como administrador', () => {
  T.setRol('admin');
  const primera = T.registrarCuenta({
    nombre: 'Gerencia Los Andes', email: 'gerencia@losandes.com', clave: 'gerencia1',
    confirmar: 'gerencia1', pregunta: '¿Sucursal?', respuesta: 'centro',
  });
  afirmar(primera.ok, 'registra al administrador: ' + primera.error);
  igual(T.cuentaActual().rol, 'admin', 'el primer registro es administrador');
  T.salirSistema();

  const segunda = T.registrarCuenta({
    nombre: 'Caja Mostrador', email: 'caja@losandes.com', clave: 'caja1234',
    confirmar: 'caja1234', pregunta: '¿Sucursal?', respuesta: 'centro',
  });
  afirmar(segunda.ok, 'registra al cajero: ' + segunda.error);
  igual(T.cuentaActual().rol, 'cajero', 'rol por defecto del comercio');
  afirmar(T.sesionActiva(), 'sesión activa');
  T.salirSistema();
  Acciones.reiniciar();
  igual(T.estado.rol, 'admin', 'tras reiniciar vuelve el administrador');
});

prueba('pagos: el comercio cobra su licencia con la pasarela', () => {
  T.setRol('admin');
  const cfg = T.estado.pagos_config;
  igual(cfg.proveedor, 'transferencia', 'arranca sin cobro automático');
  igual(cfg.moneda, 'USD', 'moneda de la licencia');
  afirmar(T.Acciones.guardarConfigPagos({ proveedor: 'sandbox', endpoint: '', clave_api: '', url_retorno: '', nota: '' }).ok,
    'el administrador habilita la prueba local');

  const alta = T.Acciones.crearOrdenPago({ tipo: 'plan', plan: 'profesional' });
  afirmar(alta.ok, 'crea la orden: ' + alta.error);
  igual(T.Pagos.orden(alta.id).monto_cents, 3900, 'precio del plan');
  const pago = T.Acciones.pagarSandbox(alta.id, '4242 4242 4242 4242');
  afirmar(pago.ok, 'cobra: ' + pago.error);
  igual(T.Pagos.orden(alta.id).estado, 'pagado', 'orden pagada');
  igual(T.estado.suscripcion.plan, 'profesional', 'plan activo');

  const vista = T.Vistas.suscripcion();
  afirmar(vista.includes('data-accion="pago-plan"'), 'compra de planes');
  afirmar(vista.includes('data-form="pagos-config"'), 'configuración');
  afirmar(vista.includes('Licencia por módulos'), 'compra por módulos');

  T.setRol('cajero');
  afirmar(!T.Acciones.crearOrdenPago({ tipo: 'plan', plan: 'empresa' }).ok, 'el cajero no paga la licencia');
  T.setRol('admin');
});

prueba('el acceso muestra la propuesta Basic', () => {
  const entrar = Vistas.entrar();
  afirmar(entrar.includes('Costear Basic'), 'marca');
  afirmar(entrar.includes('Venda, compre y cobre'), 'propuesta');
  afirmar(!entrar.includes('distribuidora'), 'sin lenguaje de distribución');
});

// ------------------------------------------------------------ vistas y navegación

prueba('todas las vistas Basic se dibujan sin datos sin resolver', () => {
  T.setRol('admin');
  T.nuevoBorrador();
  const pantallas = {
    centro: Vistas.centro(), ventas: Vistas.ventas(''), ventaNueva: Vistas.ventaNueva(),
    venta: Vistas.venta(T.estado.facturas[0].id), modulos: Vistas.modulos(),
    cobranza: Vistas.cobranza(), inventario: Vistas.inventario(''), clientes: Vistas.clientes(),
    cliente: Vistas.cliente(1), ajustes: Vistas.ajustes(), finanzas: Vistas.finanzas(),
    gastos: Vistas.gastos(), compras: Vistas.compras(), reportes: Vistas.reportes(),
    caja: Vistas.caja(), devoluciones: Vistas.devoluciones(), proveedores: Vistas.proveedores(),
    relaciones: Vistas.relaciones(), nomina: Vistas.nomina(), carga: Vistas.carga(),
    tareas: Vistas.tareas(), mensajes: Vistas.mensajes(new URLSearchParams('')),
    libroVentas: Vistas.libroVentas(), libroCompras: Vistas.libroCompras(),
    libroInventario: Vistas.libroInventario(), suscripcion: Vistas.suscripcion(),
  };
  Object.keys(pantallas).forEach((nombre) => {
    const salida = pantallas[nombre];
    afirmar(typeof salida === 'string' && salida.length > 500, nombre + ' debe devolver HTML');
    afirmar(salida.includes('class="app"'), nombre + ' debe tener el armazón');
    afirmar(salida.trim().endsWith('</div>'), nombre + ' debe cerrar el armazón');
    afirmar(!salida.includes('undefined'), nombre + ' contiene undefined');
    afirmar(!salida.includes('[object Object]'), nombre + ' contiene un objeto sin formatear');
    afirmar(!salida.includes('NaN'), nombre + ' contiene NaN');
  });
});

prueba('las etiquetas de cada vista están balanceadas', () => {
  T.setRol('admin');
  const pantallas = {
    centro: Vistas.centro(), ventas: Vistas.ventas(''), ventaNueva: Vistas.ventaNueva(),
    venta: Vistas.venta(T.estado.facturas[0].id), modulos: Vistas.modulos(),
    reportes: Vistas.reportes(), caja: Vistas.caja(), compras: Vistas.compras(),
    clientes: Vistas.clientes(), nomina: Vistas.nomina(),
  };
  const etiquetas = ['div', 'section', 'form', 'table', 'select', 'button'];
  Object.keys(pantallas).forEach((nombre) => {
    etiquetas.forEach((et) => {
      const abre = (pantallas[nombre].match(new RegExp('<' + et + '[\\s>]', 'g')) || []).length;
      const cierra = (pantallas[nombre].match(new RegExp('</' + et + '>', 'g')) || []).length;
      if (abre !== cierra) throw new Error(`${nombre}: <${et}> abre ${abre} y cierra ${cierra}`);
    });
  });
});

prueba('el centro de control es de un comercio, no de una distribuidora', () => {
  T.setRol('admin');
  const centro = Vistas.centro();
  afirmar(centro.includes('Productos más vendidos'), 'muestra el catálogo vendido');
  afirmar(!centro.includes('Rendimiento del equipo'), 'sin cartera de vendedores');
  afirmar(centro.includes('Órdenes en curso'), 'pedidos sigue disponible');
  afirmar(centro.includes('Ventas y cobros'), 'muestra las ventas');
});

prueba('reportes cambia vendedores por contado y crédito', () => {
  T.setRol('admin');
  const reportes = Vistas.reportes();
  afirmar(!reportes.includes('Ventas por vendedor'), 'sin reporte de ruta');
  afirmar(reportes.includes('Contado y crédito'), 'desglose comercial');
  afirmar(reportes.includes('Productos más vendidos'), 'productos');
});

prueba('clientes oculta el vendedor cuando el módulo está apagado', () => {
  T.setRol('admin');
  const clientes = Vistas.clientes();
  afirmar(!clientes.includes('>Vendedor</th>'), 'sin columna de vendedor');
  afirmar(!clientes.includes('su vendedor'), 'sin subtítulo de vendedor');
  const ficha = Vistas.cliente(1);
  afirmar(!ficha.includes('>Vendedor</dt>'), 'ficha sin vendedor');
  afirmar(!ficha.includes('sin vendedor'), 'subtítulo de la ficha sin vendedor');
});

// ------------------------------------------------------------ exportación y autoría

prueba('los reportes exportan Excel y PDF con autoría', () => {
  T.setRol('admin');
  const doc = T.docDeReportes();
  const xlsx = T.generarXlsx(doc);
  afirmar(ArrayBuffer.isView(xlsx) && xlsx.length > 800, 'XLSX');
  const pdf = T.generarPdf(doc);
  const texto = Buffer.from(pdf).toString('latin1');
  afirmar(texto.startsWith('%PDF-'), 'PDF');
  afirmar(texto.indexOf('Alejandro Carnevali') >= 0, 'autor en el PDF');
  afirmar(Buffer.from(xlsx).toString('latin1').indexOf('Alejandro Carnevali') >= 0, 'autor en el XLSX');
});

prueba('el copyright se mantiene en interfaz y código', () => {
  afirmar(T.autor === 'Alejandro Carnevali', 'autor');
  afirmar(T.copyright.indexOf('Alejandro Carnevali') >= 0, 'constante');
  afirmar(Vistas.centro().indexOf('Alejandro Carnevali') >= 0, 'pie de la aplicación');
  afirmar((html.match(/Alejandro Carnevali/g) || []).length >= 2, 'el archivo menciona al autor');
});

// ------------------------------------------------------------ arranque real

function montarAplicacion() {
  const app = { innerHTML: '' };
  const aviso = { className: '', textContent: '' };
  const manejadores = {};
  const ventana = {};

  const contexto = {
    console, URLSearchParams, TextEncoder, setTimeout: () => 0, clearTimeout: () => {},
    document: {
      getElementById: (id) => (id === 'app' ? app : id === 'toast' ? aviso : null),
      addEventListener: (tipo, fn) => { manejadores[tipo] = fn; },
      querySelectorAll: () => [],
    },
    window: {
      addEventListener: (tipo, fn) => { ventana[tipo] = fn; },
      scrollTo: () => {}, scrollY: 0, confirm: () => true,
    },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    location: { hash: '#/' },
  };

  vm.createContext(contexto);
  vm.runInContext(bloque[1], contexto, { filename: 'costear-basic.html' });

  contexto.Costear.registrarCuenta({
    nombre: 'Auditoría Basic', email: 'auditoria@losandes.test',
    clave: 'auditar123', confirmar: 'auditar123',
    pregunta: '¿Empresa?', respuesta: 'basic',
  });
  ventana.hashchange();

  return { app, aviso, manejadores, ventana, contexto };
}

prueba('la aplicación arranca en el centro de control Basic', () => {
  const { app } = montarAplicacion();
  afirmar(app.innerHTML.length > 2000, 'contenedor lleno');
  afirmar(app.innerHTML.includes('Centro de control'), 'centro de control');
  afirmar(app.innerHTML.includes('Productos más vendidos'), 'bloque comercial');
  afirmar(app.innerHTML.includes('Órdenes en curso'), 'pedidos activo');
});

prueba('la navegación abre ventas y cierra la ruta de pedidos', () => {
  const { app, ventana, contexto } = montarAplicacion();

  contexto.location.hash = '#/ventas';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Pedidos del mes'), 'ventas');
  afirmar(!app.innerHTML.includes('undefined'), 'sin undefined en ventas');

  contexto.location.hash = '#/ventas/nueva';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Registrar pedido'), 'alta de factura');

  contexto.location.hash = '#/pedidos';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Órdenes'), 'pedidos abierto');
  afirmar(!app.innerHTML.includes('Módulo no activo'), 'pedidos no está apagado');

  contexto.location.hash = '#/modulos';
  ventana.hashchange();
  afirmar(app.innerHTML.includes('Licencia de módulos'), 'pantalla de módulos');
  afirmar(app.innerHTML.includes('data-accion="modulo-toggle"'), 'interruptores');
});

prueba('el interruptor de un módulo cambia el menú en vivo', () => {
  const { app, manejadores, ventana, contexto } = montarAplicacion();
  contexto.location.hash = '#/modulos';
  ventana.hashchange();
  manejadores.click({
    target: {
      closest: () => ({
        getAttribute: (n) => (n === 'data-accion' ? 'modulo-toggle' : (n === 'data-id' ? 'relaciones' : null)),
      }),
    },
  });
  contexto.location.hash = '#/';
  ventana.hashchange();
  afirmar(!app.innerHTML.includes('href="#/relaciones"'), 'relaciones sale del menú');

  manejadores.click({
    target: {
      closest: () => ({
        getAttribute: (n) => (n === 'data-accion' ? 'area-toggle' : (n === 'data-area' ? 'gerencia' : null)),
      }),
    },
  });
  contexto.location.hash = '#/';
  ventana.hashchange();
  afirmar(!app.innerHTML.includes('href="#/gerencia"'), 'el área sale del menú en vivo');
});

prueba('la venta directa funciona desde la interfaz', () => {
  const { contexto, manejadores } = montarAplicacion();
  const T2 = contexto.Costear;
  T2.setRol('admin');
  const antes = T2.estado.facturas.length;
  const datos = {
    cliente_id: String(T2.estado.clientes[0].id), condicion: 'contado', cuenta_id: '1', notas: '',
    producto_1: String(T2.estado.productos[0].id), cantidad_1: '2',
  };
  const campos = Object.keys(datos).map((k) => ({ name: k, value: datos[k] }));
  const formulario = {
    getAttribute: () => 'venta',
    querySelectorAll: () => campos,
    querySelector: () => null,
  };
  manejadores.submit({ target: formulario, preventDefault: () => {}, submitter: null });
  igual(T2.estado.facturas.length, antes + 1, 'la interfaz emite la factura');
});

// ------------------------------------------------------------ salida

if (pendientes.length) await Promise.all(pendientes);

const ancho = 56;
console.log('\nAUDITORÍA DE costear-basic.html\n' + '─'.repeat(ancho));
for (const p of pruebas) {
  console.log((p.ok ? '  ✔ ' : '  ✖ ') + p.nombre + (p.ok ? '' : '\n      → ' + p.error));
}
console.log('─'.repeat(ancho));
console.log(`  ${pruebas.length - fallos}/${pruebas.length} pruebas en verde`);
console.log('  Tamaño del archivo: ' + Math.round(html.length / 1024) + ' KB');
console.log('─'.repeat(ancho) + '\n');

process.exit(fallos === 0 ? 0 : 1);
