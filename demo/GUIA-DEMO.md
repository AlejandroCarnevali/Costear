# Demo guiada de Costear

Esta demo abre **Costear completo** con una cuenta administradora, los **25 módulos
activos** y datos ya conectados para recorrer todo el sistema sin configurar nada.

> **No use datos reales.** La demo vive en el `localStorage` del navegador donde la
> abra. Reiniciar la demo vuelve a este mismo estado; no toca sus archivos.

---

## 1. Abrir la demo

1. En el Explorador, entre a `C:\Users\aleja\Desktop\REA\costear`.
2. Ejecute **`abrir-demo.cmd`**.
3. Se abrirá `http://127.0.0.1:4175/` con esta guía y el botón **Abrir demo**.
4. Pulse **Abrir demo**.

La cuenta ya está autenticada. Si cierra sesión, vuelva a entrar con:

| Dato | Valor |
|---|---|
| Correo | `demo@costear.test` |
| Clave | `demo1234` |
| Rol | Administrador |

Para detener la demo, cierre la ventana minimizada **Costear demo** (el servidor
local en el puerto 4175).

---

## 2. Qué trae la demo

| Dato | Cantidad / valor |
|---|---|
| Módulos activos | **25** |
| Productos | 20 |
| Clientes | 19 |
| Proveedores | 8 |
| Facturas | 83 (contado y crédito) |
| Compras | 6 (4 de la semilla + 2 de la demo) |
| Requisiciones | 1 pendiente (`REQ-0001`) |
| Órdenes de producción | 2 terminadas (`OP-0001`, `OP-0002`) |
| Registros de tiempo | 3 empleados |
| Nóminas | **0: la nómina se genera en la demo** |
| Conciliaciones | 1 con diferencia cero |
| Asientos contables | 145 automáticos |
| Balance inicial | Activo $85.121,60 · Pasivo $1.434,49 · Patrimonio $83.687,11 |
| Cuenta bancaria principal | Banco Mercantil · USD |

Compras y ventas de la demo:

| Documento | Qué muestra |
|---|---|
| `OC-0005` | Compra mixta a crédito: mercancía + insumo, entra a ambos inventarios |
| `OC-0006` | Compra de contado: nace pagada y baja el banco |
| `FACT-0082` | Venta de contado con **factura electrónica** `FE-FACT-0082` |
| `FACT-0083` | Venta a crédito con una devolución: saldo pendiente **$1,80** |
| `REQ-0001` | Requisición pendiente para aprobar y convertir en OC |
| `OP-0002` | Orden terminada en la demo, con calidad aprobada |

---

## 3. Recorrido sugerido

Cada bloque indica **qué hacer** y **qué debe ver**. Marque las casillas en la
página de la demo; el avance queda guardado en el navegador.

### Bloque 0 · Entrar y reconocer la interfaz

- [ ] **Haga:** abra la demo y mire la barra lateral.
  **Debe ver:** nueve áreas (Panel, Comercial, Almacén, Costos, Caja y finanzas,
  Impuestos, Análisis, Personal, Sistema) y el nombre *Distribuidora El Trigal, C.A.*
- [ ] **Haga:** pulse el selector de rol de la barra superior.
  **Debe ver:** Administrador, Administración, Despacho y Vendedor. Vuelva a
  **Administrador**.
- [ ] **Haga:** abra **Ajustes → Apariencia** y cambie el tema.
  **Debe ver:** el tema cambia y se conserva al recargar.

### Bloque 1 · Centro de control

- [ ] **Haga:** abra **Panel → Centro de control**.
  **Debe ver:** dinero disponible, cuentas por cobrar, ventas del mes, cobrado del
  mes, gráfico de seis meses y alertas.
- [ ] **Haga:** pulse una alerta o una tarjeta.
  **Debe ver:** navega al módulo relacionado (cobranza, inventario o compras).

### Bloque 2 · Módulos y licencia

- [ ] **Haga:** abra **Sistema → Módulos**.
  **Debe ver:** los 25 módulos, su grupo, precio y dependencias.
- [ ] **Haga:** apague **Ventas** y vuelva al menú.
  **Debe ver:** desaparecen Ventas, Pedidos, Clientes, Cobranza y Vendedores.
  Los datos no se borran.
- [ ] **Haga:** vuelva a **Módulos** y encienda **Ventas**.
  **Debe ver:** los módulos vuelven.
- [ ] **Haga:** aplique el paquete **Comercial** y luego **Completo**.
  **Debe ver:** el paquete enciende sus módulos y apaga los que no son base; los
  datos siguen intactos.
- [ ] **Haga:** intente apagar **Inventario** con **Compras** activo.
  **Debe ver:** lo impide por dependencia.

### Bloque 3 · Clientes, productos y proveedores

- [ ] **Haga:** **Comercial → Clientes**.
  **Debe ver:** 19 clientes con tarifa, días de crédito, límite y saldo.
- [ ] **Haga:** abra un cliente y revise su estado de cuenta.
  **Debe ver:** facturas, abonos y saldo; botón para registrar pago.
- [ ] **Haga:** **Almacén → Inventario** y abra un producto.
  **Debe ver:** costo, precio, existencia, mínimo y tres tarifas.
- [ ] **Haga:** **Almacén → Proveedores**.
  **Debe ver:** 8 proveedores, plazo, saldo por pagar y pagos.
- [ ] **Haga:** **Comercial → Vendedores**.
  **Debe ver:** cartera, cobros y cumplimiento de meta.

### Bloque 4 · Requisiciones

- [ ] **Haga:** **Almacén → Requisiciones**.
  **Debe ver:** `REQ-0001`, pendiente, con dos insumos de empaque.
- [ ] **Haga:** pulse **Aprobar**.
  **Debe ver:** pasa a **Aprobada**; todavía no hay OC ni movimiento de stock.
- [ ] **Haga:** pulse **Convertir a OC**.
  **Debe ver:** pasa a **Convertida** y se crea una orden de compra en borrador.
  Ábrala desde **Compras**.
- [ ] **Haga:** abra la OC creada y revise sus líneas.
  **Debe ver:** los insumos de la requisición, en borrador, sin afectar CxP.

### Bloque 5 · Compras

- [ ] **Haga:** **Almacén → Compras**, abra `OC-0005`.
  **Debe ver:** dos líneas: un producto de mercancía y aceite (insumo), a crédito,
  estado **Recibida**.
- [ ] **Haga:** abra `OC-0006`.
  **Debe ver:** compra de contado, estado **Pagada**, con cuenta y movimiento de
  banco.
- [ ] **Haga:** vuelva a `OC-0005` y registre un pago parcial.
  **Debe ver:** baja el saldo de la OC y el banco; la CxP baja.
- [ ] **Haga:** **Caja y finanzas → Finanzas** y **Relaciones**.
  **Debe ver:** la CxP incluye compras y gastos a crédito; el vencimiento coincide.
- [ ] **Haga:** **Caja y finanzas → Devoluciones → Compra**.
  Elija `OC-0005`, insumo *Aceite*, cantidad 1, motivo “Prueba demo”.
  **Debe ver:** baja el stock del insumo y baja la CxP (o entra el reembolso si
  fuera de contado).

### Bloque 6 · Nómina y tiempos (acción interactiva)

- [ ] **Haga:** **Personal → Tiempos**.
  **Debe ver:** tres empleados con horas normales, extra, nocturnas y feriados.
  La demo los dejó registrados y la nómina **sin generar**.
- [ ] **Haga:** cambie las horas extra de un empleado y pulse **Guardar**.
  **Debe ver:** el toast de confirmación y el total de horas del mes actualizado.
- [ ] **Haga:** **Personal → Nómina** y pulse **Generar nómina** del mes.
  **Debe ver:** se crea `NOM-0001`, se calculan IVSS, RPE, FAOV, INCES,
  prestaciones y neto; el banco baja y se registran los gastos de nómina.
- [ ] **Haga:** abra el recibo de un empleado.
  **Debe ver:** horas extra/nocturnas/feriados aplicadas, deducciones y neto.
- [ ] **Haga:** intente generar la misma nómina otra vez.
  **Debe ver:** se rechaza porque ya existe.
- [ ] **Haga:** vuelva a **Costos → Costeo**.
  **Debe ver:** ahora el CIF incluye la **nómina indirecta** prorrateada (35% por
  defecto), además de gastos y depreciación.

### Bloque 7 · Costos y CIF

- [ ] **Haga:** **Costos → Costeo**.
  **Debe ver:** CIF del mes, tarifa por hora, margen objetivo y el desglose
  *manual + depreciación + gastos prorrateados + nómina prorrateada*.
- [ ] **Haga:** cambie el **% de gastos** y el **% de nómina** y guarde.
  **Debe ver:** el CIF y el costo por hora cambian; el estado de resultados sigue
  usando gastos reales (el prorrateo es gerencial).
- [ ] **Haga:** **Costos → CIF**.
  **Debe ver:** composición del CIF (manual, depreciación, gastos, nómina), CIF
  por hora y CIF por producto.
- [ ] **Haga:** **Costos → Inventario**.
  **Debe ver:** clases, unidades de compra/consumo, merma, existencia, mínimo,
  costo y kardex en una sola ficha.
- [ ] **Haga:** **Costos → Recetas**, abra una receta.
  **Debe ver:** los grupos materia prima, insumos, empaques y etiquetas, y los
  productos base dentro de materia prima; además materiales, mano de obra, CIF,
  merma, costo unitario y precio sugerido.
- [ ] **Haga:** **Costos → Unidades**.
  **Debe ver:** conversiones g/kg, ml/L, cm/m y und/docena; pruebe una.

### Bloque 8 · Producción y calidad

- [ ] **Haga:** **Costos → Producción**.
  **Debe ver:** `OP-0001` y `OP-0002` terminadas; calidades aprobadas.
- [ ] **Haga:** abra `OP-0002` y revise el costo del lote.
  **Debe ver:** materiales + mano de obra + CIF + merma, consumo real y costo
  unitario.
- [ ] **Haga:** cambie la calidad a **Observado** y luego a **Rechazado**.
  **Debe ver:** el badge cambia y aparece el aviso de lote rechazado. Vuelva a
  **Aprobado**.
- [ ] **Haga:** cree una orden nueva de un producto con receta, 1 lote, marcando
  **Consumir los insumos y terminar ahora**.
  **Debe ver:** descuenta insumos, genera terminado y muestra el desglose del
  costo.

### Bloque 9 · Inventario de producción

- [ ] **Haga:** **Costos → Inventario**.
  **Debe ver:** cinco pestañas (Materias primas, Insumos, Empaques, Etiquetas y
  Productos terminados) con existencia, mínimo, costo promedio, valor, buscador y
  edición de insumos. En Materias primas debe estar **Productos base disponibles**.
- [ ] **Haga:** abra **Kardex** de un insumo.
  **Debe ver:** entradas, salidas, ajustes y saldo; la referencia `OC-0005`.
- [ ] **Haga:** registre una **Entrada** o **Salida** manual.
  **Debe ver:** cambia la existencia y queda el movimiento; no permite negativo.
- [ ] **Haga:** en Productos terminados, pulse **Trasladar** 5 unidades.
  **Debe ver:** salen del almacén de producción, entran a la mercancía y quedan
  los dos kardex.

### Bloque 10 · Ventas, factura electrónica y límite de crédito

- [ ] **Haga:** **Comercial → Ventas**, abra `FACT-0082`.
  **Debe ver:** venta de contado, pagada, total $4,55, botón **Factura electrónica
  PDF** y número `FE-FACT-0082`.
- [ ] **Haga:** pulse **Factura electrónica PDF**.
  **Debe ver:** descarga el PDF con emisor, cliente, líneas, IVA y total; volver a
  pulsar no duplica el número.
- [ ] **Haga:** abra `FACT-0083`.
  **Debe ver:** venta a crédito, saldo **$1,80** (una unidad devuelta), cliente y
  vencimiento.
- [ ] **Haga:** cree una venta de contado de un producto y emita su factura
  electrónica.
  **Debe ver:** nueva factura pagada, número `FE-FACT-…` y PDF.
- [ ] **Haga:** cree una venta a crédito que supere el límite de un cliente:
  cree un cliente con límite **$10** y véndale **15 unidades** de *Harina de maíz*
  ($0,98 cada una).
  **Debe ver:** rechazo por **límite de crédito**; el saldo del cliente no cambia.
- [ ] **Haga:** **Caja y finanzas → Devoluciones → Venta**, elija `FACT-0083`,
  producto *Harina*, cantidad 1, motivo “Prueba demo”.
  **Debe ver:** baja la cartera, repone stock y queda el registro; el saldo baja
  de $1,80 a $0,90.

### Bloque 11 · POS y caja

- [ ] **Haga:** **Caja y finanzas → Caja y POS** y abra un turno con fondo inicial
  de $20.
  **Debe ver:** turno abierto, botones de cobro y stock disponible.
- [ ] **Haga:** cobre un ticket de 2 unidades de un producto, en efectivo.
  **Debe ver:** descuenta stock, registra la venta y suma al turno.
- [ ] **Haga:** cierre el turno contando el efectivo.
  **Debe ver:** esperado, contado y diferencia; si coincide, diferencia $0,00.
- [ ] **Haga:** intente vender sin turno o sin stock.
  **Debe ver:** lo impide.

### Bloque 12 · Gastos

- [ ] **Haga:** **Caja y finanzas → Gastos**.
  **Debe ver:** gastos aprobados, pagados y por aprobar; presupuesto vs real.
- [ ] **Haga:** abra **Flete demo a crédito** (aprobado, $45,00) y páguelo.
  **Debe ver:** baja el banco y baja la CxP; el gasto pasa a pagado.
- [ ] **Haga:** registre un gasto nuevo y apruébelo.
  **Debe ver:** si es a crédito queda en CxP; si es de contado sale del banco.
- [ ] **Haga:** cambie el rol a **Administración** e intente aprobar un gasto.
  **Debe ver:** no aparece la acción de aprobar (separación de funciones). Vuelva
  a **Administrador**.

### Bloque 13 · Activos fijos y depreciación

- [ ] **Haga:** **Costos → Activos fijos**.
  **Debe ver:** activos, valor de compra, vida, depreciación acumulada y valor en
  libros.
- [ ] **Haga:** abra un activo y revise el detalle mensual.
  **Debe ver:** la depreciación lineal y su efecto en el CIF.
- [ ] **Haga:** cree un activo nuevo.
  **Debe ver:** aparece en la lista y empieza a depreciarse.

### Bloque 14 · Conciliación bancaria

- [ ] **Haga:** **Caja y finanzas → Conciliación**.
  **Debe ver:** la cuenta Banco Mercantil, saldo en libros, movimientos y una
  conciliación histórica con diferencia $0,00.
- [ ] **Haga:** seleccione movimientos, escriba el saldo del extracto y guarde.
  **Debe ver:** se guarda el historial y muestra la diferencia.
- [ ] **Haga:** escriba un saldo distinto al de libros.
  **Debe ver:** la diferencia se muestra en ámbar; no altera el saldo del banco.

### Bloque 15 · Contabilidad gerencial

- [ ] **Haga:** **Caja y finanzas → Contabilidad**.
  **Debe ver:** tres pestañas: **Asientos**, **Balance general** y **Resultados**.
- [ ] **Haga:** abra **Asientos**.
  **Debe ver:** el libro automático de ventas, compras, gastos, nómina,
  producción, traslados, devoluciones, cobros y depreciación; cada asiento cuadra
  débito = crédito.
- [ ] **Haga:** pulse **Ver** en un asiento.
  **Debe ver:** sus líneas con cuenta, nombre, débito y crédito.
- [ ] **Haga:** abra **Balance general**.
  **Debe ver:** activo = pasivo + patrimonio, con capital y resultados separados;
  el indicador **Cuadre: Sí**.
- [ ] **Haga:** abra **Resultados**.
  **Debe ver:** ventas, costo, utilidad bruta, gastos y utilidad neta, más seis
  meses.
- [ ] **Haga:** exporte **Excel** y **PDF** del libro o del balance.
  **Debe ver:** archivos descargados con las mismas cifras.

> La contabilidad es **gerencial**: no sustituye libros certificados, cierres
> auditados ni declaraciones.

### Bloque 16 · Libros e impuestos

- [ ] **Haga:** **Impuestos → Libro de ventas**.
  **Debe ver:** una línea por factura, base, IVA y total.
- [ ] **Haga:** **Libro de compras**.
  **Debe ver:** IVA crédito fiscal de las compras recibidas.
- [ ] **Haga:** **Libro de inventario**.
  **Debe ver:** inicial + compras − ventas = final.
- [ ] **Haga:** **Impuestos → IVA**.
  **Debe ver:** IVA trasladado, crédito y a pagar del mes.

### Bloque 17 · Reportes y relaciones

- [ ] **Haga:** **Análisis → Reportes**.
  **Debe ver:** ventas por producto, categoría, cliente y vendedor; exportación
  CSV, Excel y PDF.
- [ ] **Haga:** **Análisis → Relaciones**.
  **Debe ver:** CxC y CxP por vencimiento, gastos, pagos a proveedores, kardex y
  clientes sin comprar.
- [ ] **Haga:** exporte un CSV y ábralo.
  **Debe ver:** encabezados y filas coherentes con la pantalla.

### Bloque 18 · Tareas, mensajes, respaldo y seguridad

- [ ] **Haga:** **Operación → Tareas**.
  **Debe ver:** calendario, prioridades y responsables; cree una tarea y
  complétela.
- [ ] **Haga:** **Operación → Mensajes**.
  **Debe ver:** bandeja, no leídos y conversación; responda.
- [ ] **Haga:** **Sistema → Ajustes**.
  **Debe ver:** tasa, IVA, roles, bitácora y respaldo.
- [ ] **Haga:** descargue el **respaldo JSON** y vuelva a importarlo.
  **Debe ver:** el estado se conserva.
- [ ] **Haga:** cambie el rol a **Vendedor** e intente aprobar un gasto o ver
  Costos.
  **Debe ver:** la interfaz oculta lo que el rol no puede hacer.
- [ ] **Haga:** cierre sesión y vuelva a entrar con `demo@costear.test` /
  `demo1234`.
  **Debe ver:** la sesión y los datos siguen.

---

## 4. Checklist rápido

| # | Comprobación | Hecho |
|---|---|---|
| 1 | Panel con cuatro indicadores y gráfico | ☐ |
| 2 | Módulos: apagar/encender y dependencias | ☐ |
| 3 | Cliente, producto y proveedor | ☐ |
| 4 | Requisición → aprobar → OC | ☐ |
| 5 | Compra mixta y compra de contado | ☐ |
| 6 | Pago y devolución de compra | ☐ |
| 7 | Tiempos → generar nómina | ☐ |
| 8 | CIF con gastos, nómina y depreciación | ☐ |
| 9 | Receta, producción y calidad | ☐ |
| 10 | Inventario único y kardex | ☐ |
| 11 | Traslado a ventas | ☐ |
| 12 | Venta de contado y crédito | ☐ |
| 13 | Factura electrónica y PDF | ☐ |
| 14 | Límite de crédito | ☐ |
| 15 | Devolución de venta | ☐ |
| 16 | POS, apertura y cierre | ☐ |
| 17 | Gasto a crédito y de contado | ☐ |
| 18 | Activo fijo y depreciación | ☐ |
| 19 | Conciliación bancaria | ☐ |
| 20 | Asientos, balance y resultados | ☐ |
| 21 | Libros e IVA | ☐ |
| 22 | Reportes y relaciones | ☐ |
| 23 | Tareas y mensajes | ☐ |
| 24 | Respaldo y roles | ☐ |

---

## 5. Reiniciar la demo

- En la página de la demo, pulse **Reiniciar datos**.
- O quite la clave `costear.estado.v1` del `localStorage` de
  `http://127.0.0.1:4175` y vuelva a pulsar **Abrir demo**.

**No use Ajustes → Reiniciar** si quiere conservar los datos extra de la demo:
eso vuelve a la semilla original, sin las compras, ventas y nómina de la demo.

---

## 6. Límites que debe conocer

| Límite | Qué significa |
|---|---|
| Contabilidad gerencial | Asientos automáticos y balance para decidir; no es un libro certificado |
| Factura electrónica | PDF estructurado con número `FE-…`; no transmite a una autoridad fiscal |
| Calidad | Registra el resultado del lote; no bloquea por sí sola el traslado |
| Conciliación | Compara el extracto que usted escribe; no se conecta al banco |
| Sin lotes/vencimientos | No hay trazabilidad por lote ni recall |
| Sin MRP | No sugiere compras, capacidad ni programa la planta |
| Backend | El servidor de `src/` no expone costos, producción ni contabilidad |

---

## 7. Rutas rápidas

| Módulo | Ruta |
|---|---|
| Panel | `#/` |
| Clientes | `#/clientes` |
| Productos | `#/productos` |
| Requisiciones | `#/requisiciones` |
| Compras | `#/compras` |
| Costos | `#/costos` |
| Producción | `#/produccion` |
| Inventario | `#/inventarios` |
| Ventas | `#/ventas` |
| POS | `#/caja` |
| Devoluciones | `#/devoluciones` |
| Gastos | `#/gastos` |
| Nómina | `#/nomina` |
| Tiempos | `#/tiempos` |
| Activos | `#/activos` |
| Conciliación | `#/conciliacion` |
| Contabilidad | `#/contabilidad` |
| Libros | `#/libro-ventas` |
| Reportes | `#/reportes` |
| Relaciones | `#/relaciones` |
| Tareas | `#/tareas` |
| Mensajes | `#/mensajes` |
| Ajustes | `#/ajustes` |

---

*Costear · Demo guiada · Alejandro Carnevali · © 2026*
