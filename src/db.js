// Costear — acceso a datos. SQLite embebido (node:sqlite), sin dependencias.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = join(here, '..', 'data');
const NUEVA = join(DATA_DIR, 'costear.db');
const ANTERIOR = join(DATA_DIR, 'timon.db');
export const DB_PATH = process.env.COSTEAR_DB || process.env.TIMON_DB
  || (existsSync(NUEVA) ? NUEVA : existsSync(ANTERIOR) ? ANTERIOR : NUEVA);

export const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS empresas (
  id            INTEGER PRIMARY KEY,
  nombre        TEXT    NOT NULL,
  rif           TEXT,
  ciudad        TEXT,
  tasa_cents    INTEGER NOT NULL DEFAULT 0,   -- bolívares por USD × 100
  tasa_fecha    TEXT    NOT NULL DEFAULT '',
  creado_en     TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS usuarios (
  id            INTEGER PRIMARY KEY,
  empresa_id    INTEGER NOT NULL REFERENCES empresas(id),
  email         TEXT    NOT NULL UNIQUE,
  nombre        TEXT    NOT NULL,
  rol           TEXT    NOT NULL CHECK (rol IN ('admin','administracion','vendedor','despacho')),
  password_hash TEXT    NOT NULL,
  activo        INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS vendedores (
  id           INTEGER PRIMARY KEY,
  empresa_id   INTEGER NOT NULL REFERENCES empresas(id),
  usuario_id   INTEGER REFERENCES usuarios(id),
  nombre       TEXT    NOT NULL,
  telefono     TEXT,
  meta_mes_cents INTEGER NOT NULL DEFAULT 0,
  activo       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS tarifas (
  id           INTEGER PRIMARY KEY,
  empresa_id   INTEGER NOT NULL REFERENCES empresas(id),
  nombre       TEXT    NOT NULL,
  descuento_pct INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS clientes (
  id                 INTEGER PRIMARY KEY,
  empresa_id         INTEGER NOT NULL REFERENCES empresas(id),
  codigo             TEXT    NOT NULL,
  nombre             TEXT    NOT NULL,
  rif                TEXT,
  telefono           TEXT,
  email              TEXT,
  direccion          TEXT,
  tarifa_id          INTEGER REFERENCES tarifas(id),
  vendedor_id        INTEGER REFERENCES vendedores(id),
  dias_credito       INTEGER NOT NULL DEFAULT 15,
  limite_credito_cents INTEGER NOT NULL DEFAULT 0,
  activo             INTEGER NOT NULL DEFAULT 1,
  UNIQUE (empresa_id, codigo)
);

CREATE TABLE IF NOT EXISTS depositos (
  id         INTEGER PRIMARY KEY,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id),
  nombre     TEXT    NOT NULL,
  tipo       TEXT    NOT NULL DEFAULT 'principal'
);

CREATE TABLE IF NOT EXISTS productos (
  id           INTEGER PRIMARY KEY,
  empresa_id   INTEGER NOT NULL REFERENCES empresas(id),
  sku          TEXT    NOT NULL,
  nombre       TEXT    NOT NULL,
  categoria    TEXT,
  unidad       TEXT    NOT NULL DEFAULT 'UND',
  costo_cents  INTEGER NOT NULL DEFAULT 0,
  precio_cents INTEGER NOT NULL DEFAULT 0,
  stock_min    INTEGER NOT NULL DEFAULT 0,
  activo       INTEGER NOT NULL DEFAULT 1,
  UNIQUE (empresa_id, sku)
);

CREATE TABLE IF NOT EXISTS precios (
  producto_id  INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  tarifa_id    INTEGER NOT NULL REFERENCES tarifas(id)   ON DELETE CASCADE,
  precio_cents INTEGER NOT NULL,
  PRIMARY KEY (producto_id, tarifa_id)
);

CREATE TABLE IF NOT EXISTS stock (
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  deposito_id INTEGER NOT NULL REFERENCES depositos(id) ON DELETE CASCADE,
  cantidad    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (producto_id, deposito_id)
);

CREATE TABLE IF NOT EXISTS pedidos (
  id             INTEGER PRIMARY KEY,
  empresa_id     INTEGER NOT NULL REFERENCES empresas(id),
  numero         TEXT    NOT NULL,
  cliente_id     INTEGER NOT NULL REFERENCES clientes(id),
  vendedor_id    INTEGER REFERENCES vendedores(id),
  fecha          TEXT    NOT NULL,
  estado         TEXT    NOT NULL CHECK (estado IN ('borrador','aprobado','despachado','entregado','anulado')),
  tasa_cents     INTEGER NOT NULL,
  subtotal_cents INTEGER NOT NULL,
  total_cents    INTEGER NOT NULL,
  notas          TEXT,
  creado_por     INTEGER REFERENCES usuarios(id),
  creado_en      TEXT    NOT NULL,
  UNIQUE (empresa_id, numero)
);

CREATE TABLE IF NOT EXISTS pedido_items (
  id           INTEGER PRIMARY KEY,
  pedido_id    INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  producto_id  INTEGER NOT NULL REFERENCES productos(id),
  cantidad     INTEGER NOT NULL,
  precio_cents INTEGER NOT NULL,
  total_cents  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS facturas (
  id           INTEGER PRIMARY KEY,
  empresa_id   INTEGER NOT NULL REFERENCES empresas(id),
  numero       TEXT    NOT NULL,
  cliente_id   INTEGER NOT NULL REFERENCES clientes(id),
  pedido_id    INTEGER REFERENCES pedidos(id),
  vendedor_id  INTEGER REFERENCES vendedores(id),
  emision      TEXT    NOT NULL,
  vencimiento  TEXT    NOT NULL,
  tasa_cents   INTEGER NOT NULL,
  total_cents  INTEGER NOT NULL,
  saldo_cents  INTEGER NOT NULL,
  estado       TEXT    NOT NULL CHECK (estado IN ('vigente','pagada','anulada')),
  UNIQUE (empresa_id, numero)
);

CREATE TABLE IF NOT EXISTS pagos (
  id             INTEGER PRIMARY KEY,
  empresa_id     INTEGER NOT NULL REFERENCES empresas(id),
  factura_id     INTEGER NOT NULL REFERENCES facturas(id),
  cliente_id     INTEGER NOT NULL REFERENCES clientes(id),
  fecha          TEXT    NOT NULL,
  moneda         TEXT    NOT NULL CHECK (moneda IN ('USD','VES')),
  monto_cents    INTEGER NOT NULL,          -- en la moneda del pago
  tasa_cents     INTEGER NOT NULL,
  monto_usd_cents INTEGER NOT NULL,         -- equivalente en USD
  referencia     TEXT,
  banco          TEXT,
  estado         TEXT    NOT NULL CHECK (estado IN ('por_verificar','verificado','rechazado')),
  verificado_por INTEGER REFERENCES usuarios(id),
  verificado_en  TEXT
);

CREATE TABLE IF NOT EXISTS cuentas (
  id                 INTEGER PRIMARY KEY,
  empresa_id         INTEGER NOT NULL REFERENCES empresas(id),
  nombre             TEXT    NOT NULL,
  tipo               TEXT    NOT NULL CHECK (tipo IN ('banco','caja','zelle','efectivo')),
  moneda             TEXT    NOT NULL CHECK (moneda IN ('USD','VES')),
  saldo_inicial_cents INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS movimientos (
  id          INTEGER PRIMARY KEY,
  empresa_id  INTEGER NOT NULL REFERENCES empresas(id),
  cuenta_id   INTEGER NOT NULL REFERENCES cuentas(id),
  fecha       TEXT    NOT NULL,
  tipo        TEXT    NOT NULL CHECK (tipo IN ('ingreso','egreso')),
  moneda      TEXT    NOT NULL,
  monto_cents INTEGER NOT NULL,
  descripcion TEXT,
  pago_id     INTEGER REFERENCES pagos(id),
  factura_id  INTEGER REFERENCES facturas(id)
);

CREATE TABLE IF NOT EXISTS auditoria (
  id         INTEGER PRIMARY KEY,
  empresa_id INTEGER NOT NULL,
  usuario_id INTEGER,
  accion     TEXT    NOT NULL,
  entidad    TEXT    NOT NULL,
  entidad_id INTEGER,
  detalle    TEXT,
  creado_en  TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS sesiones (
  token      TEXT    PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  creado_en  TEXT    NOT NULL,
  expira_en  INTEGER NOT NULL
);

-- Pasarela de pagos de la licencia (Stripe, MercadoPago, transferencia, prueba).
CREATE TABLE IF NOT EXISTS pagos_gateway (
  id               INTEGER PRIMARY KEY,
  empresa_id       INTEGER NOT NULL REFERENCES empresas(id),
  referencia       TEXT    NOT NULL,
  proveedor        TEXT    NOT NULL CHECK (proveedor IN ('stripe','mercadopago','transferencia','sandbox')),
  concepto         TEXT    NOT NULL,
  plan             TEXT,
  modulos          TEXT    NOT NULL DEFAULT '[]',
  monto_cents      INTEGER NOT NULL CHECK (monto_cents > 0),
  moneda           TEXT    NOT NULL CHECK (moneda IN ('USD','VES')),
  estado           TEXT    NOT NULL CHECK (estado IN ('pendiente','pagado','rechazado','revision','cancelado')),
  externo_id       TEXT    NOT NULL DEFAULT '',
  url_pago         TEXT    NOT NULL DEFAULT '',
  comprador        TEXT,
  email            TEXT,
  url_retorno      TEXT,
  referencia_banco TEXT,
  creado_por       INTEGER REFERENCES usuarios(id),
  creado_en        TEXT    NOT NULL,
  pagado_en        TEXT,
  verificado_por   INTEGER REFERENCES usuarios(id),
  recibo           TEXT,
  notas            TEXT,
  UNIQUE (empresa_id, referencia)
);

CREATE TABLE IF NOT EXISTS pagos_eventos (
  id         INTEGER PRIMARY KEY,
  pago_id    INTEGER NOT NULL REFERENCES pagos_gateway(id) ON DELETE CASCADE,
  tipo       TEXT    NOT NULL,
  evento_id  TEXT,
  detalle    TEXT,
  creado_en  TEXT    NOT NULL,
  UNIQUE (pago_id, evento_id)
);

CREATE TABLE IF NOT EXISTS pagos_claves (
  id         INTEGER PRIMARY KEY,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id),
  nombre     TEXT    NOT NULL,
  hash       TEXT    NOT NULL UNIQUE,
  creado_por INTEGER REFERENCES usuarios(id),
  creado_en  TEXT    NOT NULL,
  activo     INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_pagos_gateway_empresa ON pagos_gateway(empresa_id);
CREATE INDEX IF NOT EXISTS idx_pagos_gateway_ref     ON pagos_gateway(referencia);
CREATE INDEX IF NOT EXISTS idx_pagos_claves_hash     ON pagos_claves(hash);

CREATE INDEX IF NOT EXISTS idx_sesiones_expira  ON sesiones(expira_en);
CREATE INDEX IF NOT EXISTS idx_facturas_cliente ON facturas(cliente_id);
CREATE INDEX IF NOT EXISTS idx_facturas_venc     ON facturas(vencimiento);
CREATE INDEX IF NOT EXISTS idx_pagos_factura     ON pagos(factura_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_cliente   ON pedidos(cliente_id);
CREATE INDEX IF NOT EXISTS idx_mov_cuenta        ON movimientos(cuenta_id);
`;

export function openDb(path = DB_PATH) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  return db;
}

export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* la transacción ya no estaba activa */ }
    throw err;
  }
}
