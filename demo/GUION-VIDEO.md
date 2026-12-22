# Video explicativo de la demo

**Archivo:** `demo-costear.webm` · **Duración:** 78 s · **Resolución:** 1280 × 720 ·
**Tamaño:** 34 MB · **Audio:** música ambiental.

> El video es explicativo **con textos en pantalla y música**, sin locución.
> Abajo queda el guion completo por si quieres grabarlo con tu voz.

## Cómo verlo

- Abre `ver-video.html` en Chrome o Edge.
- O abre directamente `demo-costear.webm` con Chrome/Edge.
- Si tu reproductor no soporta WebM, usa el reproductor de la página.

## Escenas

| Tiempo | Escena | Qué muestra |
|---|---|---|
| 0:00 | Intro | Costear, demo guiada, 25 módulos, 83 facturas, 145 asientos |
| 0:06 | Abrir la demo | `abrir-demo.cmd`, credenciales, botón Abrir demo |
| 0:14 | Centro de control | Dinero, CxC, ventas, cobros, chip Demo |
| 0:22 | Requisiciones | Solicitud → aprobación → OC en borrador |
| 0:30 | Compras e inventarios | Compra mixta, kardex y costo |
| 0:38 | Costos y CIF | Gastos, nómina y depreciación prorrateados |
| 0:46 | Producción y calidad | Consumo de receta, terminado y calidad |
| 0:54 | Ventas y FE | Contado/crédito, `FE-FACT-0082` y PDF |
| 1:02 | Contabilidad | Asientos, balance y resultados |
| 1:10 | Cierre | Guía de 24 comprobaciones, nómina por generar |

## Guion para locución

**0:00 · Intro**
Bienvenido a la demo guiada de Costear. Un sistema completo para probar compras,
inventarios, costos, producción, ventas, nómina y contabilidad con datos ya
conectados.

**0:06 · Abrir la demo**
Para empezar, ejecuta `abrir-demo.cmd`. Se abre esta página con las credenciales:
correo `demo@costear.test`, clave `demo1234`, rol administrador. Pulsa Abrir demo.

**0:14 · Centro de control**
Ya dentro, el panel muestra el dinero disponible, las cuentas por cobrar, las
ventas del mes y lo cobrado. Arriba aparece el chip Demo y los veinticinco módulos
están activos.

**0:22 · Requisiciones**
En Requisiciones, la necesidad nace como solicitud. Se aprueba y se convierte en
una orden de compra en borrador. Todavía no mueve inventario ni cuentas por pagar.

**0:30 · Compras e inventarios**
En Compras, una orden mixta recibe mercancía e insumos. El producto entra al
inventario de ventas, el insumo al almacén de producción y el kardex deja la
referencia de la orden.

**0:38 · Costos y CIF**
En Costeo, los gastos operativos, la parte indirecta de la nómina y la
depreciación se prorratean al CIF. El costo por hora y el precio sugerido se
recalculan.

**0:46 · Producción y calidad**
En Producción, la orden consume la receta, descuenta insumos, genera producto
terminado y registra el control de calidad del lote.

**0:54 · Ventas y factura electrónica**
En Ventas, la factura de contado ya tiene su factura electrónica con número FE y
PDF. También puedes probar ventas a crédito, límite de crédito y devoluciones.

**1:02 · Contabilidad**
En Contabilidad, los asientos automáticos cuadran débito y crédito. El balance
general muestra activo igual a pasivo más patrimonio, con capital y resultados
separados.

**1:10 · Cierre**
La demo incluye una guía de veinticuatro comprobaciones y deja la nómina sin
generar para que la generes tú. Reinicia los datos cuando quieras. Costear: todo
conectado.

## Regenerar

El video se construyó con las capturas de la demo, `PIL` y el grabador de
`video-work/`, que graba el canvas y la música con `MediaRecorder`. Si cambias las
pantallas, vuelve a ejecutar el grabador y revisa la duración.
