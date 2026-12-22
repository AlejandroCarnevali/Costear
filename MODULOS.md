# Costear por módulos · ediciones y licencia

> Documento comercial y técnico del modelo de venta por módulos y de las ediciones
> **Comercial** y **Basic**. Para el estado general del proyecto, ver `../PROYECTO.md`.

---

## 1. Qué se vende

Costear se comercializa como una **licencia por módulos**. El catálogo es único y
el cliente enciende solo las piezas que usa. El sistema trae una pantalla
**Módulos** (`#/modulos`) donde el administrador activa y desactiva cada pieza y
cada área interna de su menú, aplica un paquete completo o revisa el valor mensual
de su licencia.

Reglas del modelo:

1. **Cuatro módulos son la base y no se apagan:** Centro de control, Módulos,
   Suscripción y Ajustes.
2. **Desactivar no borra datos.** El módulo desaparece del menú, su ruta se
   cierra y sus acciones se rechazan, pero la información queda guardada y
   vuelve tal cual al reactivarlo.
3. **Las dependencias se respetan.** No se puede apagar Clientes mientras
   Pedidos o Cobranza estén encendidos. Al activar un módulo se encienden sus
   requisitos y el aviso lo dice.
4. **Todo cambio queda en la bitácora** con el rol que lo hizo
   (`modulo.activado`, `modulo.desactivado`, `modulos.paquete`, `area.activada`,
   `area.desactivada`, `areas.reactivadas`).
5. **Solo el administrador** puede cambiar la licencia; los demás roles ven la
   pantalla en modo lectura.
6. **La licencia se guarda en el estado** (`estado.modulos` y `estado.areas`) y
   sobrevive al cierre del navegador, al respaldo JSON y a la importación.
7. **Las áreas internas se controlan por separado.** Cada módulo agrupa sus
   pantallas del menú; en su tarjeta de `Módulos` se encienden o apagan una a una.
   El área apagada sale del menú, cierra su ruta y conserva sus datos. El área
   `Módulos` queda fija para no perder el control de la licencia y el botón
   «Reactivar todas las áreas» restablece el conjunto. El interruptor del módulo
   manda sobre la licencia; el de cada área, sobre la pantalla interna.

---

## 2. Catálogo

| Módulo | Grupo | US$/mes | Requiere |
|---|---|---:|---|
| Centro de control | Base | incluido | — |
| Módulos | Base | incluido | — |
| Suscripción | Base | incluido | — |
| Ajustes | Base | incluido | — |
| Ventas y pedidos | Comercial | 9 | Inventario, Clientes |
| Órdenes y despacho | Comercial | 9 | Inventario, Clientes |
| Clientes | Comercial | 4 | — |
| Vendedores y metas | Comercial | 4 | Clientes |
| Cobranza | Administración y finanzas | 5 | Clientes |
| Caja y punto de venta | Administración y finanzas | 5 | Inventario |
| Compras | Administración y finanzas | 7 | Proveedores, Inventario |
| Devoluciones | Administración y finanzas | 3 | Inventario |
| Finanzas | Administración y finanzas | 6 | — |
| Gastos | Administración y finanzas | 5 | — |
| Cuentas por pagar | Administración y finanzas | 5 | Compras, Gastos |
| Proveedores | Administración y finanzas | 3 | — |
| Inventario | Almacén y logística | 5 | — |
| Flota y transporte | Almacén y logística | 6 | Clientes |
| Costos y activos | Costos | 9 | Inventario |
| Libros de IVA e ISLR | Impuestos | 6 | Compras + (Ventas o Pedidos) |
| Reportes | Análisis | 5 | — |
| Relaciones y kardex | Análisis | 4 | Clientes, Inventario |
| Nómina | Personal | 8 | — |
| Carga masiva | Sistema | 4 | — |
| Tareas | Sistema | 3 | — |
| Mensajes | Sistema | 3 | — |

**Valor del catálogo completo:** US$ 118/mes.

### Paquetes

| Paquete | Módulos | Valor |
|---|---|---:|
| **Comercial** | Ventas, Clientes, Inventario, Compras, Proveedores, Caja, Cobranza, Devoluciones, Gastos, Cuentas por pagar, Finanzas, Reportes, Libros, Costos | US$ 77/mes |
| **Distribución** | Pedidos, Clientes, Vendedores, Cobranza, Inventario, Compras, Proveedores, Flota, Reportes, Relaciones, Costos, Gastos, Cuentas por pagar | US$ 66/mes |
| **Empresa completa** | Todo el catálogo | US$ 118/mes |

Aplicar un paquete enciende el paquete y sus dependencias, y apaga el resto de
los módulos no base.

---

## 3. Edición distribución (`costear.html`)

En la landing de Costear esta edición completa se presenta como **Costear Full**.

Es la edición original: distribuidora con pedidos, despacho, vendedores por
cartera, flota y fletes. Arranca con **25 módulos encendidos** (todo menos
_Ventas y pedidos_, que se puede contratar aparte) para no perder ninguna
función existente. Incluye **Costos** por defecto.

- Sembrar: Distribuidora El Trigal, C.A.
- Roles: Administrador, Administración, Despacho, Vendedor.
- Tarifas: Lista, Mayor, Distribuidor.
- Nuevo usuario: rol Vendedor.

---

## 4. Edición comercial (`costear-comercial.html`)

Es el sistema para una empresa que **compra y vende mercancía y no distribuye**:
no reparte, no liquida vendedores por ruta y no tiene flota propia. La venta
nace como pedido.

### Diferencias de negocio

| Aspecto | Distribución | Comercial |
|---|---|---|
| Flujo de venta | Pedido → aprobación → despacho → entrega → pedido | **Pedido directo**, de contado o a crédito |
| Vendedores | Cartera y metas por vendedor | Sin módulo de metas; el vendedor es un dato de la ficha |
| Reparto | Flota, fletes y mantenimiento | **No existe** (módulo disponible si algún día se contrata) |
| Precios | Lista / Mayor / Distribuidor | Detal / Mayor |
| Punto de venta | Apoyo de mostrador | **Centro de la operación** (caja y POS) |
| Roles | Admin, Administración, Despacho, Vendedor | Admin, Administración, **Cajero**, Almacén |
| Licencia inicial | 25 módulos (sin Ventas) | **23 módulos**: Ventas y Costos sí; Pedidos, Vendedores y Flota no |

### Cómo se emite un pedido

1. **Ventas → Nuevo pedido** (o **Caja y POS** para mostrador).
2. Se elige cliente, condición (contado/crédito) y hasta seis líneas.
3. El sistema valida existencia, toma el precio de la tarifa del cliente,
   calcula el IVA por línea y descuenta inventario al emitir.
4. **Contado:** nace pagada y entra un ingreso a la cuenta elegida.
5. **Crédito:** nace vigente con saldo y vence según los días del cliente; se
   cobra desde Cobranza con la verificación obligatoria.

### Datos de demostración

- Empresa: Comercial Los Andes, C.A.
- 24 productos de ferretería y comercio, con 2 exentos de IVA.
- 16 clientes + consumidor final, 4 proveedores de ejemplo, 60+ pedidos de
  seis meses, compras, gastos, nómina y caja con turno abierto.
- Usuarios del directorio: Alejandro (admin), Laura (administración), Carlos
  (cajero).

---

## 5. Edición Basic (`costear-basic.html`)

La edición **esencial** para una pyme que vende, compra y cobra. Comparte el mismo
motor, pero la licencia viene con **22 de 26 módulos** y cuatro módulos
**bloqueados**, no solo apagados:

| Módulo bloqueado | Motivo |
|---|---|
| Costos y activos | La edición no costea ni deprecia |
| Flota y transporte | No hay reparto propio |
| Nómina | La nómina se gestiona fuera de esta edición |
| Vendedores y metas | No hay cartera por vendedor |

| Aspecto | Basic |
|---|---|
| **Incluye** | Ventas, Pedidos, Clientes, Cobranza, Inventario, Compras, Proveedores, Caja/POS, Devoluciones, Gastos, Cuentas por pagar, Finanzas, Libros, Reportes, Relaciones, Tareas, Mensajes, Carga, Módulos, Suscripción, Ajustes |
| **Roles** | Administrador, Administración, Cajero, Almacén |
| **Menú** | Siete áreas: Panel, Comercial, Almacén y logística, Administración y finanzas, Impuestos, Análisis, Sistema |
| **Licencia** | 22 módulos activos · US$ 91/mes |
| **Bloqueo** | `activarModulo` rechaza los cuatro; `normalizarModulos` los fuerza a 0; los paquetes los omiten |
| **Generación** | `node herramientas/generar-basic.mjs` |
| **Auditoría** | `node auditoria/auditar-costear-basic.mjs` → 36/36 |

En la pantalla de módulos los cuatro aparecen como **“No incluido”** con el
interruptor deshabilitado. Aplicar “Empresa completa” enciende los 22 disponibles
y deja los cuatro bloqueados apagados.

---

## 6. Estructura de costos

El módulo **Costos y activos** agrega lo que Costear no tenía: costear lo que se
produce o arma, y decidir el precio con margen.

| Pantalla | Qué resuelve |
|---|---|
| `#/costos` | Costeo por producto, margen, precio sugerido, CIF, parámetros y fuentes del costo |
| `#/recetas` | Receta por producto: materia prima (incluye productos base), insumos, empaques y etiquetas, en ese orden, más rendimiento, minutos, tarifa, CIF adicional y merma. La lista muestra solo las recetas creadas |
| `#/cif` | Ficha CIF: composición del CIF (manual, depreciación, gastos y nómina indirecta), CIF por hora, CIF por producto y configuración |
| `#/inventarios` | **Ficha única Inventario**: insumos y materias primas, empaques, etiquetas y productos terminados disponibles; alta/edición de insumos, compra, costo de consumo, merma, existencia, mínimo, valor, kardex y movimientos. Incluye la tarjeta de **productos base disponibles** en Materia prima. `#/insumos` sigue como alias |
| `#/produccion` | Órdenes de producción: número de lote, productos por lote, cola EN PROCESO / TERMINADA / ANULADA, consumo real de insumos y productos base, CIF del lote, producto terminado, botón **Mover a almacén** y traslado a ventas |
| `#/activos` | Activos fijos con depreciación lineal, acumulada y valor en libros |
| `#/unidades` | Conversiones (g/kg, ml/L, cm/m, und/docena) |

Fórmulas:

```
costo por unidad base = costo de compra / (unidades base por compra × (1 − merma))
costo unitario = (materiales + mano de obra + CIF + merma del lote) / rendimiento
precio sugerido = costo unitario / (1 − margen objetivo)

valor del stock = stock_milesimas × costo_promedio_milesimas / 1.000.000
costo promedio nuevo = (stock_previo × promedio_previo + cantidad × costo) / stock_nuevo
materiales de la orden = Σ (cantidad de la receta × lotes × costo promedio)
mano de obra = (minutos × lotes / 60) × tarifa por hora
CIF = (minutos × lotes / 60) × CIF por hora + CIF adicional por lote × lotes
costo unitario del lote = (materiales + mano de obra + CIF + merma) / (rendimiento × lotes)
```

- La mano de obra usa minutos × tarifa por hora; la tarifa sugerida sale de la
  nómina.
- El costo **incluye CIF**: manual mensual + depreciación de activos activa + %
  de gastos operativos + % de nómina indirecta, repartido por hora, más el CIF
  adicional del lote de la receta. La categoría Nómina no se cuenta dos veces.
  La ficha `#/cif` muestra la composición, el CIF por producto y la configuración.
- **Productos base**: una receta puede incluir productos que ya tienen receta
  propia (por ejemplo, una masa base) además de materias primas. Los productos
  base se eligen dentro del grupo **Materia prima** y también aparecen en la
  tarjeta **Productos base disponibles** de la pestaña Materia prima. El costo del
  base entra como material, la producción descuenta su inventario de terminados
  y el kardex registra el consumo. Se rechazan los ciclos y no se elimina una
  receta que otro producto usa como base.
- **Aplicar costo** actualiza `costo_cents` del producto (y con la segunda acción
  el precio y sus tarifas).
- **Inventario**: una sola ficha reúne el alta/edición de insumos y el almacén de
  producción. La entrada se escribe en la unidad de compra y actualiza el costo
  promedio; la salida y el ajuste, en la unidad de consumo. El stock nunca queda
  negativo y el kardex cuadra con la existencia.
- **Producción**: una orden en proceso no toca existencias y se puede anular; al
  terminarla se descuentan los insumos, entra el producto terminado con el costo
  real del lote y la orden conserva su consumo.
- **Puente con la venta**: el traslado saca unidades del almacén de producción, las
  suma al inventario de mercancía, fija el costo del producto y deja movimiento en
  ambos kardex. Sin traslado, el terminado no se factura.
- Exporta costeo, activos, receta, inventarios y orden de producción a Excel/PDF.

---

## 7. Cómo se mantiene una sola verdad

El motor es uno solo y está auditado una sola vez. `costear.html` es el archivo
maestro. La edición comercial se **genera** sustituyendo dos regiones marcadas:

| Región | Contenido |
|---|---|
| `// >>> PERFIL:INICIO … // <<< PERFIL:FIN` | Edición, marca, textos, roles, matriz de permisos, menú y módulos por defecto |
| `// >>> SEMILLA:INICIO … // <<< SEMILLA:FIN` | Datos de demostración del giro |

```powershell
cd C:\Users\aleja\Desktop\REA\costear
node herramientas/generar-comercial.mjs
node herramientas/generar-basic.mjs
```

Cada generador verifica su edición, que no quede la empresa de la otra y que el
JavaScript compile antes de escribir `costear-comercial.html` o
`costear-basic.html`. **No se editan a mano**: se cambia el maestro o el perfil y
se regeneran.

Archivos:

```
costear/
├── costear.html                       ← maestro (edición completa/distribución)
├── costear-comercial.html             ← generado (edición comercial)
├── costear-basic.html                 ← generado (edición Basic)
├── abrir-costear.cmd / abrir-costear-comercial.cmd / abrir-costear-basic.cmd
├── perfiles/
│   ├── perfil-comercial.js            ← PERFIL de la edición comercial
│   ├── semilla-comercial.js           ← SEMILLA de la edición comercial
│   ├── perfil-basic.js                ← PERFIL de la edición Basic
│   └── semilla-basic.js               ← SEMILLA de la edición Basic
├── herramientas/generar-comercial.mjs
├── herramientas/generar-basic.mjs
├── auditoria/auditar-costear.mjs       ← 249 pruebas del maestro
├── auditoria/auditar-costear-comercial.mjs  ← 36 pruebas de la edición comercial
├── auditoria/auditar-costear-basic.mjs      ← 36 pruebas de la edición Basic
```

---

## 8. Verificación

```powershell
# Maestro (incluye módulos, ventas, pagos y compatibilidad con la versión anterior)
node auditoria/auditar-costear.mjs       # 249/249

# Generar y auditar la edición comercial
node herramientas/generar-comercial.mjs
node auditoria/auditar-costear-comercial.mjs  # 36/36

# Generar y auditar la edición Basic
node herramientas/generar-basic.mjs
node auditoria/auditar-costear-basic.mjs      # 36/36

# Backend y pasarela
node tests/audit.test.mjs             # 41/41
node pruebas/integracion-pagos.mjs    # flujo completo en verde

# Landing
node auditoria/auditar-landing.mjs    # 9/9
```

La auditoría comercial comprueba, entre otras cosas: que la semilla no tenga
pedidos ni flota, que el menú no muestre módulos apagados, que una ruta apagada
no muestre datos, que una acción de un módulo apagado se rechace, las
dependencias, los paquetes, el pedido de contado y de crédito, el POS, los
roles de mostrador, la exportación y el arranque real de la aplicación.

---

## 9. Pasarela de pagos

La licencia se cobra desde **Suscripción y pagos** (`#/suscripcion`), en la app o
contra el servidor.

| Modo | Qué hace | Requisitos |
|---|---|---|
| **Stripe Checkout** | El servidor crea la sesión y redirige al checkout seguro. Confirma por webhook firmado | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, webhook público |
| **MercadoPago** | El servidor crea la preferencia y confirma con `GET /v1/payments` + webhook | `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, webhook público |
| **Transferencia** | Muestra banco, cuenta, monto y referencia; el administrador verifica | Ninguno |
| **Prueba local** | `4242…` aprueba y `4000…0002` rechaza; se marca como prueba | Ninguno |

Reglas que aplica el sistema:

- El **monto se recalcula**: un formulario o una pasarela no pueden bajarlo.
- La confirmación es **idempotente** por evento y por orden.
- Si el monto o la moneda no coinciden, la orden queda **en revisión** y no activa.
- El plan paga **30 días** (se suman si renueva antes del vencimiento).
- La licencia de módulos aplica exactamente lo comprado + dependencias.
- Cada pago emite un recibo `REC-PAG-…` y deja rastro en la bitácora.

Para conectar la app con el servidor de pagos:

```powershell
cd C:\Users\aleja\Desktop\REA\costear
$env:PAGOS_MODO = 'test'
$env:STRIPE_SECRET_KEY = 'sk_test_...'
$env:STRIPE_WEBHOOK_SECRET = 'whsec_...'
node src/server.js
node tools/clave-pagos.mjs --empresa 1 --nombre "Costear HTML"
```

Pegue la clave en **Suscripción y pagos → Pasarela de pagos → Clave de API**, elija
Stripe o MercadoPago y guarde. La app abrirá el checkout y luego confirmará con
**Verificar pago**. Las claves secretas nunca se guardan en el navegador.
---

## 10. Costear Agrícola (`costear-agricola.html`)

Edición independiente para fincas y producción agropecuaria, **versión 2.0**. No usa
la licencia por módulos de las otras tres ediciones: es un archivo único con su
propio motor, datos en `localStorage`, respaldo JSON validado y exportación
CSV/JSON/Excel/PDF, sin conexión obligatoria.

| Área | Incluye |
|---|---|
| **Tablero** | Ingresos, resultado, margen, caja, cartera, inventario valorizado, avisos de stock/mantenimiento/cobros, proyección vs. producción real, acciones rápidas y primeros pasos; período y finca filtrables |
| **Multifinca** | Fincas editables; lotes, corrales, hatos, inventario, personal y movimientos asignados a su finca; filtro global |
| **Siembra** | Lotes con finca, cultivo, ciclo, hectáreas, rendimiento, precio y fecha; labores con etapa biológica, insumos validados y costo por ha/kg; precio sugerido y equilibrio |
| **Engorde** | Corrales editables con etapa (cría, levante, engorde), cabezas, pesos, días, compra/venta, GMD, conversión, costo por kg ganado y margen |
| **Ordeño** | Hatos editables, vacas, litros AM/PM, autoconsumo, precio, concentrados, depreciación, costo y margen por litro |
| **Fichas de animales** | Una ficha por arete con raza, sexo, categoría, peso, edad y estado; eventos de pesaje, sanidad, reproducción, alimentación, venta, muerte u otro; el corral se sincroniza en cabezas y peso; el costo del evento se carga al corral; carga de fichas desde el corral y control de aretes únicos |
| **Cosecha y beneficio** | Producción real por lote, costo real por kg, transformaciones con prorrateo de costo, inventario por lote y trazabilidad |
| **Inventario y bodega** | Ítems con tipo (insumo, cosecha, transformado), lote, entrada/salida/ajuste por conteo físico, costo promedio ponderado, kardex, recetas de aplicación (bombadas) con descuento y costo al lote |
| **Personal y nómina** | Fichas laborales, planilla semanal/quincenal/mensual prorrateada por días, adelantos descontados, gasto devengado pendiente y pago |
| **Centros de costo · NIC 41** | Costos por etapa agrícola, UAB ganadera (450 kg), distribución configurable por ha/UAB, costo total, valor razonable y diferencia de activos biológicos |
| **Compras** | Insumos, semovientes, alimento, servicios y maquinaria; suma a inventario con costo promedio y cuentas por pagar |
| **Gastos** | Alquiler, servicios, transporte, administración, mantenimiento, impuestos, personal y otros; pagos y categoría mayor |
| **Ventas** | Cultivos, leche, ganado y otros; descuento opcional de producto del inventario con costo real, margen y cartera |
| **Consolidado y liquidez** | Resultado por líneas, margen, costos fijos, oportunidad, beneficio, capital de trabajo, razones y diagnóstico |
| **Gerencia** | Ventas, compras, gastos, flujo de caja, resultado, equilibrio, cartera y estructura de costos |
| **Informes** | Resumen ejecutivo, siembra y cosechas, ganado y leche, gestión, inventario y kardex, fichas, nómina y centros de costo/NIC 41 en Excel y PDF; libro completo de 19 hojas |
| **Datos, ayuda y ajustes** | Respaldo e importación validada de JSON, fincas, datos de ejemplo con confirmación, tema claro/oscuro, guía integrada, glosario y créditos |
| **Tasas** | BCV USD, BCV EUR y USDT; diferencia cambiaria, edición y moneda USD/Bs./EUR/USDT |

Toma los rubros del libro `PROYECTO DE COSTOS AGRICOLAS.xlsx`: estudio y
preparación de suelos, pasto, siembra, fertilizantes, fumigaciones, mano de obra,
maquinaria, herramientas menores, riego, planta de agua y servicios generales,
más cosecha, almacenamiento y transporte.

Además del libro de costos, incorpora desde la descripción pública de sistemas de
gestión ganadera (trazabilidad individual por arete, multirebaño, sincronización y
reportes) y agrícola (fincas/lotes/ciclos, recetas que descuentan inventario,
producción real vs. proyección, transformaciones, nómina y adelantos, reportes) y
del taller de contabilidad agropecuaria (etapas biológicas, UAB, centros de costo
y NIC 41). Todo el código, los textos y la interfaz son propios; no se usan
marcas, logos ni recursos de terceros.

Interfaz con paisaje agrícola SVG, figuras por módulo, navegación lateral, tema
claro/oscuro, móvil y tema Costear. Las tasas BCV USD/EUR y USDT se actualizan con
la API local `api-tasas/` (puerto 4178) y, si no está disponible, con las fuentes
públicas directas; se conservan las últimas tasas. Auditoría:
`node auditoria/auditar-costear-agricola.mjs` → **30/30**. La API se audita con
`node auditoria/auditar-api-tasas.mjs` → **6/6**. La semilla conserva los
cálculos de la edición 1.0 y la importación acepta respaldos antiguos.

**Material de uso:** en `documentos/agricola-2.0/` están el manual
`Costear-Agricola-2.0-Manual-de-uso-y-bondades.pdf` (19 páginas), el video
`Costear-Agricola-2.0-Video-explicativo.mp4` (1:32, 1600 × 900, con narración en
español), la versión navegable `manual.html`, el `README.md` y las fuentes para
regenerar ambos.
---

## 11. Costear 3D (`costear-completo-3d/`)

Edición separada con **todo el sistema Costear** y una capa visual 3D basada en
la paleta de Costear Agrícola. No cambia la lógica: las 249 pruebas del maestro
siguen pasando.

- Archivo: `costear-3d.html`.
- Lanzador: `abrir-costear-3d.cmd`.
- Auditoría: `node auditoria/auditar-costear-3d.mjs` → **249/249**.
- Sincronización: `node herramientas/generar-3d.mjs` desde `costear/` regenera
  la copia y su auditoría conservando la capa 3D.
- Conserva la misma clave `costear.estado.v1` y todos los módulos, roles,
  licencias, pagos y reportes, incluidos los inventarios de producción.

---

## 12. Flujograma aplicado: procesos y contabilidad

El flujograma de operación en armonía se resuelve con estas pantallas, todas
dentro de módulos existentes (no agregan una licencia nueva):

| Pantalla | Módulo | Flujo |
|---|---|---|
| `#/requisiciones` | Compras | Requisición → aprobación → **Convertir a OC** (orden en borrador) |
| `#/tiempos` | Nómina | Registro de horas normales, extra, nocturnas y feriados → recibo de nómina |
| `#/produccion/ID` | Costos | Control de calidad del lote terminado (aprobado, observado, rechazado) |
| `#/ventas/ID` | Ventas | **Emitir pedido electrónico**: número `FE-PED-…` y PDF estructurado |
| `#/conciliacion` | Finanzas | Saldo del extracto contra libros, movimientos conciliados y diferencia |
| `#/contabilidad` | Finanzas | Asientos automáticos, balance general y estado de resultados |

```text
Requisición → OC → Recepción → Inventario mercancía / producción
                                      ↓
                             Receta → Producción → Calidad
                                      ↓
                            Terminado → Traslado → Venta
                                      ↓
                        Contado → Banco · Crédito → CxC
Compras/Gastos → CxP o Banco
Nómina + Gastos + Depreciación → Resultado (aparte del costo)
Todo → Asientos automáticos → Balance y Resultados
```

La contabilidad es **gerencial**: asientos de doble partida derivados de los
documentos, balance de comprobación ajustado con una línea de apertura y balance
general operativo. No sustituye libros certificados. La factura electrónica es un
PDF de control, no una transmisión certificada. La conciliación no se conecta al
banco: compara lo que el usuario transcribe del extracto.

Estas pantallas se auditan junto con el maestro:
`node auditoria/auditar-costear.mjs` → **249/249**.

---

## 13. Demo guiada (`demo/`)

Paquete para probar todo el sistema con datos ya conectados:

- **Abrir:** `.\abrir-demo.cmd` → `http://127.0.0.1:4175/`.
- **Cuenta:** `demo@costear.test` / `demo1242` (administrador).
- **Datos:** 26 módulos activos, 20 productos, 19 clientes, 83 pedidos, 6 compras,
  1 requisición pendiente, 2 órdenes de producción, 3 registros de tiempo, 1
  conciliación y 145 asientos. La nómina queda **sin generar** para probarla.
- **Guía:** `demo/GUIA-DEMO.md`; página `demo/index.html` con checklist de 64
  puntos y botones por módulo.
- **Video:** `demo/demo-costear.webm` de 78 s, 1280×720, con textos y música;
  reproductor `demo/ver-video.html`, portada `demo/poster.png` y guion
  `demo/GUION-VIDEO.md`.
- **Manual:** `manual/MANUAL-DE-USO.pdf` de 34 páginas y
  `manual/MANUAL-DE-USO.html` navegable, con 31 secciones, índice, figuras y
  checklist. Revisión: `REVISION-SISTEMA.md`.
- **Estado:** `demo/estado-demo.json`; resumen: `demo/resumen.json`.
- **Regenerar:** `node demo/generar-demo.mjs`.
- **Servidor:** `demo/servidor.mjs` (puerto 4175).

La demo no toca el producto ni los estados reales: vive en el `localStorage` del
navegador y se reinicia desde su página.