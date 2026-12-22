// Costear — capa de consultas. Todo SQL vive aquí; las vistas no improvisan datos.
import {
  antiguedad, serieMensual, fmtUSD, bsDesdeUsd, usdDesdeBs, hoyISO, mesDe,
} from './domain.js';
import { hashPassword, validarClave } from './auth.js';

const cents = (n) => n || 0;

// ------------------------------------------------------------ empresa / sesión

export function getEmpresa(db, id) {
  return db.prepare('SELECT * FROM empresas WHERE id = ?').get(id);
}

export function getUsuarioPorEmail(db, email) {
  return db.prepare('SELECT * FROM usuarios WHERE email = ? AND activo = 1').get(String(email).toLowerCase().trim());
}

export function getUsuario(db, id) {
  return db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
}

export function actualizarTasa(db, empresaId, tasaCents, usuarioId) {
  const hoy = hoyISO();
  db.prepare('UPDATE empresas SET tasa_cents = ?, tasa_fecha = ? WHERE id = ?').run(tasaCents, hoy, empresaId);
  auditar(db, empresaId, usuarioId, 'tasa.actualizada', 'empresa', empresaId, `Tasa BCV: ${tasaCents / 100}`);
}

export function auditar(db, empresaId, usuarioId, accion, entidad, entidadId, detalle) {
  db.prepare(
    'INSERT INTO auditoria (empresa_id,usuario_id,accion,entidad,entidad_id,detalle,creado_en) VALUES (?,?,?,?,?,?,?)',
  ).run(empresaId, usuarioId || null, accion, entidad, entidadId || null, detalle || null, new Date().toISOString());
}

// ------------------------------------------------------------ tesorería

export function cuentasConSaldo(db, empresaId) {
  const cuentas = db.prepare('SELECT * FROM cuentas WHERE empresa_id = ? ORDER BY id').all(empresaId);
  const movs = db.prepare(
    `SELECT cuenta_id, tipo, SUM(monto_cents) total FROM movimientos WHERE empresa_id = ? GROUP BY cuenta_id, tipo`,
  ).all(empresaId);
  const porCuenta = new Map();
  for (const m of movs) {
    const acc = porCuenta.get(m.cuenta_id) || { ingreso: 0, egreso: 0 };
    acc[m.tipo] = m.total;
    porCuenta.set(m.cuenta_id, acc);
  }
  return cuentas.map((c) => {
    const m = porCuenta.get(c.id) || { ingreso: 0, egreso: 0 };
    return { ...c, movido: m, saldo_cents: c.saldo_inicial_cents + m.ingreso - m.egreso };
  });
}

export function dineroDisponible(db, empresaId, tasaCents) {
  const cuentas = cuentasConSaldo(db, empresaId);
  let usd = 0;
  let ves = 0;
  for (const c of cuentas) {
    if (c.moneda === 'USD') usd += c.saldo_cents;
    else ves += c.saldo_cents;
  }
  return { cuentas, usd, ves, totalUsd: usd + usdDesdeBs(ves, tasaCents) };
}

// ------------------------------------------------------------ cartera

export function facturasAbiertas(db, empresaId) {
  return db.prepare(
    `SELECT f.*, c.nombre cliente_nombre, v.nombre vendedor_nombre
       FROM facturas f
       JOIN clientes c ON c.id = f.cliente_id
       LEFT JOIN vendedores v ON v.id = f.vendedor_id
      WHERE f.empresa_id = ? AND f.estado = 'vigente' AND f.saldo_cents > 0
      ORDER BY f.vencimiento ASC`,
  ).all(empresaId);
}

export function pagosPorVerificar(db, empresaId) {
  return db.prepare(
    `SELECT p.*, c.nombre cliente_nombre, f.numero factura_numero
       FROM pagos p
       JOIN clientes c ON c.id = p.cliente_id
       JOIN facturas f ON f.id = p.factura_id
      WHERE p.empresa_id = ? AND p.estado = 'por_verificar'
      ORDER BY p.fecha DESC`,
  ).all(empresaId);
}

export function ventasDelMes(db, empresaId, hoy = hoyISO()) {
  const clave = mesDe(hoy);
  const [y, m] = hoy.split('-').map(Number);
  const anterior = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const q = (mes) => cents(db.prepare(
    `SELECT SUM(total_cents) t FROM facturas WHERE empresa_id = ? AND estado != 'anulada' AND substr(emision,1,7) = ?`,
  ).get(empresaId, mes)?.t);
  const cobrado = (mes) => cents(db.prepare(
    `SELECT SUM(monto_usd_cents) t FROM pagos WHERE empresa_id = ? AND estado = 'verificado' AND substr(fecha,1,7) = ?`,
  ).get(empresaId, mes)?.t);
  return {
    mes: clave,
    ventas: q(clave),
    ventasAnterior: q(anterior),
    cobrado: cobrado(clave),
    cobradoAnterior: cobrado(anterior),
  };
}

export function carteraPorVendedor(db, empresaId, hoy = hoyISO()) {
  const vendedores = db.prepare(
    `SELECT v.*, (SELECT COUNT(*) FROM clientes c WHERE c.vendedor_id = v.id AND c.activo = 1) clientes
       FROM vendedores v WHERE v.empresa_id = ? AND v.activo = 1 ORDER BY v.nombre`,
  ).all(empresaId);
  const abiertas = facturasAbiertas(db, empresaId);
  const clave = mesDe(hoy);
  const ventas = db.prepare(
    `SELECT vendedor_id, SUM(total_cents) t FROM facturas
      WHERE empresa_id = ? AND estado != 'anulada' AND substr(emision,1,7) = ? GROUP BY vendedor_id`,
  ).all(empresaId, clave);
  const cobros = db.prepare(
    `SELECT f.vendedor_id, SUM(p.monto_usd_cents) t FROM pagos p
       JOIN facturas f ON f.id = p.factura_id
      WHERE p.empresa_id = ? AND p.estado = 'verificado' AND substr(p.fecha,1,7) = ?
      GROUP BY f.vendedor_id`,
  ).all(empresaId, clave);
  const map = (rows) => new Map(rows.map((r) => [r.vendedor_id, cents(r.t)]));
  const mv = map(ventas);
  const mc = map(cobros);
  return vendedores.map((v) => {
    const propias = abiertas.filter((f) => f.vendedor_id === v.id);
    const a = antiguedad(propias, hoy);
    const ventaMes = mv.get(v.id) || 0;
    return {
      ...v,
      venta_mes: ventaMes,
      cobrado_mes: mc.get(v.id) || 0,
      cartera: a.total,
      vencido: a.vencido,
      cumplimiento: v.meta_mes_cents ? Math.min(200, (ventaMes / v.meta_mes_cents) * 100) : 0,
    };
  });
}

// ------------------------------------------------------------ inventario

export function productosConStock(db, empresaId, { soloBajos = false } = {}) {
  const rows = db.prepare(
    `SELECT p.*, COALESCE(SUM(s.cantidad),0) stock
       FROM productos p
       LEFT JOIN stock s ON s.producto_id = p.id
      WHERE p.empresa_id = ? AND p.activo = 1
      GROUP BY p.id
      ORDER BY p.nombre`,
  ).all(empresaId);
  rows.forEach((p) => { p.bajo = p.stock <= p.stock_min; });
  return soloBajos ? rows.filter((p) => p.bajo) : rows;
}

export function stockPorDeposito(db, empresaId) {
  return db.prepare(
    `SELECT d.id, d.nombre, p.id producto_id, p.nombre producto, p.unidad,
            COALESCE(s.cantidad,0) cantidad, p.stock_min
       FROM depositos d
       CROSS JOIN productos p
       LEFT JOIN stock s ON s.deposito_id = d.id AND s.producto_id = p.id
      WHERE d.empresa_id = ? AND p.empresa_id = ? AND p.activo = 1
      ORDER BY p.nombre, d.id`,
  ).all(empresaId, empresaId);
}

// ------------------------------------------------------------ pedidos

const ESTADOS_PEDIDO = ['borrador', 'aprobado', 'despachado', 'entregado', 'anulado'];

export function pedidos(db, empresaId, { estado } = {}) {
  const where = ['p.empresa_id = ?'];
  const params = [empresaId];
  if (estado && ESTADOS_PEDIDO.includes(estado)) { where.push('p.estado = ?'); params.push(estado); }
  return db.prepare(
    `SELECT p.*, c.nombre cliente_nombre, v.nombre vendedor_nombre,
            (SELECT COUNT(*) FROM pedido_items i WHERE i.pedido_id = p.id) items,
            (SELECT COALESCE(SUM(i.cantidad),0) FROM pedido_items i WHERE i.pedido_id = p.id) unidades
       FROM pedidos p
       JOIN clientes c ON c.id = p.cliente_id
       LEFT JOIN vendedores v ON v.id = p.vendedor_id
      WHERE ${where.join(' AND ')}
      ORDER BY p.fecha DESC, p.id DESC`,
  ).all(...params);
}

export function pedidoDetalle(db, empresaId, id) {
  const p = db.prepare(
    `SELECT p.*, c.nombre cliente_nombre, c.rif cliente_rif, c.direccion cliente_direccion,
            c.dias_credito, v.nombre vendedor_nombre
       FROM pedidos p JOIN clientes c ON c.id = p.cliente_id
       LEFT JOIN vendedores v ON v.id = p.vendedor_id
      WHERE p.id = ? AND p.empresa_id = ?`,
  ).get(id, empresaId);
  if (!p) return null;
  p.items = db.prepare(
    `SELECT i.*, pr.nombre producto_nombre, pr.sku, pr.unidad,
            COALESCE((SELECT SUM(s.cantidad) FROM stock s WHERE s.producto_id = pr.id),0) stock
       FROM pedido_items i JOIN productos pr ON pr.id = i.producto_id
      WHERE i.pedido_id = ? ORDER BY i.id`,
  ).all(id);
  return p;
}

export function siguienteNumero(db, empresaId, tabla, prefijo) {
  const row = db.prepare(`SELECT numero FROM ${tabla} WHERE empresa_id = ? ORDER BY id DESC LIMIT 1`).get(empresaId);
  const n = row ? Number(String(row.numero).replace(/\D/g, '')) + 1 : 1;
  return `${prefijo}-${String(n).padStart(4, '0')}`;
}

export function crearPedido(db, empresaId, usuarioId, datos) {
  const { cliente_id, items, notas } = datos;
  const cli = db.prepare('SELECT * FROM clientes WHERE id = ? AND empresa_id = ?').get(cliente_id, empresaId);
  if (!cli) throw new Error('Cliente no encontrado');
  if (!Array.isArray(items) || items.length === 0) throw new Error('El pedido necesita al menos un producto');
  const emp = getEmpresa(db, empresaId);

  const filas = [];
  let total = 0;
  for (const it of items) {
    const prod = db.prepare('SELECT * FROM productos WHERE id = ? AND empresa_id = ? AND activo = 1')
      .get(it.producto_id, empresaId);
    if (!prod) throw new Error(`Producto ${it.producto_id} no disponible`);
    const cant = Math.max(1, Math.floor(Number(it.cantidad) || 0));
    const precio = db.prepare('SELECT precio_cents FROM precios WHERE producto_id = ? AND tarifa_id = ?')
      .get(prod.id, cli.tarifa_id)?.precio_cents ?? prod.precio_cents;
    const linea = precio * cant;
    total += linea;
    filas.push([prod.id, cant, precio, linea]);
  }

  const numero = siguienteNumero(db, empresaId, 'pedidos', 'PED');
  const pid = Number(db.prepare(
    `INSERT INTO pedidos (empresa_id,numero,cliente_id,vendedor_id,fecha,estado,tasa_cents,subtotal_cents,total_cents,notas,creado_por,creado_en)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(empresaId, numero, cli.id, cli.vendedor_id, hoyISO(), 'borrador', emp.tasa_cents, total, total,
    notas || null, usuarioId, new Date().toISOString()).lastInsertRowid);
  for (const f of filas) {
    db.prepare('INSERT INTO pedido_items (pedido_id,producto_id,cantidad,precio_cents,total_cents) VALUES (?,?,?,?,?)')
      .run(pid, ...f);
  }
  auditar(db, empresaId, usuarioId, 'pedido.creado', 'pedido', pid, `${numero} · ${cli.nombre} · ${fmtUSD(total)}`);
  return pid;
}

/** Cambia el estado de un pedido aplicando sus efectos de inventario y cartera. */
export function cambiarEstadoPedido(db, empresaId, usuarioId, pedidoId, nuevo) {
  if (!ESTADOS_PEDIDO.includes(nuevo)) throw new Error('Estado inválido');
  const p = pedidoDetalle(db, empresaId, pedidoId);
  if (!p) throw new Error('Pedido no encontrado');
  if (p.estado === nuevo) return p;
  const permitido = {
    borrador: ['aprobado', 'anulado'],
    aprobado: ['despachado', 'anulado'],
    despachado: ['entregado'],
    entregado: [],
    anulado: [],
  };
  if (!permitido[p.estado].includes(nuevo)) {
    throw new Error(`No se puede pasar de ${p.estado} a ${nuevo}`);
  }

  if (nuevo === 'aprobado') {
    for (const it of p.items) {
      if (it.stock < it.cantidad) {
        throw new Error(`Sin existencia suficiente de ${it.sku} (disponible ${it.stock}, pedido ${it.cantidad})`);
      }
    }
  }

  if (nuevo === 'despachado') {
    for (const it of p.items) {
      const dep = db.prepare(
        `SELECT deposito_id, cantidad FROM stock WHERE producto_id = ? AND cantidad >= ? ORDER BY cantidad DESC LIMIT 1`,
      ).get(it.producto_id, it.cantidad);
      if (!dep) throw new Error(`Sin existencia suficiente de ${it.sku}`);
      db.prepare('UPDATE stock SET cantidad = cantidad - ? WHERE producto_id = ? AND deposito_id = ?')
        .run(it.cantidad, it.producto_id, dep.deposito_id);
    }
  }

  if (nuevo === 'entregado') {
    // El pedido entregado genera la factura de crédito y entra a cartera.
    const numero = siguienteNumero(db, empresaId, 'facturas', 'FACT');
    const vencimiento = new Date(Date.now() + p.dias_credito * 86400000).toISOString().slice(0, 10);
    const fid = Number(db.prepare(
      `INSERT INTO facturas (empresa_id,numero,cliente_id,pedido_id,vendedor_id,emision,vencimiento,tasa_cents,total_cents,saldo_cents,estado)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(empresaId, numero, p.cliente_id, p.id, p.vendedor_id, hoyISO(), vencimiento,
      p.tasa_cents, p.total_cents, p.total_cents, 'vigente').lastInsertRowid);
    auditar(db, empresaId, usuarioId, 'factura.emitida', 'factura', fid, `${numero} desde ${p.numero}`);
  }

  db.prepare('UPDATE pedidos SET estado = ? WHERE id = ?').run(nuevo, pedidoId);
  auditar(db, empresaId, usuarioId, 'pedido.estado', 'pedido', pedidoId, `${p.numero}: ${p.estado} → ${nuevo}`);
  return pedidoDetalle(db, empresaId, pedidoId);
}

// ------------------------------------------------------------ pagos

export function registrarPago(db, empresaId, usuarioId, datos) {
  const { factura_id, moneda, monto_cents, referencia, banco } = datos;
  const f = db.prepare('SELECT * FROM facturas WHERE id = ? AND empresa_id = ?').get(factura_id, empresaId);
  if (!f) throw new Error('Factura no encontrada');
  if (f.estado !== 'vigente' || f.saldo_cents <= 0) throw new Error('La factura ya está cancelada');
  const emp = getEmpresa(db, empresaId);
  const tasa = emp.tasa_cents;
  const usd = moneda === 'VES' ? usdDesdeBs(monto_cents, tasa) : monto_cents;
  if (usd <= 0) throw new Error('El monto debe ser mayor que cero');
  if (usd > f.saldo_cents) throw new Error(`El abono (${fmtUSD(usd)}) supera el saldo (${fmtUSD(f.saldo_cents)})`);

  const pid = Number(db.prepare(
    `INSERT INTO pagos (empresa_id,factura_id,cliente_id,fecha,moneda,monto_cents,tasa_cents,monto_usd_cents,referencia,banco,estado)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(empresaId, f.id, f.cliente_id, hoyISO(), moneda, monto_cents, tasa, usd,
    referencia || null, banco || null, 'por_verificar').lastInsertRowid);
  auditar(db, empresaId, usuarioId, 'pago.registrado', 'pago', pid,
    `${f.numero} · ${moneda === 'VES' ? 'Bs ' + (monto_cents / 100).toFixed(2) : fmtUSD(monto_cents)}`);
  return pid;
}

export function verificarPago(db, empresaId, usuarioId, pagoId, aprobar) {
  const p = db.prepare('SELECT * FROM pagos WHERE id = ? AND empresa_id = ?').get(pagoId, empresaId);
  if (!p) throw new Error('Pago no encontrado');
  if (p.estado !== 'por_verificar') throw new Error('Ese pago ya fue procesado');
  const f = db.prepare('SELECT * FROM facturas WHERE id = ?').get(p.factura_id);

  if (!aprobar) {
    db.prepare('UPDATE pagos SET estado = ?, verificado_por = ?, verificado_en = ? WHERE id = ?')
      .run('rechazado', usuarioId, new Date().toISOString(), pagoId);
    auditar(db, empresaId, usuarioId, 'pago.rechazado', 'pago', pagoId, `${f.numero}`);
    return { estado: 'rechazado' };
  }

  db.prepare('UPDATE pagos SET estado = ?, verificado_por = ?, verificado_en = ? WHERE id = ?')
    .run('verificado', usuarioId, new Date().toISOString(), pagoId);
  const saldo = Math.max(0, f.saldo_cents - p.monto_usd_cents);
  db.prepare('UPDATE facturas SET saldo_cents = ?, estado = ? WHERE id = ?')
    .run(saldo, saldo === 0 ? 'pagada' : 'vigente', f.id);

  const cuenta = p.moneda === 'VES'
    ? db.prepare("SELECT id FROM cuentas WHERE empresa_id = ? AND moneda = 'VES' ORDER BY id LIMIT 1").get(empresaId)?.id
    : db.prepare("SELECT id FROM cuentas WHERE empresa_id = ? AND moneda = 'USD' ORDER BY id LIMIT 1").get(empresaId)?.id;
  if (cuenta) {
    const cli = db.prepare('SELECT nombre FROM clientes WHERE id = ?').get(f.cliente_id);
    db.prepare(
      `INSERT INTO movimientos (empresa_id,cuenta_id,fecha,tipo,moneda,monto_cents,descripcion,pago_id,factura_id)
       VALUES (?,?,?,?,?,?,?,?,?)`,
    ).run(empresaId, cuenta, hoyISO(), 'ingreso', p.moneda, p.monto_cents,
      `Cobro ${f.numero} · ${cli.nombre}`, pagoId, f.id);
  }
  auditar(db, empresaId, usuarioId, 'pago.verificado', 'pago', pagoId, `${f.numero} · ${fmtUSD(p.monto_usd_cents)}`);
  return { estado: 'verificado', saldo };
}

// ------------------------------------------------------------ clientes

export function clientesConSaldo(db, empresaId) {
  const rows = db.prepare(
    `SELECT c.*, t.nombre tarifa_nombre, v.nombre vendedor_nombre,
            COALESCE((SELECT SUM(f.saldo_cents) FROM facturas f WHERE f.cliente_id = c.id AND f.estado = 'vigente'),0) saldo,
            COALESCE((SELECT SUM(f.total_cents) FROM facturas f WHERE f.cliente_id = c.id AND f.estado != 'anulada'),0) comprado
       FROM clientes c
       LEFT JOIN tarifas t ON t.id = c.tarifa_id
       LEFT JOIN vendedores v ON v.id = c.vendedor_id
      WHERE c.empresa_id = ? AND c.activo = 1
      ORDER BY saldo DESC, c.nombre`,
  ).all(empresaId);
  return rows;
}

export function clienteDetalle(db, empresaId, id) {
  const c = db.prepare(
    `SELECT c.*, t.nombre tarifa_nombre, t.id tarifa_id, v.nombre vendedor_nombre
       FROM clientes c LEFT JOIN tarifas t ON t.id = c.tarifa_id
       LEFT JOIN vendedores v ON v.id = c.vendedor_id
      WHERE c.id = ? AND c.empresa_id = ?`,
  ).get(id, empresaId);
  if (!c) return null;
  c.facturas = db.prepare(
    `SELECT f.*, (SELECT COUNT(*) FROM pagos p WHERE p.factura_id = f.id AND p.estado = 'por_verificar') por_verificar
       FROM facturas f WHERE f.cliente_id = ? ORDER BY f.emision DESC`,
  ).all(id);
  c.pagos = db.prepare(
    `SELECT p.*, f.numero factura_numero FROM pagos p JOIN facturas f ON f.id = p.factura_id
      WHERE p.cliente_id = ? ORDER BY p.fecha DESC LIMIT 25`,
  ).all(id);
  return c;
}

// ------------------------------------------------------------ resumen

export function resumenCentro(db, empresaId, hoy = hoyISO()) {
  const emp = getEmpresa(db, empresaId);
  const dinero = dineroDisponible(db, empresaId, emp.tasa_cents);
  const abiertas = facturasAbiertas(db, empresaId);
  const aging = antiguedad(abiertas, hoy);
  const mes = ventasDelMes(db, empresaId, hoy);
  const pendientes = pagosPorVerificar(db, empresaId);
  const bajos = productosConStock(db, empresaId, { soloBajos: true });
  const serie = serieMensual(
    db.prepare("SELECT * FROM facturas WHERE empresa_id = ? AND estado != 'anulada'").all(empresaId),
    db.prepare('SELECT * FROM pagos WHERE empresa_id = ?').all(empresaId),
    6, hoy,
  );
  const vendedores = carteraPorVendedor(db, empresaId, hoy);
  const proximos = db.prepare(
    `SELECT p.*, c.nombre cliente_nombre FROM pedidos p JOIN clientes c ON c.id = p.cliente_id
      WHERE p.empresa_id = ? AND p.estado IN ('borrador','aprobado') ORDER BY p.fecha DESC LIMIT 6`,
  ).all(empresaId);

  return {
    empresa: emp, hoy, dinero, aging, mes, pendientes, bajos, serie, vendedores, proximos,
    abiertas,
    bolivares: { total: bsDesdeUsd(aging.total, emp.tasa_cents) },
  };
}

// ------------------------------------------------------------ altas y cambios

export function listas(db, empresaId) {
  return {
    tarifas: db.prepare('SELECT * FROM tarifas WHERE empresa_id = ? ORDER BY id').all(empresaId),
    vendedores: db.prepare('SELECT * FROM vendedores WHERE empresa_id = ? AND activo = 1 ORDER BY nombre').all(empresaId),
    depositos: db.prepare('SELECT * FROM depositos WHERE empresa_id = ? ORDER BY id').all(empresaId),
  };
}

const texto = (v, campo, { requerido = true, max = 200 } = {}) => {
  const s = String(v ?? '').trim();
  if (requerido && !s) throw new Error(`El campo ${campo} es obligatorio`);
  if (s.length > max) throw new Error(`El campo ${campo} es demasiado largo`);
  return s;
};

const entero = (v, campo, { min = 0, max = 100000000 } = {}) => {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Valor inválido en ${campo}`);
  return n;
};

export function obtenerClienteEditable(db, empresaId, id) {
  return db.prepare('SELECT * FROM clientes WHERE id = ? AND empresa_id = ?').get(id, empresaId) || null;
}

export function crearCliente(db, empresaId, usuarioId, datos) {
  const nombre = texto(datos.nombre, 'nombre');
  const codigo = texto(datos.codigo, 'código', { max: 20 });
  if (db.prepare('SELECT 1 FROM clientes WHERE empresa_id = ? AND codigo = ?').get(empresaId, codigo)) {
    throw new Error(`Ya existe un cliente con el código ${codigo}`);
  }
  const id = Number(db.prepare(
    `INSERT INTO clientes (empresa_id,codigo,nombre,rif,telefono,email,direccion,tarifa_id,vendedor_id,dias_credito,limite_credito_cents)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    empresaId, codigo, nombre,
    String(datos.rif ?? '').trim() || null,
    String(datos.telefono ?? '').trim() || null,
    String(datos.email ?? '').trim() || null,
    String(datos.direccion ?? '').trim() || null,
    datos.tarifa_id ? entero(datos.tarifa_id, 'tarifa') : null,
    datos.vendedor_id ? entero(datos.vendedor_id, 'vendedor') : null,
    entero(datos.dias_credito || 15, 'días de crédito', { min: 0, max: 365 }),
    entero(datos.limite_credito_cents || 0, 'límite de crédito'),
  ).lastInsertRowid);
  auditar(db, empresaId, usuarioId, 'cliente.creado', 'cliente', id, `${codigo} · ${nombre}`);
  return id;
}

export function actualizarCliente(db, empresaId, usuarioId, id, datos) {
  const actual = obtenerClienteEditable(db, empresaId, id);
  if (!actual) throw new Error('Cliente no encontrado');
  db.prepare(
    `UPDATE clientes SET nombre=?, rif=?, telefono=?, email=?, direccion=?, tarifa_id=?, vendedor_id=?, dias_credito=?, limite_credito_cents=? WHERE id=? AND empresa_id=?`,
  ).run(
    texto(datos.nombre, 'nombre'),
    String(datos.rif ?? '').trim() || null,
    String(datos.telefono ?? '').trim() || null,
    String(datos.email ?? '').trim() || null,
    String(datos.direccion ?? '').trim() || null,
    datos.tarifa_id ? entero(datos.tarifa_id, 'tarifa') : null,
    datos.vendedor_id ? entero(datos.vendedor_id, 'vendedor') : null,
    entero(datos.dias_credito || 15, 'días de crédito', { min: 0, max: 365 }),
    entero(datos.limite_credito_cents || 0, 'límite de crédito'),
    id, empresaId,
  );
  auditar(db, empresaId, usuarioId, 'cliente.actualizado', 'cliente', id, actual.codigo);
  return id;
}

export function crearProducto(db, empresaId, usuarioId, datos) {
  const sku = texto(datos.sku, 'SKU', { max: 30 }).toUpperCase();
  const nombre = texto(datos.nombre, 'nombre');
  if (db.prepare('SELECT 1 FROM productos WHERE empresa_id = ? AND sku = ?').get(empresaId, sku)) {
    throw new Error(`Ya existe un producto con el SKU ${sku}`);
  }
  const costo = entero(datos.costo_cents ?? 0, 'costo');
  const precio = entero(datos.precio_cents ?? 0, 'precio');
  if (precio <= 0) throw new Error('El precio de lista debe ser mayor que cero');

  const id = Number(db.prepare(
    `INSERT INTO productos (empresa_id,sku,nombre,categoria,unidad,costo_cents,precio_cents,stock_min)
     VALUES (?,?,?,?,?,?,?,?)`,
  ).run(
    empresaId, sku, nombre,
    String(datos.categoria ?? '').trim() || null,
    texto(datos.unidad || 'UND', 'unidad', { max: 10 }),
    costo, precio,
    entero(datos.stock_min ?? 0, 'mínimo', { max: 100000 }),
  ).lastInsertRowid);

  // Precio por tarifa: la lista es el precio base; mayor y distribuidor heredan descuento.
  const tarifas = db.prepare('SELECT * FROM tarifas WHERE empresa_id = ?').all(empresaId);
  for (const t of tarifas) {
    const p = Math.round(precio * (1 - (t.descuento_pct || 0) / 100));
    db.prepare('INSERT INTO precios (producto_id,tarifa_id,precio_cents) VALUES (?,?,?)').run(id, t.id, p);
  }

  const depositos = db.prepare('SELECT * FROM depositos WHERE empresa_id = ? ORDER BY id').all(empresaId);
  const inicial = entero(datos.stock_inicial ?? 0, 'existencia inicial', { max: 1000000 });
  for (const [i, d] of depositos.entries()) {
    db.prepare('INSERT INTO stock (producto_id,deposito_id,cantidad) VALUES (?,?,?)')
      .run(id, d.id, i === 0 ? inicial : 0);
  }
  auditar(db, empresaId, usuarioId, 'producto.creado', 'producto', id, `${sku} · ${nombre}`);
  return id;
}

export function ajustarStock(db, empresaId, usuarioId, datos) {
  const producto = db.prepare('SELECT * FROM productos WHERE id = ? AND empresa_id = ?')
    .get(entero(datos.producto_id, 'producto'), empresaId);
  if (!producto) throw new Error('Producto no encontrado');
  const deposito = db.prepare('SELECT * FROM depositos WHERE id = ? AND empresa_id = ?')
    .get(entero(datos.deposito_id, 'depósito'), empresaId);
  if (!deposito) throw new Error('Depósito no encontrado');

  const cantidad = entero(datos.cantidad, 'cantidad', { min: -1000000, max: 1000000 });
  if (cantidad === 0) throw new Error('La cantidad debe ser distinta de cero');
  const actual = db.prepare('SELECT cantidad FROM stock WHERE producto_id = ? AND deposito_id = ?')
    .get(producto.id, deposito.id)?.cantidad ?? 0;
  if (actual + cantidad < 0) {
    throw new Error(`No puede dejar la existencia en negativo (hay ${actual} y se descuentan ${Math.abs(cantidad)})`);
  }
  db.prepare(
    `INSERT INTO stock (producto_id,deposito_id,cantidad) VALUES (?,?,?)
     ON CONFLICT(producto_id,deposito_id) DO UPDATE SET cantidad = cantidad + excluded.cantidad`,
  ).run(producto.id, deposito.id, cantidad);
  auditar(db, empresaId, usuarioId, 'stock.ajustado', 'producto', producto.id,
    `${producto.sku} · ${cantidad > 0 ? '+' : ''}${cantidad} en ${deposito.nombre}`);
  return { producto, deposito, cantidad, nuevo: actual + cantidad };
}

export function crearVendedor(db, empresaId, usuarioId, datos) {
  const nombre = texto(datos.nombre, 'nombre');
  const id = Number(db.prepare(
    'INSERT INTO vendedores (empresa_id,usuario_id,nombre,telefono,meta_mes_cents) VALUES (?,?,?,?,?)',
  ).run(empresaId, null, nombre, String(datos.telefono ?? '').trim() || null,
    entero(datos.meta_cents ?? 0, 'meta')).lastInsertRowid);
  auditar(db, empresaId, usuarioId, 'vendedor.creado', 'vendedor', id, nombre);
  return id;
}

export function crearUsuario(db, empresaId, actorId, datos) {
  const email = texto(datos.email, 'correo', { max: 160 }).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('El correo no tiene un formato válido');
  const nombre = texto(datos.nombre, 'nombre');
  const rol = String(datos.rol || '');
  if (!['admin', 'administracion', 'vendedor', 'despacho'].includes(rol)) throw new Error('Rol inválido');
  if (db.prepare('SELECT 1 FROM usuarios WHERE email = ?').get(email)) throw new Error('Ese correo ya está registrado');
  const problema = validarClave(datos.password);
  if (problema) throw new Error(problema);

  const id = Number(db.prepare(
    'INSERT INTO usuarios (empresa_id,email,nombre,rol,password_hash) VALUES (?,?,?,?,?)',
  ).run(empresaId, email, nombre, rol, hashPassword(datos.password)).lastInsertRowid);
  auditar(db, empresaId, actorId, 'usuario.creado', 'usuario', id, `${email} · ${rol}`);
  return id;
}

export function movimientosDe(db, empresaId, limite = 40) {
  return db.prepare(
    `SELECT m.*, c.nombre cuenta_nombre FROM movimientos m JOIN cuentas c ON c.id = m.cuenta_id
      WHERE m.empresa_id = ? ORDER BY m.fecha DESC, m.id DESC LIMIT ?`,
  ).all(empresaId, limite);
}

export { ESTADOS_PEDIDO };
