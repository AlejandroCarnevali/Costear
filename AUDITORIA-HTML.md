# CÃ³mo auditar `costear.html`

Un solo archivo, sin servidor obligatorio y sin instalación. Funciona sin conexión
con localStorage; el modo opcional «Empresa en línea» necesita el backend `/api/nube`
desplegado en Vercel. Ábralo con doble clic (o con `abrir-costear.cmd`) y ya está funcionando.

- **Archivos:** `index.html` (landing, 15 KB) y `costear.html` (sistema, 617 KB, ~11.8k lÃ­neas)
- **Dependencias:** el HTML no carga `<script src>` ni `<link href>`. Las salidas de red
  son las tasas, la pasarela de pagos, Telegram y, si se usa, la API `/api/nube` del
  modo «Empresa en línea»
- **Datos:** semilla incluida en el archivo; los cambios se guardan en el
  `localStorage` de ese navegador
- **Respaldo:** exportaciÃ³n e importaciÃ³n completa en JSON desde Ajustes

---

## 1. MÃ³dulos

| MÃ³dulo | QuÃ© resuelve |
|---|---|
| **Centro de control** | Efectivo, cartera, ventas, cobros, resultado del mes y alertas |
| **Pedidos** | Borrador â†’ aprobado â†’ despachado â†’ entregado, con stock validado |
| **Cobranza** | Abonos en USD o Bs, verificaciÃ³n obligatoria antes de afectar el banco |
| **Finanzas** | Flujo de caja, estado de resultados, tesorerÃ­a, cuentas por pagar e **IVA a pagar** |
| **Gastos** | Registro, aprobaciÃ³n, pago, presupuesto por categorÃ­a y gastos fijos |
| **Compras** | Proveedores, Ã³rdenes de compra, recepciÃ³n y pago |
| **Caja y POS** | Turno, venta de mostrador, cierre con arqueo |
| **Devoluciones** | De venta y a proveedor, con efecto en stock y saldo |
| **Proveedores** | Directorio, saldo por pagar y pagos |
| **Relaciones** | CxC/CxP por vencimiento, gastos, pagos, kardex y clientes sin comprar |
| **NÃ³mina** | ParÃ¡metros legales, empleados, recibo con prestaciones y aportes, pago en un clic |
| **Inventario** | Existencia real, valorizada, ajustes con bloqueo de negativos |
| **Clientes** | Ficha, tarifa, crÃ©dito y estado de cuenta |
| **Vendedores** | Cartera, cobros y cumplimiento de meta |
| **Reportes** | Ventas por producto, categorÃ­a, cliente y vendedor, con CSV |
| **Ajustes** | Tasa BCV, permisos, bitÃ¡cora, respaldo y reinicio |

---

## 2. QuÃ© probar, en orden

Cada punto indica el resultado esperado. Si algo no cuadra, es un hallazgo.

### Centro de control
1. Debe ver cuatro tarjetas: dinero disponible, cuentas por cobrar, ventas del mes
   y cobrado del mes.
2. El grÃ¡fico de seis meses muestra barras (ventas) y lÃ­nea verde (cobros).
3. En la columna derecha: **Resultado del mes** con ventas, costo, gastos y utilidad.
4. Pulse **USD / Bs**: todos los importes cambian de moneda al instante.

### Pedidos (ciclo completo)
5. **Nuevo pedido** â†’ cliente, dos lÃ­neas, cantidades distintas. Los totales se
   recalculan y aparece el equivalente en bolÃ­vares.
6. Guarde: nace **Borrador** y el inventario **no** cambia.
7. **Aprobar** â†’ **Despachar**: la existencia baja exactamente lo pedido.
8. **Marcar entregado**: se emite factura nueva y entra a la cartera del cliente.
9. **Prueba negativa:** pida 99.999 unidades y trate de aprobar. Debe rechazarse y
   quedarse en borrador.
10. Desde un borrador intente *Entregar*: no debe existir ni permitir el salto.

### Cobranza
11. Registre un abono en **bolÃ­vares**. Se convierte con la tasa del dÃ­a y queda
    **Por verificar**.
12. Vuelva a la factura: **el saldo no debe haber cambiado**.
13. Pulse **Verificar**: ahora baja el saldo y aparece un movimiento en Finanzas.
14. Intente un abono mayor al saldo: debe rechazarse indicando ambos montos.

### Finanzas
15. El **estado de resultados** debe cuadrar: utilidad bruta = ventas âˆ’ costo;
    utilidad neta = bruta âˆ’ gastos.
16. El **flujo de caja** muestra ingresos y egresos por mes; la lÃ­nea es el egreso.
17. **TesorerÃ­a**: los saldos por cuenta deben reflejar los cobros verificados y los
    pagos de gastos y compras.
18. **Cuentas por pagar**: Ã³rdenes recibidas con saldo pendiente.

### Gastos
19. Registre un gasto de $50. Queda **Por aprobar**.
20. Con rol **AdministraciÃ³n** el botÃ³n *Aprobar* no aparece: solo el Administrador
    aprueba. Cambie el rol y apruÃ©belo.
21. Con el gasto aprobado, elija la cuenta y pulse **Pagar**: el saldo de esa cuenta
    baja $50 y aparece el egreso en Finanzas.
22. Registre un gasto de $9.999.999: al pagarlo debe rechazarse por saldo
    insuficiente.
23. Fije un presupuesto nuevo en una categorÃ­a: la barra y el porcentaje se ajustan.
24. Pulse **Registrar** en un gasto fijo: crea el gasto del mes pendiente de aprobaciÃ³n.

### Compras
25. Cree una orden de compra con dos productos.
26. Pulse **Recibir**: la existencia sube y la orden pasa a *Por pagar*.
27. Pulse **Pagar**: el banco baja el total y la orden queda *Pagada*.
28. Intente pagar una orden en borrador: debe rechazarse.

### Reportes
29. Cambie de mes con los botones de perÃ­odo: los totales deben cambiar.
30. Los totales por producto, categorÃ­a y cliente deben coincidir entre sÃ­ y con la
    pedido del mes.
31. Pulse **CSV**: se descarga un archivo con encabezado y filas separadas por `;`.

### Permisos (lo mÃ¡s importante para vender)
32. Cambie a **Vendedor**: no ve clientes, tasa, cobranza, gastos ni compras; sÃ­ puede
    crear pedidos.
33. Cambie a **Despacho**: puede mover pedidos, no cobra ni registra gastos.
34. **AdministraciÃ³n**: registra gastos y compras, pero **no aprueba** gastos ni crea
    usuarios.

### Ajustes y respaldo
35. Cambie la tasa: los importes en Bs se recalculan, pero una factura emitida antes
    conserva su tasa original.
36. **BitÃ¡cora**: cada acciÃ³n quedÃ³ registrada con su rol.
37. **Descargar respaldo**, luego **Restablecer datos** y finalmente **Importar
    respaldo**: todo vuelve como estaba.
38. **Permisos por rol**: la tabla debe coincidir con lo que observÃ³ en los pasos 32â€“34.
39. **IVA**: en Ajustes cambie la alÃ­cuota a 8%. Cree un pedido nuevo y verÃ¡ 8% en el
    desglose; las facturas anteriores conservan su 16%.
40. En **Finanzas**, la tarjeta *IVA del mes* debe mostrar trasladado, crÃ©dito fiscal y
    a pagar. En **Inventario**, la canasta bÃ¡sica aparece marcada como *exento*.
41. **Caja:** cierre el turno abierto declarando un monto distinto; el historial debe
    reflejar la diferencia. Luego abra un turno nuevo.
42. **POS:** con un turno abierto, agregue dos productos y cobre. El stock baja, la
    cuenta de la caja sube y el ticket aparece en Â«Ventas del turnoÂ».
43. **Devoluciones:** devuelva una unidad de una factura con saldo. El saldo baja, el
    stock sube y queda el registro con su IVA.
44. **Kardex** (Relaciones): elija un producto; el Ãºltimo saldo debe coincidir con la
    existencia que muestra Inventario.
45. **Relaciones:** CxC por vencimiento debe sumar exactamente la cartera; CxP por
    vencimiento, el total por pagar. Pruebe tambiÃ©n Â«Clientes sin comprarÂ».
46. **NÃ³mina:** revise la tabla de empleados; el neto se calcula al instante.
47. Pulse **Generar y pagar nÃ³mina**: aparecen dos gastos pagados (sueldos netos y
    aportes patronales) y el banco baja el costo total. No debe poder generarla dos veces.
48. Edite un empleado (por ejemplo, el bono de alimentaciÃ³n en ParÃ¡metros) y confirme
    que el neto cambia. El libro `Nomina.xlsx` de la raÃ­z es la referencia de cÃ¡lculo.
49. **Exportar:** en Reportes, Relaciones y NÃ³mina pulse **Excel**; se descarga un
    `.xlsx` que abre en Excel u hojas de cÃ¡lculo con los mismos datos.
50. Pulse **PDF**: se descarga un documento con tÃ­tulo, columnas, totales y el aviso
    **Â© 2026 Alejandro Carnevali**.
51. **Copyright:** el pie de la aplicaciÃ³n y Ajustes â†’ *Acerca de* muestran al autor.
52. **Excel de nÃ³mina:** al descargar, el libro debe tener **cuatro hojas**:
    `Nomina`, `Datos de entrada`, `Resumen Total Pagos` y `Prestaciones`.
53. **Prestaciones:** la tarjeta del final muestra dÃ­as acumulados, salario integral
    diario y monto por empleado; el total debe sumar la columna.
54. Descargue **Prestaciones** en Excel y en PDF y compare la suma con la tarjeta.
55. **Tasas:** la franja superior debe mostrar BCV USD, BCV EUR y USDT con un punto
    de color (verde = API, Ã¡mbar = manual, rojo = vencida).
56. Como administrador, abra **Editar tasas**, cambie un valor y guarde: la franja
    cambia al instante. Con el rol vendedor el editor no aparece.
57. Pulse **Consultar API** con internet: las tres tasas deben pasar a verde. Sin
    internet, la aplicaciÃ³n avisa y conserva las tasas anteriores.
58. La franja muestra el **porcentaje de variaciÃ³n** del euro y del USDT frente al
    dÃ³lar BCV (por ejemplo `+9,8%`).
59. **Vencido:** en CxC y CxP el KPI *Vencido* muestra el monto **y su porcentaje**.
60. Descargue CxC o CxP en Excel o PDF: la Ãºltima fila debe decir `Vencido X,X%`.
61. **Carga inicial:** Ajustes â†’ *Descargar plantilla Excel*. Debe abrir con las hojas
    Instrucciones, Empresa, Clientes, Proveedores, Productos y Empleados.
62. Llene dos clientes, un proveedor, un producto y un empleado; guarde el archivo.
63. Vuelva a Ajustes â†’ *Importar carga inicial*, suba el archivo y confirme el resumen.
    Con Â«reemplazarÂ» marcado, el sistema debe quedar solo con lo cargado.
64. **Carga masiva (mÃ³dulo):** menÃº Equipo â†’ *Carga masiva*. Debe mostrar los tres
    pasos, la verificaciÃ³n de arranque y el historial.
65. Suba el archivo con **Revisar archivo**: aparece el resumen y, si hay errores,
    la lista con el nÃºmero de fila. Nada debe cambiar todavÃ­a (compare los conteos).
66. Pulse **Aplicar carga**: se crean los datos, la verificaciÃ³n sube y la carga
    queda en el historial con sus totales.
67. **Por Ã¡rea:** en el mÃ³dulo, la barra de pestaÃ±as debe tener diez Ã¡reas (clientes,
    proveedores, vendedores, usuarios, empleados, inventario, bancos, CxC, CxP, gastos).
68. Descargue la plantilla de **una** Ã¡rea: el archivo debe traer Instrucciones y esa hoja.
69. Cargue Clientes y despuÃ©s CxC: la factura de apertura debe sumar a la cartera pero
    **no** a las ventas del mes. Igual con Proveedores y CxP.
70. **NavegaciÃ³n:** entre las Ã¡reas use los botones **â† / â†’** y las pestaÃ±as; al pulsar
    una pestaÃ±a la tarjeta debe cambiar de Ã¡rea y el contador decir Â«Ãrea N de 10Â».
71. **Libro de ventas** (AnÃ¡lisis): una lÃ­nea por factura con RIF, nÃºmero y total;
    los totales deben cuadrar y el IVA coincidir con el de las facturas.
72. **Libro de compras:** cambie de mes con â† / â†’ hasta uno con compras recibidas.
73. **Libro de inventario:** cambie de ejercicio; cada artÃ­culo debe cumplir
    `inicial + compras âˆ’ ventas = final`. Exporte a Excel y PDF.
74. **Tareas:** menÃº OperaciÃ³n â†’ *Tareas*. El calendario debe mostrar el mes con los
    dÃ­as clicables y un nÃºmero en los dÃ­as con pendientes.
75. Pulse un dÃ­a: la lista se filtra y el botÃ³n *Ver todas* vuelve al listado completo.
76. Como administrador, cree una tarea, asÃ­gnela a un usuario y complÃ©tela con **Listo**.
77. Con el rol vendedor, el formulario de alta no aparece y **Borrar** tampoco.
78. **Acceso:** abra `costear.html` sin sesiÃ³n: debe pedir entrar y no mostrar datos.
79. Cree una cuenta desde **Crear cuenta**: entra directo y la barra muestra su nombre y **Salir**.
80. Pulse **Salir**, vuelva a entrar con su correo y contraseÃ±a.
81. **RecuperaciÃ³n:** enlace *OlvidÃ© mi contraseÃ±a*, responda la pregunta y defina una nueva; la vieja deja de servir.
82. **SuscripciÃ³n:** venza la fecha en Ajustes o desde el cÃ³digo y verÃ¡ la pantalla de planes; al activar uno vuelve al sistema.
83. **Landing:** abra `index.html` y compruebe logo, mÃ³dulos, planes y los botones *Entrar* y *Crear cuenta*.
84. **Flota:** menÃº OperaciÃ³n â†’ *Flota*. Debe ver 4 vehÃ­culos, 3 activos y 1 en taller.
85. PestaÃ±a **Fletes**: programe uno, pase a *En ruta* y luego a *Entregado*. Un entregado no vuelve atrÃ¡s.
86. PestaÃ±a **Mantenimiento**: registre un servicio; el odÃ³metro del vehÃ­culo debe subir y, si marca *Dejar en taller*, el vehÃ­culo pasa a mantenimiento.
87. Un vehÃ­culo en taller no debe aparecer al programar un flete.
88. **Mensajes:** menÃº OperaciÃ³n â†’ *Mensajes*. La bandeja debe traer conversaciones y el menÃº un contador de no leÃ­dos.
89. Abra una conversaciÃ³n: se ven los mensajes y el contador baja. Responda y el mensaje aparece al instante.
90. Registre una segunda cuenta con el correo de otra persona del directorio: verÃ¡ su propia bandeja y podrÃ¡ responder.
91. **Identidad:** el logo debe ser la C abierta con tres barras doradas; la paleta es verde-teal con sidebar profundo.
92. **MenÃº por Ã¡reas:** la barra lateral debe mostrar nueve Ã¡reas (Panel, Comercial, AlmacÃ©n, Costos, Caja y finanzas, Impuestos, AnÃ¡lisis, Personal, Sistema).
93. **Costos:** el Ã¡rea Costos muestra Costeo, Recetas, CIF, Inventario, ProducciÃ³n, Activos fijos y Unidades.
94. **Inventarios de producciÃ³n:** abra `#/inventarios`; debe ver cinco pestaÃ±as (Materias primas, Insumos, Empaques, Etiquetas, Productos terminados) con existencia, mÃ­nimo, costo promedio, valor y acciones Entrada, Kardex, Editar y Desactivar (Salida y Ajuste dentro del Kardex). En Materias primas debe estar la tarjeta Productos base disponibles y en el editor de recetas los productos base se eligen dentro de Materia prima.
95. **Entrada de insumo:** registre una compra en la unidad de compra; la existencia sube, el costo promedio se recalcula y el kardex deja el movimiento.
96. **ProducciÃ³n:** cree una orden con un producto que tenga receta, marque *Consumir los insumos y terminar ahora*; debe descontar insumos, generar producto terminado y mostrar el desglose del costo.
97. **Traslado a ventas:** desde Productos terminados, traslade unidades; deben salir del almacÃ©n de producciÃ³n, entrar al inventario de mercancÃ­a y quedar registradas en ambos kardex.
98. **RequisiciÃ³n:** abra `#/requisiciones`, cree una con insumos, apruÃ©bela y conviÃ©rtala. Debe aparecer una OC en borrador; todavÃ­a no mueve stock ni CxP.
99. **Tiempos:** abra `#/tiempos`, registre horas extra y nocturnas de un empleado y genere la nÃ³mina; el recibo debe usar esas horas.
100. **Calidad:** en una orden de producciÃ³n terminada registre aprobado, observado o rechazado; una orden en proceso no debe aceptarlo.
101. **Factura electrÃ³nica:** en una factura, pulse *Emitir factura electrÃ³nica*; debe quedar `FE-FACT-â€¦` y descargar el PDF. Volver a pulsar no duplica.
102. **ConciliaciÃ³n:** abra `#/conciliacion`, escriba el saldo del extracto, marque movimientos y guarde; debe ver la diferencia y el historial.
103. **Contabilidad:** abra `#/contabilidad`; los asientos deben cuadrar dÃ©bito = crÃ©dito y el balance debe mostrar activo = pasivo + patrimonio.
104. **Flujograma:** compruebe que una compra de insumo llega al kardex, la producciÃ³n consume, el terminado se traslada, la venta cobra o queda en cartera y el asiento aparece en contabilidad.

---

## 3. AuditorÃ­a automÃ¡tica

```bash
node auditoria/auditar-costear.mjs
```

Resultado esperado: **253/253 en verde**.

| Bloque | QuÃ© comprueba |
|---|---|
| Estructura | documento completo, autocontenido; salidas de red explícitas para tasas, pagos, Telegram y `/api/nube` |
| Semilla | 20 productos, 18 clientes, 4 vendedores, 8 proveedores, gastos, compras |
| Dominio | montos, conversiÃ³n reversible, antigÃ¼edad en 5 tramos |
| Pedidos | ciclo completo, stock exacto, factura al entregar, bloqueos |
| Cobranza | conversiÃ³n Bsâ†’USD, saldo intacto hasta verificar, sobrepago, rechazo |
| CatÃ¡logo | cÃ³digo Ãºnico, tres precios por tarifa, ajuste sin negativos |
| Finanzas | costo de ventas desde lÃ­neas, estado de resultados, flujo de caja |
| IVA | base + impuesto = total en facturas, compras y pedidos; exentos; snapshot por documento; IVA a pagar |
| Caja y POS | venta cobra, descuenta stock, entra a banco; cierre calcula esperado y diferencia; no dos turnos |
| Devoluciones | venta repone stock y baja cartera; compra baja CxP y saca stock; no supera saldo |
| Kardex | apertura + entradas âˆ’ salidas = existencia; filas coherentes |
| Relaciones | CxC y CxP suman sus totales; clientes sin comprar respeta el umbral y el orden |
| NÃ³mina | recibo cuadra (neto = asignaciones âˆ’ deducciones); parÃ¡metros afectan el neto; generar paga y no se repite; permisos |
| ExportaciÃ³n | el XLSX es un ZIP con hoja, estilos y autor; el PDF tiene cabecera, pÃ¡ginas, xref y cierre; documentos coherentes; botones presentes |
| Copyright | el autor aparece en la interfaz, en Ajustes y en el archivo |
| Libro de nÃ³mina | 4 hojas con nombres y anchos correctos; XLSX contiene las 4 |
| Prestaciones | dÃ­as = aÃ±os Ã— 60 + aÃ±os Ã— 2; monto = diario integral Ã— dÃ­as; total cuadra |
| Tasas | tres tasas en la franja; ediciÃ³n solo admin; respuesta de API interpretada; sin red conserva la Ãºltima buena |
| Tasas (variaciÃ³n) | el % frente al dÃ³lar se calcula; el botÃ³n de la API es `type="button"` |
| Cartera vencida | el vencido es el primer tramo; porcentaje en la vista y en el reporte |
| Carga inicial | plantilla de 6 hojas; se genera y se vuelve a leer; importa y reemplaza; valida precios y fechas; permisos |
| Lector XLSX | tolera archivos de Excel con atributos en otro orden |
| Carga masiva | tres pasos en pantalla; anÃ¡lisis previo sin tocar el estado; historial con totales; verificaciÃ³n de arranque |
| Carga por Ã¡rea | diez Ã¡reas con plantilla; cartera con aperturas que no cuentan como venta; bancos, gastos, vendedores y usuarios |
| Libro de ventas | una lÃ­nea por factura; total = base + exentas + IVA; IVA igual a las facturas |
| Libro de compras | una lÃ­nea por orden recibida; totales y base cuadran |
| Libro de inventario | inicial + compras âˆ’ ventas = final; valor final a costo |
| Tareas | semilla con usuarios y tareas; crear valida fecha/tÃ­tulo/responsable; completar y reabrir; borrar solo gestor; calendario y lista se dibujan |
| Acceso | SHA-256 verificado con vectores; registro con validaciones; login/logout; recuperaciÃ³n; sin sesiÃ³n no se ve nada |
| SuscripciÃ³n | prueba de 14 dÃ­as, vencimiento y activaciÃ³n por 30 dÃ­as |
| Landing | documento completo, logo, enlaces a las rutas, planes y sin recursos externos (auditorÃ­a aparte) |
| Flota | semilla coherente; placa Ãºnica; flete de programado a entregado; vehÃ­culo en taller bloqueado; mantenimiento sube odÃ³metro; alertas y permisos |
| Mensajes | semilla con no leÃ­dos; enviar valida; marcar leÃ­do; dos cuentas conversan; bandeja e hilo se dibujan |
| Gastos | registro, aprobaciÃ³n, pago con efecto en banco, saldo insuficiente, presupuesto, gasto fijo |
| Compras | crear, recibir (entra stock), pagar (sale banco), no pagar de mÃ¡s |
| Reportes | los totales por producto, categorÃ­a y cliente igualan la pedido |
| Respaldo | exporta e importa el estado; rechaza archivos invÃ¡lidos |
| Permisos | los cuatro roles contra sus lÃ­mites, incluida la separaciÃ³n de funciones |
| Vistas | todas las pantallas sin `undefined`, `NaN` ni objetos, con etiquetas balanceadas |
| Costos | semilla, unidades, insumos, receta, simulaciÃ³n, aplicaciÃ³n de costo, activos y parÃ¡metros |
| Inventarios | cuatro clases con existencia y kardex; valorizaciÃ³n; entrada con promedio; salida sin negativos; ajuste por conteo |
| ProducciÃ³n | consumo real, costo del lote, unidad, terminados, faltantes, anulaciÃ³n y traslado a ventas |
| Procesos | requisiciÃ³n â†’ aprobaciÃ³n â†’ OC; tiempos â†’ nÃ³mina; calidad del lote; factura electrÃ³nica idempotente |
| ConciliaciÃ³n | saldo de libros contra extracto, diferencia, marca de movimientos e historial |
| Contabilidad | asientos automÃ¡ticos cuadran; balance general cuadra; resultados y exportaciÃ³n |
| Seguridad | el HTML escapa contenido escrito por el usuario |
| Arranque | monta, navega a las rutas (incluida MÃ³dulos), cambia de rol y alterna moneda |

El script ejecuta el `<script>` real del archivo en un contexto aislado con un DOM
mÃ­nimo. No sustituye su revisiÃ³n visual, pero garantiza que la lÃ³gica hace lo que dice.

---

## 4. Persistencia

- Clave de almacenamiento: `costear.estado.v1` (versiÃ³n 14 del estado; migra desde `timon.estado.v1`).
- Si el navegador bloquea `localStorage` (algunos lo hacen con `file://`), la
  aplicaciÃ³n **sigue funcionando** en memoria, pero olvida los cambios al recargar.
- **Restablecer datos** devuelve la semilla; **Importar respaldo** restaura una copia.

---

## 5. LÃ­mites que debe conocer

| LÃ­mite | Detalle |
|---|---|
| **La autenticaciÃ³n es simulada** | El rol se elige en un desplegable. No hay contraseÃ±as ni sesiones porque no hay servidor. En la versiÃ³n con backend (`src/server.js`) sÃ­ hay login real con PBKDF2 y permisos de servidor. |
| **Sin concurrencia** | Un hilo, un navegador. No hay bloqueo de stock entre dos usuarios simultÃ¡neos. |
| **BitÃ¡cora no criptogrÃ¡fica** | Se puede alterar desde la consola. En el backend la escribe solo el servidor. |
| **Sin retenciones** | Calcula IVA trasladado y crÃ©dito fiscal, pero no retenciones de ISLR/IVA ni libros fiscales. || **Datos locales** | Nada sale del equipo salvo la consulta de tasas, que es opcional y tiene respaldo manual. |

Este archivo sirve para **auditar el producto y su lÃ³gica**. La versiÃ³n con servidor
es la que aporta autenticaciÃ³n y permisos reales.

---

## 6. Estructura interna

```
costear.html
â”œâ”€â”€ <style>      sistema de diseÃ±o completo
â””â”€â”€ <script>
    â”œâ”€â”€ utilidades        escape, formatos es-VE, fechas, parseMonto, CSV
    â”œâ”€â”€ permisos          ROLES, MATRIZ (12 acciones) y puede()
    â”œâ”€â”€ semilla           sembrar() determinista (ventas, gastos, compras)
    â”œâ”€â”€ persistencia      cargar() / guardar() / importarRespaldo()
    â”œâ”€â”€ consultas         stock, cartera, resultados, flujo, CxP, reportes
    â”œâ”€â”€ acciones          pedidos, cobros, catÃ¡logo, gastos, compras, tasa
    â”œâ”€â”€ componentes       iconos, badge, money, tabla, kpi, grÃ¡fico
    â”œâ”€â”€ vistas            centro, pedidos, cobranza, finanzas, gastos,
    â”‚                     compras, inventario, clientes, vendedores,
    â”‚                     reportes, ajustes
    â””â”€â”€ eventos           delegaciÃ³n de click/change/submit y router por hash
```

Cada acciÃ³n valida, registra en la bitÃ¡cora, guarda y devuelve `{ ok: true }` o
`{ ok: false, error }`. Ninguna vista modifica el estado: solo lo lee.

