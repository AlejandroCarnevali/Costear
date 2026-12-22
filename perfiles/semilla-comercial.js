  // Semilla de la edición COMERCIAL.
  // Un comercio que compra y vende mercancía: sin pedidos, sin reparto y sin
  // flota. Todo el historial nace como factura de venta, de contado o a crédito.
  function semillaPerfil(util) {
    const r = util.r;
    const entre = util.entre;
    const elegir = util.elegir;
    const HOY = util.HOY;
    const TASA = util.TASA;

    const empresa = {
      nombre: 'Comercial Los Andes, C.A.', rif: 'J-40226781-5', ciudad: 'Mérida',
      tasa_cents: TASA, tasa_fecha: HOY, iva_pct: 16,
      tasa_fuente: 'manual',
      eur_cents: 10900, eur_fecha: HOY, eur_fuente: 'manual',
      usdt_cents: 10500, usdt_fecha: HOY, usdt_fuente: 'manual',
      fuentes: {
        usd: 'https://ve.dolarapi.com/v1/dolares/oficial',
        eur: 'https://ve.dolarapi.com/v1/euros/oficial',
        usdt: 'https://ve.dolarapi.com/v1/dolares/paralelo',
      },
    };

    // Dos niveles de precio: detal y mayor. No hay tarifa de distribuidor
    // porque esta empresa no distribuye.
    const tarifas = [
      { id: 1, nombre: 'Detal', descuento_pct: 0 },
      { id: 2, nombre: 'Mayor', descuento_pct: 8 },
    ];

    const depositos = [
      { id: 1, nombre: 'Depósito principal' },
      { id: 2, nombre: 'Mostrador' },
    ];

    const vendedores = ['María Fernández', 'Jorge Rangel', 'Andreína Silva'].map(function (n, i) {
      return {
        id: i + 1, nombre: n, telefono: '+58 414-' + entre(1000000, 9999999),
        meta_mes_cents: entre(4000, 9000) * 100, activo: 1,
      };
    });

    const nombresCli = [
      'Constructora El Páramo, C.A.', 'Taller Mecánico San José', 'Condominio Los Cedros',
      'Panadería La Espiga', 'Hostería La Montaña', 'Inversiones Tovar',
      'Escuela Rivas Dávila', 'Clínica Santa Bárbara', 'Restaurante Doña Elvira',
      'Finca La Verdosa', 'Transporte Andino', 'Fundaciones del Sur',
      'Hotel Plaza Ejido', 'Residencias El Vergel', 'Agropecuaria Tabay', 'Bodegón El Trigal',
    ];
    const clientes = nombresCli.map(function (nombre, i) {
      return {
        id: i + 1, codigo: 'CL-' + String(i + 1).padStart(3, '0'), nombre: nombre,
        rif: 'J-' + entre(30000000, 39999999) + '-' + entre(0, 9),
        telefono: '+58 4' + entre(12, 24) + '-' + entre(1000000, 9999999),
        email: 'compras' + (i + 1) + '@ejemplo.com',
        direccion: elegir(['Av. Urdaneta', 'Calle 23', 'Av. Las Américas', 'Calle Sucre']) + ' #' + entre(1, 120) + ', Mérida',
        tarifa_id: elegir([1, 1, 1, 2]), vendedor_id: elegir([1, 2, 3]),
        dias_credito: elegir([0, 7, 15, 30]),
        limite_credito_cents: elegir([300, 600, 1200, 2500]) * 100, activo: 1,
      };
    });

    const catalogo = [
      ['FER-001', 'Cemento gris 42,5 kg', 'Construcción', 'SACO', 4.80, 6.90, 60],
      ['FER-002', 'Cabilla 3/8 x 12 m', 'Construcción', 'UND', 6.20, 8.50, 50],
      ['FER-003', 'Alambre de amarre 1 kg', 'Construcción', 'UND', 1.10, 1.70, 80],
      ['FER-004', 'Arena lavada (saco)', 'Construcción', 'SACO', 1.40, 2.10, 90],
      ['FER-005', 'Bloque de arcilla', 'Construcción', 'UND', 0.55, 0.85, 200],
      ['FER-006', 'Pego cerámico 25 kg', 'Construcción', 'SACO', 4.10, 5.80, 45],
      ['ELE-001', 'Cable THW 12 AWG (metro)', 'Eléctrico', 'M', 0.42, 0.68, 300],
      ['ELE-002', 'Tomacorriente doble', 'Eléctrico', 'UND', 1.20, 1.95, 75],
      ['ELE-003', 'Breaker 20 A', 'Eléctrico', 'UND', 3.40, 5.20, 40],
      ['ELE-004', 'Bombillo LED 9 W', 'Eléctrico', 'UND', 1.05, 1.80, 150],
      ['ELE-005', 'Cinta aislante', 'Eléctrico', 'UND', 0.35, 0.65, 120],
      ['PLO-001', 'Tubería PVC 1/2 x 3 m', 'Plomería', 'UND', 0.95, 1.55, 100],
      ['PLO-002', 'Codo PVC 1/2', 'Plomería', 'UND', 0.18, 0.35, 250],
      ['PLO-003', 'Llave de chorro', 'Plomería', 'UND', 3.80, 5.60, 35],
      ['PLO-004', 'Tanque de agua 100 L', 'Plomería', 'UND', 22.00, 32.00, 15],
      ['PIN-001', 'Pintura blanca 1 galón', 'Pintura', 'GAL', 8.40, 18.90, 50],
      ['PIN-002', 'Brocha 3 pulgadas', 'Pintura', 'UND', 1.10, 1.90, 70],
      ['PIN-003', 'Rodillo 9 pulgadas', 'Pintura', 'UND', 1.60, 2.70, 55],
      ['HER-001', 'Martillo 16 oz', 'Herramientas', 'UND', 4.20, 6.80, 30],
      ['HER-002', 'Juego de destornilladores', 'Herramientas', 'JGO', 3.60, 5.90, 25],
      ['HER-003', 'Cinta métrica 5 m', 'Herramientas', 'UND', 1.35, 2.30, 45],
      ['LIM-001', 'Detergente en polvo 1 kg', 'Limpieza', 'UND', 1.25, 1.95, 80],
      ['BEB-001', 'Agua potable 5 L', 'Bebidas', 'UND', 0.55, 1.20, 60],
      ['BEB-002', 'Hielo en bolsa 2 kg', 'Bebidas', 'UND', 0.45, 0.80, 40],
    ];

    const productos = [];
    const precios = [];
    const stock = [];
    // Agua y hielo se facturan exentos, como en el comercio de barrio.
    const EXENTOS = ['BEB-001', 'BEB-002'];
    catalogo.forEach(function (fila, i) {
      const id = i + 1;
      const precio = Math.round(fila[5] * 100);
      productos.push({
        id: id, sku: fila[0], nombre: fila[1], categoria: fila[2], unidad: fila[3],
        costo_cents: Math.round(fila[4] * 100), precio_cents: precio, stock_min: fila[6], activo: 1,
        exento: EXENTOS.indexOf(fila[0]) >= 0 ? 1 : 0,
      });
      tarifas.forEach(function (t) {
        precios.push({ producto_id: id, tarifa_id: t.id, precio_cents: Math.round(precio * (1 - t.descuento_pct / 100)) });
      });
      depositos.forEach(function (d, j) {
        stock.push({ producto_id: id, deposito_id: d.id, cantidad: j === 0 ? entre(60, 320) : entre(5, 45) });
      });
    });

    const cuentas = [
      { id: 1, nombre: 'Banco Mercantil · USD', tipo: 'banco', moneda: 'USD', saldo_inicial_cents: 1250000 },
      { id: 2, nombre: 'Zelle', tipo: 'zelle', moneda: 'USD', saldo_inicial_cents: 280000 },
      { id: 3, nombre: 'Banco de Venezuela · Bs', tipo: 'banco', moneda: 'VES', saldo_inicial_cents: 180000000 },
      { id: 4, nombre: 'Caja principal · Bs', tipo: 'caja', moneda: 'VES', saldo_inicial_cents: 12000000 },
    ];

    const facturas = [];
    const factura_items = [];
    const pagos = [];
    const movimientos = [];
    const ventas_pos = [];
    let nFact = 0;
    let nPago = 0;

    for (let mesAtras = 5; mesAtras >= 0; mesAtras--) {
      const cantidad = entre(9, 14);
      for (let k = 0; k < cantidad; k++) {
        const cli = clientes[entre(0, clientes.length - 1)];
        const dia = entre(1, 26);
        const yy = Number(HOY.slice(0, 4));
        const mm = Number(HOY.slice(5, 7));
        const emision = new Date(Date.UTC(yy, mm - 1 - mesAtras, dia)).toISOString().slice(0, 10);
        if (emision > HOY) continue;

        let total = 0;
        let ivaTotal = 0;
        let costoTotal = 0;
        const itemsFactura = [];
        for (let it = 0, nItems = entre(1, 4); it < nItems; it++) {
          const p = productos[entre(0, productos.length - 1)];
          const precio = precios.find(function (x) {
            return x.producto_id === p.id && x.tarifa_id === cli.tarifa_id;
          }).precio_cents;
          const cant = entre(1, 20);
          total += precio * cant;
          ivaTotal += p.exento ? 0 : Math.round(precio * cant * 16 / 100);
          costoTotal += p.costo_cents * cant;
          itemsFactura.push({
            producto_id: p.id, cantidad: cant, precio_cents: precio,
            costo_cents: p.costo_cents, total_cents: precio * cant,
          });
        }
        if (total <= 0) continue;
        const totalFactura = total + ivaTotal;

        nFact += 1;
        const contado = r() < 0.45;
        const vencimiento = contado ? emision : sumarDias(emision, Math.max(0, cli.dias_credito));
        const factura = {
          id: nFact, numero: 'FACT-' + String(nFact).padStart(4, '0'),
          cliente_id: cli.id, vendedor_id: cli.vendedor_id, emision: emision, vencimiento: vencimiento,
          tasa_cents: TASA, base_cents: total, iva_cents: ivaTotal, iva_pct: 16,
          total_cents: totalFactura, saldo_cents: totalFactura, estado: 'vigente',
          costo_cents: costoTotal, pedido_id: null, contado: contado ? 1 : 0,
          condicion: contado ? 'contado' : 'credito', notas: '',
        };
        itemsFactura.forEach(function (item) {
          factura_items.push({
            id: factura_items.length + 1, factura_id: nFact, producto_id: item.producto_id,
            cantidad: item.cantidad, precio_cents: item.precio_cents, costo_cents: item.costo_cents,
            total_cents: item.total_cents,
          });
        });

        if (contado) {
          factura.saldo_cents = 0;
          factura.estado = 'pagada';
          const cuenta = cuentas[r() < 0.6 ? 3 : 1];
          const monto = cuenta.moneda === 'VES' ? bsDesdeUsd(totalFactura, TASA) : totalFactura;
          movimientos.push({
            id: movimientos.length + 1, cuenta_id: cuenta.id, fecha: emision, tipo: 'ingreso',
            moneda: cuenta.moneda, monto_cents: monto,
            descripcion: 'Venta ' + factura.numero + ' · ' + cli.nombre,
            pago_id: null, factura_id: factura.id, gasto_id: null,
          });
          if (emision === HOY) {
            ventas_pos.push({
              id: ventas_pos.length + 1, turno_id: 3, factura_id: factura.id,
              fecha: emision, total_cents: totalFactura,
            });
          }
        } else {
          const suerte = r();
          let pagadoUsd = 0;
          if (suerte < 0.58) {
            const completo = suerte < 0.36;
            const montoUsd = Math.round(totalFactura * (completo ? 1 : 0.35 + r() * 0.3));
            const enBs = r() < 0.6;
            const moneda = enBs ? 'VES' : 'USD';
            const monto = enBs ? bsDesdeUsd(montoUsd, TASA) : montoUsd;
            const porVerificar = !completo && r() < 0.35;
            const fecha = sumarDias(emision, entre(1, Math.max(2, cli.dias_credito)));
            if (fecha <= HOY) {
              nPago += 1;
              const pago = {
                id: nPago, factura_id: factura.id, cliente_id: cli.id, fecha: fecha,
                moneda: moneda, monto_cents: monto, tasa_cents: TASA,
                monto_usd_cents: moneda === 'VES' ? usdDesdeBs(monto, TASA) : monto,
                referencia: elegir(['REF', 'TRF', 'PAGO']) + '-' + entre(100000, 999999),
                banco: elegir(['Mercantil', 'Banesco', 'BdV', 'Zelle', 'Provincial']),
                estado: porVerificar ? 'por_verificar' : 'verificado',
              };
              pagos.push(pago);
              if (!porVerificar) {
                pagadoUsd = pago.monto_usd_cents;
                movimientos.push({
                  id: movimientos.length + 1, cuenta_id: moneda === 'VES' ? 3 : 1, fecha: fecha,
                  tipo: 'ingreso', moneda: moneda, monto_cents: monto,
                  descripcion: 'Cobro ' + factura.numero + ' · ' + cli.nombre,
                  pago_id: pago.id, factura_id: factura.id,
                });
              }
            }
          }
          factura.saldo_cents = Math.max(0, totalFactura - pagadoUsd);
          factura.estado = factura.saldo_cents === 0 ? 'pagada' : 'vigente';
        }
        facturas.push(factura);
      }
    }

    // En la edición comercial no existen pedidos: la venta nace facturada.
    const pedidos = [];
    const pedido_items = [];

    const proveedores = [
      ['Ferretería Central, C.A.', 'J-30445566-1', '0414-1112233', 'Luis Pérez', 30],
      ['Cementos Andinos', 'J-30998877-2', '0412-3334455', 'Ana Gómez', 15],
      ['Eléctricos del Sur', 'J-30011224-5', '0416-5556677', 'Pedro Rivas', 30],
      ['Plásticos Mérida', 'J-31234568-9', '0424-7778899', 'María Díaz', 30],
      ['Pinturas Andinas', 'J-31567891-3', '0414-9990011', 'José Mora', 7],
      ['Importadora La Rueda', 'J-31876544-6', '0412-1234567', 'Carlos Ruiz', 45],
      ['Distribuidora Ferretera Tovar', 'J-32112234-1', '0416-7654321', 'Laura Sánchez', 30],
      ['Servicios Eléctricos Mérida', 'J-32443323-2', '0424-2468013', 'Rafael Núñez', 15],
    ].map(function (f, i) {
      return { id: i + 1, nombre: f[0], rif: f[1], telefono: f[2], contacto: f[3], dias_credito: f[4], activo: 1 };
    });

    const categorias_gasto = [
      ['Alquiler', 'fijo'], ['Nómina', 'fijo'], ['Servicios básicos', 'fijo'], ['Impuestos', 'fijo'],
      ['Transporte', 'variable'], ['Publicidad', 'variable'], ['Mantenimiento', 'variable'], ['Suministros', 'variable'],
    ].map(function (f, i) { return { id: i + 1, nombre: f[0], tipo: f[1] }; });

    const gastos_fijos = [
      { id: 1, categoria_id: 1, descripcion: 'Alquiler del local', monto_cents: 260000, dia: 5 },
      { id: 2, categoria_id: 2, descripcion: 'Nómina administrativa', monto_cents: 780000, dia: 30 },
      { id: 3, categoria_id: 3, descripcion: 'Electricidad y agua', monto_cents: 150000, dia: 15 },
      { id: 4, categoria_id: 4, descripcion: 'IVA e impuestos municipales', monto_cents: 170000, dia: 20 },
    ];

    const YY = Number(HOY.slice(0, 4));
    const MM = Number(HOY.slice(5, 7));
    const gastos = [];
    for (let mesAtras = 2; mesAtras >= 0; mesAtras--) {
      const cuantos = entre(4, 6);
      for (let k = 0; k < cuantos; k++) {
        const cat = categorias_gasto[entre(0, categorias_gasto.length - 1)];
        const fecha = new Date(Date.UTC(YY, MM - 1 - mesAtras, entre(1, 26))).toISOString().slice(0, 10);
        if (fecha > HOY) continue;
        const montoUsd = entre(35, 850) * 100;
        const enBs = r() < 0.7;
        const moneda = enBs ? 'VES' : 'USD';
        const monto = enBs ? bsDesdeUsd(montoUsd, TASA) : montoUsd;
        const estado = mesAtras === 0
          ? elegir(['pagado', 'aprobado', 'por_aprobar', 'pagado'])
          : elegir(['pagado', 'pagado', 'rechazado']);
        const prov = proveedores[entre(0, proveedores.length - 1)];
        const gasto = {
          id: gastos.length + 1, numero: 'GAS-' + String(gastos.length + 1).padStart(4, '0'),
          fecha: fecha, categoria_id: cat.id, proveedor_id: prov.id,
          descripcion: cat.nombre + ' · ' + prov.nombre,
          moneda: moneda, monto_cents: monto, tasa_cents: TASA,
          monto_usd_cents: moneda === 'VES' ? usdDesdeBs(monto, TASA) : monto,
          estado: estado, cuenta_id: null, referencia: '',
        };
        if (estado === 'pagado') {
          const cuenta = cuentas.find(function (c) { return c.moneda === moneda; });
          gasto.cuenta_id = cuenta.id;
          movimientos.push({
            id: movimientos.length + 1, cuenta_id: cuenta.id, fecha: fecha, tipo: 'egreso',
            moneda: moneda, monto_cents: monto,
            descripcion: 'Gasto ' + gasto.numero + ' · ' + cat.nombre,
            pago_id: null, factura_id: null, gasto_id: gasto.id,
          });
        }
        gastos.push(gasto);
      }
    }

    const MES_ACTUAL = HOY.slice(0, 7);
    const montosPresupuesto = [260000, 780000, 150000, 170000, 120000, 180000, 100000, 80000];
    const presupuestos = categorias_gasto.map(function (c) {
      return { categoria_id: c.id, mes: MES_ACTUAL, monto_cents: montosPresupuesto[c.id - 1] || 100000 };
    });

    const compras = [];
    const compra_items = [];
    const pagos_proveedor = [];
    const estadosCompra = ['recibida', 'recibida', 'pagada', 'borrador'];

    for (let i = 0; i < 4; i++) {
      const prov = proveedores[i];
      let totalCompra = 0;
      let ivaCompra = 0;
      const filasCompra = [];
      for (let k = 0; k < entre(2, 4); k++) {
        const p = productos[entre(0, productos.length - 1)];
        const cant = entre(15, 90);
        filasCompra.push({
          producto_id: p.id, cantidad: cant, costo_cents: p.costo_cents,
          total_cents: p.costo_cents * cant,
        });
        totalCompra += p.costo_cents * cant;
        ivaCompra += p.exento ? 0 : Math.round(p.costo_cents * cant * 16 / 100);
      }
      const totalConIva = totalCompra + ivaCompra;
      const fechaCompra = sumarDias(HOY, -entre(5, 40));
      const compra = {
        id: i + 1, numero: 'OC-' + String(i + 1).padStart(4, '0'), proveedor_id: prov.id,
        fecha: fechaCompra, estado: estadosCompra[i], tasa_cents: TASA,
        base_cents: totalCompra, iva_cents: ivaCompra, total_cents: totalConIva, notas: '',
      };
      compras.push(compra);
      filasCompra.forEach(function (f) {
        compra_items.push({
          id: compra_items.length + 1, compra_id: compra.id, producto_id: f.producto_id,
          cantidad: f.cantidad, costo_cents: f.costo_cents, total_cents: f.total_cents,
        });
      });
      if (compra.estado === 'pagada') {
        const fechaPago = sumarDias(fechaCompra, 3);
        pagos_proveedor.push({
          id: pagos_proveedor.length + 1, compra_id: compra.id, fecha: fechaPago,
          monto_cents: totalConIva, moneda: 'USD', monto_usd_cents: totalConIva, cuenta_id: 1,
        });
        movimientos.push({
          id: movimientos.length + 1, cuenta_id: 1, fecha: fechaPago, tipo: 'egreso',
          moneda: 'USD', monto_cents: totalConIva,
          descripcion: 'Pago ' + compra.numero + ' · ' + prov.nombre,
          pago_id: null, factura_id: null, gasto_id: null,
        });
      }
    }

    const consumidor = {
      id: clientes.length + 1, codigo: 'CL-000', nombre: 'Consumidor final', rif: 'V-00000000-0',
      telefono: '', email: '', direccion: 'Venta de mostrador', tarifa_id: 1, vendedor_id: null,
      dias_credito: 0, limite_credito_cents: 0, activo: 1,
    };
    clientes.push(consumidor);

    const cajas = [
      { id: 1, nombre: 'Caja mostrador · Bs', cuenta_id: 3, moneda: 'VES' },
      { id: 2, nombre: 'Caja mostrador · USD', cuenta_id: 1, moneda: 'USD' },
    ];

    const movimientos_inventario = [];
    const turnos = [
      { id: 1, caja_id: 1, fecha_apertura: sumarDias(HOY, -2), monto_apertura_cents: bsDesdeUsd(6000, TASA), estado: 'cerrada', rol: 'cajero' },
      { id: 2, caja_id: 1, fecha_apertura: sumarDias(HOY, -1), monto_apertura_cents: bsDesdeUsd(6000, TASA), estado: 'cerrada', rol: 'cajero' },
      { id: 3, caja_id: 1, fecha_apertura: HOY, monto_apertura_cents: bsDesdeUsd(6000, TASA), estado: 'abierta', rol: 'cajero' },
    ];

    function asentarInventario(fecha, productoId, cantidad, tipo, motivo, referencia) {
      movimientos_inventario.push({
        id: movimientos_inventario.length + 1, fecha: fecha, producto_id: productoId,
        tipo: tipo, cantidad: cantidad, motivo: motivo, referencia: referencia,
      });
    }

    turnos.forEach(function (t) {
      if (t.estado !== 'cerrada') return;
      const ventas = ventas_pos.filter(function (v) { return v.turno_id === t.id; });
      const total = ventas.reduce(function (s, v) { return s + v.total_cents; }, 0);
      const sistema = t.monto_apertura_cents + total;
      t.fecha_cierre = t.fecha_apertura;
      t.monto_sistema_cents = sistema;
      t.monto_declarado_cents = sistema - entre(-2, 2) * 100;
      t.diferencia_cents = t.monto_declarado_cents - sistema;
    });

    compras.forEach(function (c) {
      if (c.estado === 'borrador') return;
      compra_items.filter(function (i) { return i.compra_id === c.id; }).forEach(function (item) {
        asentarInventario(c.fecha, item.producto_id, item.cantidad, 'entrada', 'compra', c.numero);
      });
    });

    facturas.forEach(function (f) {
      factura_items.filter(function (i) { return i.factura_id === f.id; }).forEach(function (item) {
        asentarInventario(f.emision, item.producto_id, item.cantidad, 'salida', 'venta', f.numero);
      });
    });

    const devoluciones = [];
    const conSaldo = facturas.filter(function (f) { return f.saldo_cents > 2000 && !f.contado; });
    conSaldo.slice(0, 2).forEach(function (f, idx) {
      const linea = factura_items.find(function (i) { return i.factura_id === f.id; });
      if (!linea) return;
      const cant = Math.max(1, Math.floor(linea.cantidad / 2));
      const baseDev = linea.precio_cents * cant;
      const prod = productos.find(function (p) { return p.id === linea.producto_id; });
      const ivaDev = prod && prod.exento ? 0 : Math.round(baseDev * 16 / 100);
      const totalDev = Math.min(baseDev + ivaDev, f.saldo_cents);
      f.saldo_cents -= totalDev;
      if (f.saldo_cents === 0) f.estado = 'pagada';
      const fila = stock.find(function (s) { return s.producto_id === linea.producto_id && s.deposito_id === 1; });
      if (fila) fila.cantidad += cant;
      // La devolución se fecha con su pedido: así no mueve el IVA de otro mes.
      asentarInventario(f.emision, linea.producto_id, cant, 'entrada', 'devolucion_venta', f.numero);
      devoluciones.push({
        id: devoluciones.length + 1, numero: 'DEV-' + String(devoluciones.length + 1).padStart(4, '0'),
        tipo: 'venta', fecha: f.emision, factura_id: f.id, compra_id: null,
        cliente_id: f.cliente_id, proveedor_id: null, motivo: 'Producto en mal estado',
        base_cents: baseDev, iva_cents: ivaDev, total_cents: totalDev, estado: 'aprobada',
        items: [{ producto_id: linea.producto_id, cantidad: cant, precio_cents: linea.precio_cents }],
      });
    });

    const compraDev = compras.find(function (c) { return c.estado === 'recibida'; });
    if (compraDev) {
      const linea = compra_items.find(function (i) { return i.compra_id === compraDev.id; });
      if (linea) {
        const cant = Math.max(1, Math.floor(linea.cantidad / 4));
        const baseDev = linea.costo_cents * cant;
        const prod = productos.find(function (p) { return p.id === linea.producto_id; });
        const ivaDev = prod && prod.exento ? 0 : Math.round(baseDev * 16 / 100);
        asentarInventario(compraDev.fecha, linea.producto_id, cant, 'salida', 'devolucion_compra', compraDev.numero);
        const fila = stock.find(function (s) { return s.producto_id === linea.producto_id && s.deposito_id === 1; });
        if (fila) fila.cantidad = Math.max(0, fila.cantidad - cant);
        devoluciones.push({
          id: devoluciones.length + 1, numero: 'DEV-' + String(devoluciones.length + 1).padStart(4, '0'),
          tipo: 'compra', fecha: compraDev.fecha, factura_id: null, compra_id: compraDev.id,
          cliente_id: null, proveedor_id: compraDev.proveedor_id, motivo: 'Mercancía no conforme',
          base_cents: baseDev, iva_cents: ivaDev, total_cents: baseDev + ivaDev, estado: 'aprobada',
          items: [{ producto_id: linea.producto_id, cantidad: cant, costo_cents: linea.costo_cents }],
        });
      }
    }

    const nomina_param = {
      sueldo_minimo_cents: 13000, bono_alimentacion_cents: 4500,
      lunes: 5, semanas: 52, meses: 12, trimestre: 4, dias_mes: 30,
      dias_utilidades: 75, dias_vacaciones_por_mes: 2, dias_bono_vacacional: 30,
      dias_prestaciones_anio: 60, dias_prestaciones_adicionales: 2,
      horas_jornada: 8, factor_nocturno: 130, factor_extra: 150, factor_feriado: 150,
      ivss_trab: 400, ivss_patron: 900, rpe_trab: 50, rpe_patron: 200,
      faov_trab: 100, faov_patron: 200, inces_trab: 50, inces_patron: 200,
    };

    const empleados = [
      ['Ana Rangel', 'V-14.235.678', 'Administradora', '2020-08-01', 420],
      ['Luis Paredes', 'V-16.887.412', 'Jefe de almacén', '2021-03-15', 340],
      ['María Uzcátegui', 'V-18.442.905', 'Cajera', '2020-10-01', 300],
      ['Carlos Méndez', 'V-12.664.301', 'Vendedor de mostrador', '2022-05-01', 300],
      ['Yulimar Rojas', 'V-19.775.842', 'Cajera', '2022-05-01', 300],
      ['José Contreras', 'V-15.320.119', 'Vigilante', '2023-02-01', 260],
    ].map(function (f, i) {
      return {
        id: i + 1, nombre: f[0], cedula: f[1], cargo: f[2], fecha_ingreso: f[3],
        salario_cents: f[4] * 100, horas_nocturnas: 0, horas_extra: 0, dias_feriados: 0,
        bonos_cents: 0, comisiones_cents: 0, activo: 1,
      };
    });

    const usuarios = [
      { id: 1, nombre: 'Alejandro Carnevali', email: 'alejandro@losandes.com', rol: 'admin', activo: 1 },
      { id: 2, nombre: 'Laura Ortiz', email: 'laura@losandes.com', rol: 'administracion', activo: 1 },
      { id: 3, nombre: 'Carlos Méndez', email: 'carlos@losandes.com', rol: 'cajero', activo: 1 },
    ];

    const tareas = [
      { id: 1, titulo: 'Revisar existencia de cemento', detalle: 'Queda poco en el depósito principal.', responsable_id: 2, fecha: sumarDias(HOY, -2), hora: '09:00', prioridad: 'alta', recordatorio: 1, estado: 'pendiente', creado: sumarDias(HOY, -5), completado: '' },
      { id: 2, titulo: 'Cobrar a Constructora El Páramo', detalle: 'Factura vencida de la quincena.', responsable_id: 1, fecha: HOY, hora: '08:30', prioridad: 'alta', recordatorio: 1, estado: 'pendiente', creado: sumarDias(HOY, -1), completado: '' },
      { id: 3, titulo: 'Llamar a Pinturas Andinas', detalle: 'Confirmar la próxima entrega.', responsable_id: 1, fecha: sumarDias(HOY, 1), hora: '10:00', prioridad: 'media', recordatorio: 0, estado: 'pendiente', creado: HOY, completado: '' },
      { id: 4, titulo: 'Actualizar precios de la tarifa mayor', detalle: '', responsable_id: 2, fecha: sumarDias(HOY, 3), hora: '', prioridad: 'media', recordatorio: 0, estado: 'pendiente', creado: HOY, completado: '' },
      { id: 5, titulo: 'Cerrar la caja del mes', detalle: 'Cuadrar con el banco.', responsable_id: 3, fecha: sumarDias(HOY, 8), hora: '17:00', prioridad: 'alta', recordatorio: 1, estado: 'pendiente', creado: HOY, completado: '' },
      { id: 6, titulo: 'Entregar facturas al contador', detalle: '', responsable_id: 2, fecha: sumarDias(HOY, -4), hora: '', prioridad: 'baja', recordatorio: 0, estado: 'hecha', creado: sumarDias(HOY, -10), completado: sumarDias(HOY, -3) },
    ];

    const mensajes = [
      { id: 1, de: 2, para: 1, asunto: 'Cierre de caja', cuerpo: 'Alejandro, la caja del viernes quedó cuadrada con el banco. Te dejé el arqueo en la carpeta.', fecha: sumarDias(HOY, -1), hora: '09:12', leido: 1 },
      { id: 2, de: 1, para: 2, asunto: 'Re: Cierre de caja', cuerpo: 'Gracias Laura. Reviso el arqueo y te confirmo.', fecha: sumarDias(HOY, -1), hora: '09:40', leido: 1 },
      { id: 3, de: 3, para: 1, asunto: 'Cliente nuevo en Tovar', cuerpo: 'Conseguí un cliente nuevo en Tovar. Pide crédito a 30 días, ¿lo apruebas?', fecha: HOY, hora: '08:05', leido: 0 },
      { id: 4, de: 1, para: 3, asunto: 'Facturas pendientes', cuerpo: 'Carlos, revisa las facturas vencidas antes del viernes.', fecha: sumarDias(HOY, -2), hora: '16:20', leido: 1 },
      { id: 5, de: 2, para: 1, asunto: 'Nómina de noviembre', cuerpo: 'Ya está lista la nómina para revisión. Falta tu aprobación.', fecha: HOY, hora: '07:55', leido: 0 },
    ];

    const unidades = unidadesBase();
    const insumos = [
      { id: 1, codigo: 'INS-101', nombre: 'Base blanca para pintura', categoria: 'Materia prima', unidad_base_id: 3, unidad_compra_id: 4, costo_compra_cents: 280, merma_pct: 1, proveedor_id: 5, activo: 1 },
      { id: 2, codigo: 'INS-102', nombre: 'Colorante', categoria: 'Materia prima', unidad_base_id: 3, unidad_compra_id: 4, costo_compra_cents: 1200, merma_pct: 0, proveedor_id: 5, activo: 1 },
      { id: 3, codigo: 'INS-103', nombre: 'Envase galón', categoria: 'Empaque', unidad_base_id: 7, unidad_compra_id: 7, costo_compra_cents: 55, merma_pct: 0, proveedor_id: 4, activo: 1 },
      { id: 4, codigo: 'INS-104', nombre: 'Detergente a granel', categoria: 'Materia prima', unidad_base_id: 1, unidad_compra_id: 2, costo_compra_cents: 110, merma_pct: 0, proveedor_id: 1, activo: 1 },
      { id: 5, codigo: 'INS-105', nombre: 'Bolsa 1 kg', categoria: 'Empaque', unidad_base_id: 7, unidad_compra_id: 7, costo_compra_cents: 5, merma_pct: 0, proveedor_id: 4, activo: 1 },
      { id: 6, codigo: 'INS-106', nombre: 'Agua potable', categoria: 'Materia prima', unidad_base_id: 3, unidad_compra_id: 4, costo_compra_cents: 10, merma_pct: 0, proveedor_id: 1, activo: 1 },
      { id: 7, codigo: 'INS-107', nombre: 'Botella 5 L', categoria: 'Empaque', unidad_base_id: 7, unidad_compra_id: 7, costo_compra_cents: 22, merma_pct: 1, proveedor_id: 4, activo: 1 },
      { id: 8, codigo: 'INS-108', nombre: 'Etiqueta', categoria: 'Empaque', unidad_base_id: 7, unidad_compra_id: 7, costo_compra_cents: 1, merma_pct: 0, proveedor_id: 4, activo: 1 },
    ];
    const recetas = [
      { id: 1, producto_id: 16, rendimiento: 10, minutos_mano_obra: 60, tarifa_hora_cents: 600, cif_extra_cents: 0, merma_pct: 1, notas: 'Mezcla y envase de pintura de 1 galón', activo: 1 },
      { id: 2, producto_id: 22, rendimiento: 20, minutos_mano_obra: 20, tarifa_hora_cents: 600, cif_extra_cents: 0, merma_pct: 0, notas: 'Envasado de detergente', activo: 1 },
      { id: 3, producto_id: 23, rendimiento: 50, minutos_mano_obra: 10, tarifa_hora_cents: 600, cif_extra_cents: 0, merma_pct: 0, notas: 'Llenado de botellas de agua', activo: 1 },
    ];
    const receta_items = [
      { id: 1, receta_id: 1, insumo_id: 1, cantidad_milesimas: 37850000 },
      { id: 2, receta_id: 1, insumo_id: 2, cantidad_milesimas: 500000 },
      { id: 3, receta_id: 1, insumo_id: 3, cantidad_milesimas: 10000 },
      { id: 4, receta_id: 2, insumo_id: 4, cantidad_milesimas: 20000000 },
      { id: 5, receta_id: 2, insumo_id: 5, cantidad_milesimas: 20000 },
      { id: 6, receta_id: 2, insumo_id: 8, cantidad_milesimas: 20000 },
      { id: 7, receta_id: 3, insumo_id: 6, cantidad_milesimas: 250000000 },
      { id: 8, receta_id: 3, insumo_id: 7, cantidad_milesimas: 50000 },
      { id: 9, receta_id: 3, insumo_id: 8, cantidad_milesimas: 50000 },
    ];
    const activos = [
      { id: 1, codigo: 'AF-101', nombre: 'Balanza electrónica', categoria: 'Equipo', fecha_compra: sumarDias(HOY, -300), valor_cents: 35000, residual_cents: 5000, vida_anios: 5, estado: 'activo', notas: '' },
      { id: 2, codigo: 'AF-102', nombre: 'Estantería de exhibición', categoria: 'Mobiliario', fecha_compra: sumarDias(HOY, -800), valor_cents: 120000, residual_cents: 12000, vida_anios: 10, estado: 'activo', notas: '' },
      { id: 3, codigo: 'AF-103', nombre: 'Impresora multifuncional', categoria: 'Oficina', fecha_compra: sumarDias(HOY, -180), valor_cents: 90000, residual_cents: 10000, vida_anios: 3, estado: 'activo', notas: '' },
    ];
    const costos_config = costosConfigPorDefecto();

    return {
      version: 14, perfil: PERFIL.edicion,
      empresa: empresa, tarifas: tarifas, depositos: depositos, vendedores: vendedores,
      clientes: clientes, productos: productos, precios: precios, stock: stock, cuentas: cuentas,
      facturas: facturas, factura_items: factura_items, pagos: pagos, movimientos: movimientos,
      pedidos: pedidos, pedido_items: pedido_items,
      proveedores: proveedores, categorias_gasto: categorias_gasto, gastos: gastos,
      gastos_fijos: gastos_fijos, presupuestos: presupuestos,
      compras: compras, compra_items: compra_items, pagos_proveedor: pagos_proveedor,
      cajas: cajas, turnos: turnos, ventas_pos: ventas_pos,
      devoluciones: devoluciones, movimientos_inventario: movimientos_inventario,
      nomina_param: nomina_param, empleados: empleados, nominas: [], cargas: [],
      usuarios: usuarios, tareas: tareas,
      vehiculos: [], fletes: [], mantenimientos: [], mensajes: mensajes,
      unidades: unidades, insumos: insumos, recetas: recetas, receta_items: receta_items,
      activos: activos, costos_config: costos_config,
      modulos: normalizarModulos(PERFIL.modulos),
      pagos_config: configPagosPorDefecto(empresa),
      pagos_gateway: [],
      accesos: [], sesion: null, suscripcion: null,
      auditoria: [],
      rol: 'admin', hoy: HOY,
    };
  }
