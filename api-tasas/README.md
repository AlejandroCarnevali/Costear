# Costear Tasas · API local de BCV y USDT

Servicio local, sin dependencias externas, que consulta **BCV USD**, **BCV EUR** y
**USDT** para que Costear Agrícola actualice las tasas de moneda. Se ejecuta en
`127.0.0.1:4178`, entrega JSON con CORS y cachea las respuestas unos minutos.
Requiere Node.js 18 o superior (probado con Node 24).

## Arranque

- Doble clic en `abrir-costear-agricola.cmd`: inicia la API (si Node está
  disponible) y abre la aplicación.
- Doble clic en `abrir-tasas-api.cmd`: inicia solo la API y deja la ventana
  abierta para ver los mensajes.
- Manual:

```powershell
cd C:\Users\aleja\Desktop\REA\costear
node api-tasas/servidor.mjs
```

Si se cierra la ventana de la API, la aplicación sigue funcionando: conserva la
última tasa guardada y, al abrir o pulsar **Actualizar**, intenta el respaldo
directo en las fuentes públicas.

## Endpoints

### `GET /api/tasas`

Devuelve las tres tasas. Los valores están en **bolívares por unidad**.

```json
{
  "ok": true,
  "servicio": "Costear Tasas",
  "version": "1.0.0",
  "moneda": "VES",
  "unidad": "bolívares por unidad",
  "actualizado": "2026-12-17T11:57:44.824Z",
  "cacheado": false,
  "parcial": false,
  "tasas": {
    "usd": {
      "valor": 939.9151,
      "fuente": "BCV · DolarApi",
      "fecha": "2026-12-17T00:00:00-04:00",
      "obtenido": "2026-12-17T11:57:44.824Z",
      "cacheado": false
    },
    "eur": {
      "valor": 1005.041817,
      "fuente": "BCV · DolarApi",
      "fecha": "2026-12-17T00:00:00-04:00",
      "obtenido": "2026-12-17T11:57:44.824Z",
      "cacheado": false
    },
    "usdt": {
      "valor": 1055.2995,
      "fuente": "Binance P2P · CriptoYa",
      "fecha": "2026-12-17T11:57:30.000Z",
      "obtenido": "2026-12-17T11:57:44.824Z",
      "cacheado": false
    }
  },
  "faltan": [],
  "avisos": [],
  "resumen": "USD: BCV · DolarApi · EUR: BCV · DolarApi · USDT: Binance P2P · CriptoYa"
}
```

- `?forzar=1` omite la caché y vuelve a consultar las fuentes.
- Si una sola fuente falla, las demás siguen respondiendo y la tasa faltante
  aparece en `faltan`; el código HTTP sigue siendo `200` mientras haya al menos
  una tasa.
- Si no hay ninguna tasa disponible, responde `503` con `ok: false`.

### `GET /api/salud`

Informa si el servicio está activo, la versión, el TTL y el estado de la caché
por moneda. No consulta internet.

### `GET /` o `GET /api`

Índice JSON con los endpoints disponibles.

### CORS y métodos

- `Access-Control-Allow-Origin: *` para que la aplicación abierta desde archivo
  o desde otro puerto local pueda consultar el API.
- Métodos: `GET`, `HEAD` y `OPTIONS`. Cualquier otro responde `405`.

## Fuentes y respaldos

| Tasa | Primera fuente | Respaldo |
|---|---|---|
| BCV USD | [DolarApi · dólar oficial](https://ve.dolarapi.com/v1/dolares/oficial) | [ExchangeRate-API](https://open.er-api.com/v6/latest/USD) (referencia) |
| BCV EUR | [DolarApi · euro oficial](https://ve.dolarapi.com/v1/euros/oficial) | ExchangeRate-API (referencia) |
| USDT | [CriptoYa · Binance P2P](https://criptoya.com/api/binancep2p/usdt/ves/1) | CriptoYa · Bybit P2P |

- La cotización de **USDT** es el **punto medio** entre compra y venta del P2P
  (Binance primero, Bybit como respaldo), expresada en bolívares por USDT.
- El respaldo BCV de ExchangeRate-API es una **referencia**: puede no coincidir
  exactamente con la tasa publicada por el BCV. Bajo uso normal se usa DolarApi,
  que publica la tasa oficial del BCV.
- Las tasas oficiales del BCV tienen fecha valor y pueden publicarse para el día
  hábil siguiente; el campo `fecha` conserva la fecha informada por la fuente.
- El API no usa claves, tokens ni cuentas privadas. Solo realiza peticiones GET a
  estos datos públicos.

## Caché y configuración

- Caché en memoria de **5 minutos** por defecto. La aplicación consulta cada
  30 minutos y al abrir.
- La aplicación primero intenta la URL `http://127.0.0.1:4178/api/tasas`. Si no
  está disponible, consulta directamente las mismas fuentes públicas con CORS.
- Variables de entorno:

| Variable | Default | Uso |
|---|---|---|
| `COSTEAR_TASAS_PORT` | `4178` | Puerto local (se escucha solo en `127.0.0.1`) |
| `COSTEAR_TASAS_TTL_MS` | `300000` | Vida de la caché en milisegundos |
| `COSTEAR_TASAS_TIMEOUT_MS` | `6000` | Tiempo máximo por petición a una fuente |

- La URL de la API también se puede cambiar desde **Tasas → API de tasas** en
  Costear Agrícola. La aplicación guarda las últimas tasas y su origen en el
  respaldo JSON.

## Verificación

```powershell
cd C:\Users\aleja\Desktop\REA\costear
node auditoria/auditar-api-tasas.mjs
```

La auditoría simula las fuentes, cubre caché, respaldos, respuestas parciales,
CORS, OPTIONS, 405/404 y el endpoint de salud. No depende de internet.

## Límites

- Los precios P2P son referencias de mercado, no una cotización ejecutable ni
  garantía de conversión.
- Si todas las fuentes fallan, el API no inventa valores: la aplicación conserva
  la última tasa guardada y avisa que no pudo actualizar.
- Este API no modifica datos de la finca ni guarda información personal.
