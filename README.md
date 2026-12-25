# Costear — Costos, ventas y gestión para pymes

> **Términos y condiciones:** [documento legal](TERMINOS-Y-CONDICIONES.md) · [versión pública para imprimir](terminos.html). Versión 1.0, vigente desde el 18/12/2026.

## Demo guiada

Para probar todo sin configurar nada:

```powershell
.\abrir-demo.cmd
```

Abre `http://127.0.0.1:4175/` con 26 módulos activos, datos conectados y una guía
de 64 comprobaciones. Cuenta: `demo@costear.test` / `demo1234`. Incluye un video
explicativo de 78 s (`demo/ver-video.html`) y el manual de uso navegable y PDF
(`manual/MANUAL-DE-USO.html`). Detalle en `demo/README.md`, `demo/GUIA-DEMO.md`,
`demo/GUION-VIDEO.md` y `manual/README.md`.

---

Sistema propio de gestión: estructura de costos (inventario único de producción,
productos base, CIF, recetas, órdenes de producción, mano de obra y depreciación),
requisiciones, tiempos, calidad, factura electrónica,
contabilidad gerencial con asientos y balance, conciliación bancaria, pedidos,
inventario, cuentas por cobrar, vendedores y
tesorería en una sola pantalla, con doble moneda (USD y Bs) y tasa BCV.

El archivo HTML se construyó desde cero: **sin dependencias externas, sin código de terceros y sin marca ajena**. Las ediciones de archivo único siguen siendo autocontenidas; el modo «Empresa en línea» usa el cliente oficial `@libsql/client` en el servidor de Vercel.

> **Tres ediciones de archivo único.** `costear.html` es la edición completa,
> `costear-comercial.html` la de compra y venta, y `costear-basic.html` la esencial
> sin Costos, Flota, Nómina ni Vendedores. Las tres se venden **por módulos**: el
> administrador activa y desactiva cada pieza y sus áreas internas desde `#/modulos`. Detalles, catálogo
> y precios en `MODULOS.md`. Este README documenta el backend de `src/`.
>
> **Costear Agrícola 2.0** es una cuarta edición independiente (`costear-agricola.html`)
> para varias fincas: tablero con avisos, siembra, engorde, ordeño, fichas
> individuales de animales, cosechas y beneficio, inventario con kardex y recetas,
> personal y nómina, centros de costo y NIC 41, informes Excel/PDF y ayuda
> integrada. No usa la licencia por módulos. Su manual en PDF y el video
> explicativo están en `documentos/agricola-2.0/`. Las tasas BCV y USDT pueden
> actualizarse con la API local de `api-tasas/` (puerto 4178); la app también
> consulta directamente las fuentes públicas si la API no está disponible.

---

## 1. Origen y límite legal

El punto de partida fue el panel público de [nexiacontrol.com](https://nexiacontrol.com):
un ERP venezolano para distribuidoras, y la descripción pública de una aplicación
de estructura de costos. De allí se tomó **únicamente la descripción funcional**
(qué módulos existen, qué indicadores muestran, cómo tratan la tasa BCV, los
insumos, las recetas y la depreciación).

No se copió, ni se intentó acceder a:

- cuentas, datos o endpoints privados de ningún cliente (la ruta `/clardi-c-a/...`
  está autenticada y no se tocó);
- código fuente, hojas de estilo, iconografía, textos ni diseño de Nexia Control;
- su base de datos, su esquema de nombres ni su identidad visual.

Todo el código de este repositorio es original, la marca "Costear" es propia, los
textos son redacción nueva y los datos de demostración son ficticios. La
equivalencia es **funcional**, que es lo que la ley de propiedad intelectual no
prohíbe: las ideas y los flujos no son objeto de derecho de autor, la expresión sí.

---

## 2. Cómo se ejecuta

Requisito: **Node.js 24 o superior** (usa `node:sqlite`, el SQLite integrado).

```bat
start.cmd
```

o directamente:

```bash
node --no-warnings src/server.js
npm test          # auditoría automatizada (41 pruebas)
```

Luego abra **http://127.0.0.1:4173**

> **Versión de un solo archivo.** `costear.html` es la misma aplicación empaquetada sin
> servidor: se abre con doble clic, guarda en el navegador e incluye Finanzas, Gastos,
> Compras y Reportes. Su guía de auditoría está en [AUDITORIA-HTML.md](AUDITORIA-HTML.md).

| Acceso | Rol |
|---|---|
| `admin@costear.local` / `demo1234` | Administrador |
| `cobranza@costear.local` / `demo1234` | Administración |
| `despacho@costear.local` / `demo1234` | Despacho |
| `vendedor1@costear.local` … `vendedor4@costear.local` / `demo1234` | Vendedor |

Variables de entorno: `PORT` (4173), `HOST` (127.0.0.1), `COSTEAR_DB`.
Para regenerar los datos de demostración: `npm run reset`.

> Las credenciales de la tabla anterior son del **servidor local**. La app de un
> solo archivo usa cuentas locales guardadas en el navegador; si se publica con
> «Empresa en línea», los empleados entran con el código de empresa. Ver sección 13.

---

## 3. Roles y permisos

Los permisos se aplican **en el servidor**, no solo ocultando botones.

| Acción | admin | administración | despacho | vendedor |
|---|:--:|:--:|:--:|:--:|
| Crear pedidos | ✓ | ✓ | ✓ | ✓ |
| Aprobar / despachar / entregar | ✓ | ✓ | ✓ | — |
| Cobranza: abonar y verificar | ✓ | ✓ | — | — |
| Clientes, productos, inventario | ✓ | ✓ | — | — |
| Vendedores y tasa BCV | ✓ | ✓ | — | — |
| Crear usuarios | ✓ | — | — | — |

Una acción no permitida responde **403** con explicación; la interfaz no muestra el
botón que el rol no puede usar. Esta tabla describe el servidor Node de `src/`.
En la app HTML de un solo archivo el alta de usuarios corresponde al master
comprador, según la sección 13.

---

## 4. Qué hace

### Centro de Control
Dinero disponible consolidado, cartera con vencido, ventas y cobros del mes con
variación, gráfico de seis meses (SVG generado en el servidor), antigüedad en cinco
tramos, rendimiento por vendedor con meta, y alertas vivas: pagos por verificar,
productos bajo mínimo y pedidos en curso.

### Pedidos
Precio automático según la tarifa del cliente, existencia visible al armar el pedido,
y el flujo `borrador → aprobado → despachado → entregado` con reglas duras:

- no se aprueba sin existencia suficiente;
- el despacho descuenta inventario del depósito con más unidades;
- la entrega emite la factura y la mete en cartera con los días de crédito del cliente;
- las transiciones inválidas se rechazan (no se puede saltar de borrador a entregado).

### Cobranza
Facturas abiertas por vencimiento con días de atraso, abonos en USD o Bs convertidos
a la tasa del día, y **verificación obligatoria**: un pago no reduce la deuda ni entra
al banco hasta que alguien lo confirma. Rechazar deja todo intacto.

### Catálogo e inventario
- Alta y edición de clientes (código, tarifa, vendedor, días y límite de crédito).
- Alta de productos con precio por tarifa (Lista / Mayor / Distribuidor) y existencia inicial.
- Ajuste de existencia por depósito, con cantidad positiva o negativa, y bloqueo si
  dejaría el stock en negativo.
- Alta de vendedores con meta mensual.
- Alta de usuarios con rol y contraseña validada.

### Ajustes
Tasa BCV editable (los documentos emitidos conservan su tasa), saldos por cuenta,
últimos movimientos de tesorería y listado de usuarios.

---

## 5. Decisiones técnicas

| Decisión | Por qué |
|---|---|
| Dinero en **enteros de centavos** | Sumar saldos en coma flotante descuadra centavos; en cobranza eso no se perdona. |
| Tasa en **centésimas** (`11275` = Bs 112,75) | La conversión queda en aritmética entera: `bs = round(usd × tasa / 100)`. Un solo punto de redondeo. |
| **Un solo SQL** en `repo.js` | Las vistas no improvisan datos; el negocio se audita en un archivo. |
| **Transacciones** en cada mutación | Aprobar un pedido toca pedidos, inventario y auditoría: o pasa todo, o no pasa nada. |
| **Auditoría** de cada acción | Quién creó, aprobó, despachó, verificó y actualizó la tasa. |
| Sesiones en **SQLite** | Reiniciar el servidor ya no expulsa a todo el mundo. |
| HTML en el servidor, JS mínimo | Arranca sin compilar ni `node_modules`. El navegador recibe ~9 KB de JS. |
| Contraseñas **PBKDF2** (120 000 iteraciones, sal por usuario) | Nunca se guarda una clave en claro, ni en la demo. |

---

## 6. Estructura

```
costear/
├── start.cmd              lanzador para Windows
├── package.json
├── data/costear.db          base SQLite (se crea sola)
├── public/
│   ├── app.css            sistema de diseño completo
│   └── app.js             moneda, modales, búsqueda, armado de pedidos
├── src/
│   ├── server.js          HTTP, rutas, sesiones, permisos, CSRF
│   ├── auth.js            PBKDF2, validación de claves, límite de intentos
│   ├── db.js              esquema SQLite y transacciones
│   ├── domain.js          dinero, tasa, antigüedad, formato es-VE
│   ├── repo.js            consultas y reglas de negocio
│   ├── seed.js            datos de demostración deterministas
│   └── ui/
│       ├── layout.js      armazón, iconos, componentes, login
│       └── pages.js       las pantallas
├── tests/audit.test.mjs   41 pruebas
├── tests/nube.test.mjs    40 comprobaciones del modo en línea y registro de empresas
└── tools/q.mjs            consulta rápida para verificación manual
```

---

## 7. Auditoría: qué se encontró y qué se corrigió

| # | Hallazgo | Severidad | Corrección |
|---|---|---|---|
| 1 | Cualquier usuario autenticado podía crear usuarios, cambiar la tasa y aprobar pedidos | **Alta** | Permisos por rol en el servidor (403) y botones condicionados en la interfaz |
| 2 | Sin protección CSRF | **Alta** | Cookie `SameSite=Strict` + validación de `Origin`/`Referer` en toda mutación |
| 3 | Las sesiones vivían en memoria y morían al reiniciar | Media | Tabla `sesiones` en SQLite con expiración y limpieza |
| 4 | Sin límite de intentos de acceso | Media | Bloqueo tras 8 fallos en 5 minutos, por correo y por IP |
| 5 | No se podían crear clientes, productos, vendedores ni usuarios desde la interfaz | **Alta** (funcional) | Formularios con validación en el servidor |
| 6 | No había forma de ingresar mercancía al inventario | **Alta** (funcional) | Ajuste por depósito, con bloqueo de existencia negativa |
| 7 | Sin cabeceras de seguridad | Media | `Content-Security-Policy`, `X-Frame-Options: DENY`, `nosniff` |
| 8 | El código de cliente era editable pero se ignoraba al guardar | Baja | Campo de solo lectura en edición |
| 9 | Armar un pedido sin catálogo rompía el formulario | Baja | Redirección guiada con mensaje |
| 10 | Hashing de claves mezclado con los datos de demostración | Baja | Movido a `src/auth.js` |

**No cubierto por esta auditoría:** la apariencia renderizada (no hay navegador
automatizado en este entorno), pruebas de carga o concurrencia, HTTPS, copias de
seguridad y validación contra el Turso de producción.

---

## 8. Verificación

`npm test` ejecuta 41 pruebas contra un servidor real con base en memoria:

| Grupo | Qué comprueba |
|---|---|
| Dominio (4) | formato de montos, conversión bimonetaria reversible, antigüedad en 5 tramos, fechas |
| Acceso (5) | redirección sin sesión, 401 en API, credenciales inválidas, cookie `HttpOnly`+`Strict`, salida |
| Centro (2) | los indicadores y alertas se renderizan; cabeceras de seguridad |
| Seguridad (2) | mutación con origen ajeno → 403; sesión persistida en base |
| Pedidos (3) | ciclo completo con descuento de stock y factura; bloqueo sin existencia; transición inválida |
| Cobranza (4) | abono en Bs convertido; saldo intacto hasta verificar; sobrepago rechazado; rechazo no afecta banco |
| Catálogo (4) | alta y edición de cliente; producto con 3 precios; ajuste de stock sin negativos; usuario con clave hasheada |
| Autorización (3) | vendedor crea pedidos pero no administra; despacho mueve pedidos sin cobrar; administración gestiona catálogo |
| Navegación (2) | las 16 pantallas responden 200 con documento completo; 404 claro |
| Pagos (11) | clave de API, precios, Stripe, webhooks firmados, MercadoPago, transferencia, modo de prueba, empresa, CORS y auditoría |

Resultado actual: **41/41 en verde (incluye la pasarela)**.

La app de un solo archivo tiene sus propias auditorías: maestra 254/254, comercial
36/36, Basic 36/36, 3D 254/254 y landing 9/9. El modo «Empresa en línea» se prueba
de punta a punta con `node tests/nube.test.mjs` (40/40): publica desde un navegador
simulado, entra desde otro, comprueba el registro de una empresa nueva, master
único, cupo Básico y el rechazo de escalamientos de cuentas por empleados.

---

## 9. Lo que falta para ser "mejor" de verdad

1. **Portal del vendedor** (móvil): pedidos desde la calle, visitas, cobros con foto.
2. **Portal del cliente (B2B)**: lista con su tarifa, pedidos propios, estado de cuenta.
3. **Despacho**: bultos, guía, firma y foto de entrega.
4. **Cuentas por pagar** y punto de venta con cierre de caja.
   *(En `costear.html` las cuentas por pagar, gastos y finanzas ya están implementadas;
   falta llevarlas al backend.)*
5. **Importación desde Excel** de productos, clientes y saldos iniciales.
6. **Reportes exportables** y libro de ventas.
7. **Tasa BCV automática** desde una fuente oficial, con registro de cada cambio.
8. **Bitácora visible** en pantalla (la tabla `auditoria` ya se llena, falta la vista).

---

## 10. Advertencia de despliegue

La autenticación es real y los permisos se aplican en el servidor, pero para
publicarlo en internet faltan: **HTTPS**, copias de seguridad programadas, límite de
intentos distribuido si se escala a varias instancias, y un proceso de alta de
empresas. Nada de eso está en esta versión.

El modo «Empresa en línea» de la app HTML guarda un estado JSON compartido y
autentica a los empleados contra las cuentas de ese estado. Los permisos de la app
se siguen evaluando en el cliente; es un acceso multiusuario para una empresa de
confianza, no un backend de autorización con aislamiento por rol.

---

## 11. Pasarela de pagos

El servidor cobra la licencia de Costear con **Stripe Checkout**, **MercadoPago
Checkout Pro**, **transferencia** o **modo de prueba**. La app de un solo archivo
se conecta con una clave de API (`X-Costear-Api-Key`), no con la cookie de sesión.

```powershell
$env:PAGOS_MODO = 'test'          # 'live' deshabilita el modo de prueba
$env:PAGOS_BASE_URL = 'http://127.0.0.1:4173'
$env:STRIPE_SECRET_KEY = 'sk_test_...'
$env:STRIPE_WEBHOOK_SECRET = 'whsec_...'
$env:MP_ACCESS_TOKEN = 'APP_USR-...'
$env:MP_WEBHOOK_SECRET = '...'
node src/server.js
node tools/clave-pagos.mjs --empresa 1 --nombre "Costear HTML"
```

Rutas:

| Método y ruta | Para qué |
|---|---|
| `POST /api/pagos/checkout` | Crea la orden y la sesión del proveedor |
| `GET /api/pagos/estado?referencia=` | Consulta el estado para la app |
| `POST /api/pagos/:id/verificar` | Aprueba/rechaza una transferencia (admin) |
| `POST /api/pagos/:id/sandbox` | Pago de prueba (solo modo test) |
| `POST /api/pagos/claves` | Crea una clave de API (admin) |
| `POST /api/pagos/webhook/stripe` | Webhook firmado de Stripe |
| `POST /api/pagos/webhook/mercadopago` | Webhook firmado de MercadoPago |
| `GET /pago/ok`, `GET /pago/error` | Páginas de retorno |

Garantías: el monto se recalcula contra el catálogo del servidor, la firma HMAC se
verifica con tolerancia, la confirmación es idempotente y un monto o moneda
distintos dejan la orden en revisión. Las claves secretas nunca salen del entorno.

---

## 12. Reporte diario por Telegram

Costear envía un resumen diario a las **19:00** con ventas, compras, gastos,
inventario, bancos, cuentas por cobrar y cuentas por pagar.

1. En Telegram, cree un bot con **@BotFather** y copie el **token**.
2. Abra el chat del bot, escriba **/start** y obtenga su **chat ID** con
   **@userinfobot**.
3. En Costear entre a **Relaciones → Reporte diario**, pegue el token y el chat ID,
   active **Enviar todos los días**, guarde y pruebe con **Enviar ahora**.
4. Ejecute una vez `reportes\programar-reporte-diario.cmd`. Crea la tarea de
   Windows **Costear - Reporte diario** para abrir la app todos los días a las
   19:00.

El token se guarda solo en el navegador (`localStorage`) y no viaja en el
respaldo. La tarea abre Costear en el navegador predeterminado; si la app está
abierta, el temporizador interno también envía a las 19:00. Si el equipo está
apagado a esa hora, el envío se hace cuando vuelva a abrir Costear.

Para quitar la tarea:

```bat
schtasks /Delete /TN "Costear - Reporte diario" /F
```

---

## 13. Empresa en línea (multiusuario)

La versión publicada en Vercel permite que los empleados entren desde sus propios
equipos. El estado de la empresa se guarda en Turso (libSQL) y se sincroniza
automáticamente desde la app de un solo archivo.

**Qué necesita**

- Un proyecto de Vercel conectado a una base Turso con `TURSO_DATABASE_URL` y
  `TURSO_AUTH_TOKEN` en Production, Preview y Development.
- `api/nube.mjs` en la raíz del proyecto y `@libsql/client` en `package.json`.
- Vercel instala las dependencias (`installCommand: npm install`); el resto del
  sitio se sigue sirviendo como archivos estáticos.

**Registrar una empresa nueva**

1. Desde la landing, pulse **Registrar empresa** (o abra `#/registro`).
2. Indique nombre y RIF de la empresa, plan y los datos del comprador (nombre,
   correo, clave y pregunta de recuperación).
3. La app crea una base limpia con la empresa, la tasa, el IVA, la configuración y
   **un único master: el comprador**. No copia clientes, ventas, empleados ni
   cuentas de otra empresa. En el mismo paso la publica en Turso y le asigna un
   **código propio de 10 caracteres**. Cada empresa queda en su propia fila/estado;
   los datos de una no se mezclan con los de otra.
4. El master ve el código en **Usuarios → Empresa en línea** y lo comparte. Solo
   el master agrega empleados en **Usuarios → Crear usuario**, con el cupo de su
   plan: **Básico 1, Profesional 5 y Empresa 999 empleados activos adicionales al
   master**. El alta de suscriptores/cuentas y el cambio de plan también son solo
   del master.
5. Cada empleado abre `#/entrar?empleado=1`, usa el formulario **Empresa en línea**,
   escribe el código, su correo y su clave.
6. Los cambios se guardan en la nube unos 0,8 s después de cada guardado. Si dos
   personas editan a la vez, la versión vieja recibe un conflicto y debe recargar la
   página para no pisar cambios.

**Si ya tiene una empresa local**

Un master puede usar **Publicar empresa en línea** en su empresa actual. Cada
publicación crea otro código y otro estado independiente; no reemplaza los datos de
las empresas anteriores. Para una empresa completamente nueva use el registro desde
la landing.

**Notas**

- Hay exactamente un master por empresa: la cuenta que adquirió el sistema. El
  master no se puede desactivar ni cambiar de rol. Ya no existe la casilla
  **Perfil master** al crear usuarios; las cuentas nuevas siempre son empleados.
- La cuenta del autor no se convierte en master por tener su correo: eso solo
  ocurre si registra o compra una empresa. Su cuenta de autor conserva su protección
  y licencia de autor, pero no es master automático de empresas de clientes.
- Si la empresa ya se publicó en ese navegador, el código queda guardado. Al cerrar
  sesión se borra el token, pero se conserva el código para volver a entrar.
- El código de empresa no sustituye la clave de cada empleado: la API valida el
  correo y la contraseña interna contra las cuentas publicadas.
- La API expone `publicar`, `entrar`, `estado`, `guardar` y `ping` en `POST /api/nube`.
  `publicar` exige un master activo y un solo master; la API rechaza un segundo
  master, el exceso de cupo, el alta de cuentas y el cambio de plan por empleados.
  Los administradores empleados pueden gestionar roles, licencia y suscriptores
  existentes, pero no tocar al master ni crear cuentas nuevas. Las sesiones duran
  30 días y se guardan fuera del estado compartido.
- El estado compartido incluye las cuentas y sus hashes de contraseña. El modo está
  pensado para el equipo de una misma empresa; no use el mismo código con terceros.
- Disponible en la edición completa, comercial, Basic y 3D; Costear Agrícola sigue
  su flujo independiente.
- Los cambios en las cuentas y los datos llegan a otros empleados cuando su app
  sincroniza, recarga o vuelven a entrar.

**Prueba local**

```bash
node tests/nube.test.mjs
```

40/40 comprobaciones. Usa un archivo libSQL temporal; no necesita Turso.
