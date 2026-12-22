// Costear — datos de demostración deterministas.
// Ningún dato proviene de terceros: empresa, personas y cifras son ficticias.
import { randomBytes } from 'node:crypto';
import { openDb, tx, DB_PATH } from './db.js';
import { hoyISO, sumarDias, bsDesdeUsd, usdDesdeBs } from './domain.js';
import { hashPassword, verificarPassword } from './auth.js';

export { hashPassword, verificarPassword };

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r = rng(20261122);
const entre = (a, b) => a + Math.floor(r() * (b - a + 1));
const elegir = (arr) => arr[Math.floor(r() * arr.length)];

const HOY = hoyISO();
const TASA = 10000; // Bs 100,00 por USD — valor de DEMOSTRACIÓN, editable en Configuración

export function sembrar(db, { reset = false } = {}) {
  if (reset) {
    for (const t of ['movimientos', 'pagos', 'facturas', 'pedido_items', 'pedidos', 'stock',
      'precios', 'productos', 'depositos', 'clientes', 'tarifas', 'vendedores',
      'sesiones', 'usuarios', 'cuentas', 'auditoria', 'empresas']) {
      db.exec(`DELETE FROM ${t}`);
    }
    try { db.exec('DELETE FROM sqlite_sequence'); } catch { /* sin AUTOINCREMENT no existe */ }
  }

  const empresaId = tx(db, () => {
    const e = db.prepare(
      'INSERT INTO empresas (nombre, rif, ciudad, tasa_cents, tasa_fecha, creado_en) VALUES (?,?,?,?,?,?)',
    ).run('Distribuidora El Trigal, C.A.', 'J-40112233-7', 'Mérida', TASA, HOY, new Date().toISOString());
    const id = Number(e.lastInsertRowid);

    // --- usuarios -------------------------------------------------------
    const pass = hashPassword('demo1234');
    const uAdmin = Number(db.prepare(
      'INSERT INTO usuarios (empresa_id,email,nombre,rol,password_hash) VALUES (?,?,?,?,?)',
    ).run(id, 'admin@costear.local', 'Ana Rangel', 'admin', pass).lastInsertRowid);
    db.prepare('INSERT INTO usuarios (empresa_id,email,nombre,rol,password_hash) VALUES (?,?,?,?,?)')
      .run(id, 'cobranza@costear.local', 'Luis Paredes', 'administracion', pass);
    db.prepare('INSERT INTO usuarios (empresa_id,email,nombre,rol,password_hash) VALUES (?,?,?,?,?)')
      .run(id, 'despacho@costear.local', 'María Uzcátegui', 'despacho', pass);

    // --- vendedores -----------------------------------------------------
    const nombresVend = ['Carlos Méndez', 'Yulimar Rojas', 'José Contreras', 'Daniela Quintero'];
    const vend = nombresVend.map((n, i) => {
      const u = Number(db.prepare(
        'INSERT INTO usuarios (empresa_id,email,nombre,rol,password_hash) VALUES (?,?,?,?,?)',
      ).run(id, `vendedor${i + 1}@costear.local`, n, 'vendedor', pass).lastInsertRowid);
      return Number(db.prepare(
        'INSERT INTO vendedores (empresa_id,usuario_id,nombre,telefono,meta_mes_cents) VALUES (?,?,?,?,?)',
      ).run(id, u, n, `+58 414-${entre(1000000, 9999999)}`, entre(6000, 14000) * 100).lastInsertRowid);
    });

    // --- tarifas --------------------------------------------------------
    const tarifas = ['Lista', 'Mayor', 'Distribuidor'].map((n, i) => Number(db.prepare(
      'INSERT INTO tarifas (empresa_id,nombre,descuento_pct) VALUES (?,?,?)',
    ).run(id, n, [0, 8, 15][i]).lastInsertRowid));

    // --- clientes -------------------------------------------------------
    const nombresCli = [
      'Bodegón La Ceiba', 'Automercado Los Andes', 'Panadería El Trigal', 'Abastos Don Pedro',
      'Mini Market San Antonio', 'Comercial Tovar', 'Bodega El Vigía', 'Supermercado La Mesa',
      'Licorería El Pico', 'Charcutería Mérida', 'Abarrotes Doña Rosa', 'Autoservicio Ejido',
      'Bodegón Santa Cruz', 'Comercial Los Curos', 'Distribuidora Sur', 'Mercado Principal',
      'Bodega Tabay', 'Tienda La Parroquia',
    ];
    const clientes = nombresCli.map((nombre, i) => {
      const tarifa = elegir(tarifas);
      return Number(db.prepare(
        `INSERT INTO clientes (empresa_id,codigo,nombre,rif,telefono,email,direccion,tarifa_id,vendedor_id,dias_credito,limite_credito_cents)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(
        id, `CL-${String(i + 1).padStart(3, '0')}`, nombre,
        `V-${entre(8000000, 29999999)}-${entre(0, 9)}`,
        `+58 4${entre(12, 24)}-${entre(1000000, 9999999)}`,
        `compras${i + 1}@ejemplo.com`,
        `${elegir(['Av. Urdaneta', 'Calle 23', 'Av. Las Américas', 'Calle Sucre', 'Av. Andrés Bello'])} #${entre(1, 120)}, Mérida`,
        tarifa, elegir(vend), elegir([7, 15, 30]), elegir([500, 1000, 2000, 3000]) * 100,
      ).lastInsertRowid);
    });

    // --- depósitos ------------------------------------------------------
    const depositos = ['Depósito Principal', 'Sucursal Tovar', 'Sucursal El Vigía'].map((n, i) => Number(
      db.prepare('INSERT INTO depositos (empresa_id,nombre,tipo) VALUES (?,?,?)')
        .run(id, n, i === 0 ? 'principal' : 'sucursal').lastInsertRowid,
    ));

    // --- productos ------------------------------------------------------
    const catalogo = [
      ['ALI-001', 'Harina de maíz precocida 1 kg', 'Alimentos', 'UND', 0.72, 0.98, 80],
      ['ALI-002', 'Aceite de girasol 1 L', 'Alimentos', 'UND', 1.55, 2.15, 60],
      ['ALI-003', 'Arroz blanco 1 kg', 'Alimentos', 'UND', 0.88, 1.20, 90],
      ['ALI-004', 'Azúcar refinada 1 kg', 'Alimentos', 'UND', 0.75, 1.05, 70],
      ['ALI-005', 'Pasta larga 500 g', 'Alimentos', 'UND', 0.62, 0.89, 100],
      ['ALI-006', 'Café molido 250 g', 'Alimentos', 'UND', 1.80, 2.60, 45],
      ['ALI-007', 'Leche en polvo 900 g', 'Alimentos', 'UND', 4.20, 5.60, 30],
      ['ALI-008', 'Atún en lata 140 g', 'Alimentos', 'UND', 1.10, 1.55, 120],
      ['ALI-009', 'Caraotas negras 1 kg', 'Alimentos', 'UND', 0.95, 1.35, 50],
      ['ALI-010', 'Sal refinada 1 kg', 'Alimentos', 'UND', 0.35, 0.55, 40],
      ['ALI-011', 'Mayonesa 445 g', 'Alimentos', 'UND', 1.40, 1.95, 55],
      ['ALI-012', 'Salsa de tomate 397 g', 'Alimentos', 'UND', 0.80, 1.15, 65],
      ['LIM-001', 'Detergente en polvo 1 kg', 'Limpieza', 'UND', 1.65, 2.30, 60],
      ['LIM-002', 'Jabón en barra 250 g', 'Limpieza', 'UND', 0.45, 0.70, 150],
      ['LIM-003', 'Cloro 1 L', 'Limpieza', 'UND', 0.55, 0.85, 80],
      ['LIM-004', 'Desinfectante 1 L', 'Limpieza', 'UND', 1.20, 1.70, 50],
      ['LIM-005', 'Suavizante 1 L', 'Limpieza', 'UND', 1.35, 1.90, 45],
      ['HIG-001', 'Papel higiénico 4 rollos', 'Higiene', 'PAQ', 1.90, 2.65, 100],
      ['HIG-002', 'Shampoo 400 ml', 'Higiene', 'UND', 2.10, 2.95, 35],
      ['HIG-003', 'Cepillo dental', 'Higiene', 'UND', 0.60, 0.95, 120],
    ];
    const productos = catalogo.map(([sku, nombre, cat, unidad, costo, precio, minimo]) => {
      const pid = Number(db.prepare(
        `INSERT INTO productos (empresa_id,sku,nombre,categoria,unidad,costo_cents,precio_cents,stock_min)
         VALUES (?,?,?,?,?,?,?,?)`,
      ).run(id, sku, nombre, cat, unidad, Math.round(costo * 100), Math.round(precio * 100), minimo)
        .lastInsertRowid);
      // Precio por tarifa: lista, mayor (8% menos), distribuidor (15% menos)
      db.prepare('INSERT INTO precios (producto_id,tarifa_id,precio_cents) VALUES (?,?,?)')
        .run(pid, tarifas[0], Math.round(precio * 100));
      db.prepare('INSERT INTO precios (producto_id,tarifa_id,precio_cents) VALUES (?,?,?)')
        .run(pid, tarifas[1], Math.round(precio * 100 * 0.92));
      db.prepare('INSERT INTO precios (producto_id,tarifa_id,precio_cents) VALUES (?,?,?)')
        .run(pid, tarifas[2], Math.round(precio * 100 * 0.85));
      for (const [i, dep] of depositos.entries()) {
        const base = i === 0 ? entre(120, 520) : entre(0, 140);
        db.prepare('INSERT INTO stock (producto_id,deposito_id,cantidad) VALUES (?,?,?)').run(pid, dep, base);
      }
      return pid;
    });

    // --- cuentas --------------------------------------------------------
    const cuentas = [
      ['Banco Mercantil · USD', 'banco', 'USD', 1850000],
      ['Zelle', 'zelle', 'USD', 430000],
      ['Banco de Venezuela · Bs', 'banco', 'VES', 240000000],
      ['Caja principal · Bs', 'caja', 'VES', 18500000],
    ].map(([nombre, tipo, moneda, saldo]) => Number(db.prepare(
      'INSERT INTO cuentas (empresa_id,nombre,tipo,moneda,saldo_inicial_cents) VALUES (?,?,?,?,?)',
    ).run(id, nombre, tipo, moneda, saldo).lastInsertRowid));

    // --- facturas y pagos (últimos 6 meses) -----------------------------
    let nFact = 0;
    let nPago = 0;
    for (let mesAtras = 5; mesAtras >= 0; mesAtras--) {
      const cantidad = entre(10, 16);
      for (let k = 0; k < cantidad; k++) {
        const clienteIdx = entre(0, clientes.length - 1);
        const clienteId = clientes[clienteIdx];
        const cli = db.prepare('SELECT * FROM clientes WHERE id = ?').get(clienteId);
        const vendedorId = cli.vendedor_id;
        const dia = entre(1, 26);
        const [y, m] = HOY.split('-').map(Number);
        const d = new Date(Date.UTC(y, m - 1 - mesAtras, dia));
        const emision = d.toISOString().slice(0, 10);
        if (emision > HOY) continue;
        const vencimiento = sumarDias(emision, cli.dias_credito);
        const nItems = entre(1, 4);
        const items = [];
        let subtotal = 0;
        for (let it = 0; it < nItems; it++) {
          const p = elegir(productos);
          const precio = db.prepare(
            'SELECT precio_cents FROM precios WHERE producto_id = ? AND tarifa_id = ?',
          ).get(p, cli.tarifa_id)?.precio_cents ?? 100;
          const cant = entre(2, 30);
          const total = precio * cant;
          subtotal += total;
          items.push([p, cant, precio, total]);
        }
        if (subtotal <= 0) continue;
        nFact += 1;
        const numero = `FACT-${String(nFact).padStart(4, '0')}`;
        const fid = Number(db.prepare(
          `INSERT INTO facturas (empresa_id,numero,cliente_id,pedido_id,vendedor_id,emision,vencimiento,tasa_cents,total_cents,saldo_cents,estado)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        ).run(id, numero, clienteId, null, vendedorId, emision, vencimiento, TASA, subtotal, subtotal, 'vigente')
          .lastInsertRowid);

        // Estado de cobro: 45% pagada, 20% abono parcial, 10% por verificar, 25% pendiente
        const suerte = r();
        let pagadoUsd = 0;
        if (suerte < 0.45 || (suerte >= 0.45 && suerte < 0.65)) {
          const completo = suerte < 0.45;
          const fraccion = completo ? 1 : 0.4 + r() * 0.3;
          const montoUsd = Math.round(subtotal * fraccion);
          const enBs = r() < 0.6;
          const moneda = enBs ? 'VES' : 'USD';
          const monto = enBs ? bsDesdeUsd(montoUsd, TASA) : montoUsd;
          const estado = suerte >= 0.55 && suerte < 0.65 && !completo ? 'por_verificar' : 'verificado';
          const fechaPago = sumarDias(emision, entre(1, Math.max(2, cli.dias_credito)));
          if (fechaPago <= HOY) {
            nPago += 1;
            const pagoId = Number(db.prepare(
              `INSERT INTO pagos (empresa_id,factura_id,cliente_id,fecha,moneda,monto_cents,tasa_cents,monto_usd_cents,referencia,banco,estado,verificado_por,verificado_en)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            ).run(
              id, fid, clienteId, fechaPago, moneda, monto, TASA,
              moneda === 'VES' ? usdDesdeBs(monto, TASA) : monto,
              `${elegir(['REF', 'TRF', 'PAGO'])}-${entre(100000, 999999)}`,
              elegir(['Mercantil', 'Banesco', 'BdV', 'Zelle', 'Provincial']),
              estado, estado === 'verificado' ? uAdmin : null,
              estado === 'verificado' ? new Date().toISOString() : null,
            ).lastInsertRowid);
            if (estado === 'verificado') {
              const p = db.prepare('SELECT monto_usd_cents FROM pagos WHERE id = ?').get(pagoId);
              pagadoUsd = p.monto_usd_cents;
              const cuenta = moneda === 'VES' ? cuentas[2] : cuentas[0];
              db.prepare(
                `INSERT INTO movimientos (empresa_id,cuenta_id,fecha,tipo,moneda,monto_cents,descripcion,pago_id,factura_id)
                 VALUES (?,?,?,?,?,?,?,?,?)`,
              ).run(id, cuenta, fechaPago, 'ingreso', moneda, monto, `Cobro ${numero} · ${cli.nombre}`, pagoId, fid);
            }
          }
        }
        const saldo = Math.max(0, subtotal - pagadoUsd);
        db.prepare('UPDATE facturas SET saldo_cents = ?, estado = ? WHERE id = ?')
          .run(saldo, saldo === 0 ? 'pagada' : 'vigente', fid);
        void items;
      }
    }

    // --- pedidos recientes ----------------------------------------------
    const estados = ['borrador', 'aprobado', 'despachado', 'entregado', 'anulado'];
    for (let i = 0; i < 12; i++) {
      const clienteId = elegir(clientes);
      const cli = db.prepare('SELECT * FROM clientes WHERE id = ?').get(clienteId);
      const fecha = sumarDias(HOY, -entre(0, 20));
      const items = [];
      let subtotal = 0;
      for (let it = 0; it < entre(1, 3); it++) {
        const p = elegir(productos);
        const precio = db.prepare('SELECT precio_cents FROM precios WHERE producto_id=? AND tarifa_id=?')
          .get(p, cli.tarifa_id).precio_cents;
        const cant = entre(3, 25);
        subtotal += precio * cant;
        items.push([p, cant, precio, precio * cant]);
      }
      const estado = i < 3 ? 'aprobado' : elegir(estados);
      const pid = Number(db.prepare(
        `INSERT INTO pedidos (empresa_id,numero,cliente_id,vendedor_id,fecha,estado,tasa_cents,subtotal_cents,total_cents,notas,creado_por,creado_en)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(id, `PED-${String(i + 1).padStart(4, '0')}`, clienteId, cli.vendedor_id, fecha, estado,
        TASA, subtotal, subtotal, null, uAdmin, new Date().toISOString()).lastInsertRowid);
      for (const [p, cant, precio, total] of items) {
        db.prepare('INSERT INTO pedido_items (pedido_id,producto_id,cantidad,precio_cents,total_cents) VALUES (?,?,?,?,?)')
          .run(pid, p, cant, precio, total);
      }
    }

    db.prepare('INSERT INTO auditoria (empresa_id,usuario_id,accion,entidad,entidad_id,detalle,creado_en) VALUES (?,?,?,?,?,?,?)')
      .run(id, uAdmin, 'sistema.inicializado', 'empresa', id, 'Carga de datos de demostración', new Date().toISOString());

    return id;
  });

  return empresaId;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const reset = process.argv.includes('--reset');
  const db = openDb();
  const id = sembrar(db, { reset });
  const cuenta = (t) => db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;
  console.log(`Base: ${DB_PATH}`);
  console.log(`Empresa demo #${id}`);
  for (const t of ['productos', 'clientes', 'facturas', 'pagos', 'pedidos', 'vendedores']) {
    console.log(`  ${t.padEnd(12)} ${cuenta(t)}`);
  }
  db.close();
}
