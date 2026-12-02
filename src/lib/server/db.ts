import 'server-only'
import { createClient, type Client, type ResultSet } from '@libsql/client'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

/**
 * One SQLite-compatible database. Locally it's a file under ./data. Vercel has
 * no lasting disk, so there add Turso from the project's Storage tab — it sets
 * TURSO_DATABASE_URL / TURSO_AUTH_TOKEN itself (same SQL, no code change).
 */
let client: Client | null = null
let ready: Promise<void> | null = null

function connect(): Client {
  if (client) return client
  const url = process.env.TURSO_DATABASE_URL
  if (url) {
    client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN })
  } else if (process.env.VERCEL) {
    throw new Error('No database connected. In Vercel open Storage → Create Database → Turso, connect it to this project, then redeploy.')
  } else {
    const dir = path.join(process.cwd(), 'data')
    mkdirSync(dir, { recursive: true })
    client = createClient({ url: `file:${path.join(dir, 'kskin.db')}` })
  }
  return client
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'customer',
    password_hash TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    expires_at TEXT NOT NULL,
    used_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    customer_name TEXT NOT NULL DEFAULT '',
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'enquiry',
    customer_note TEXT NOT NULL DEFAULT '',
    internal_note TEXT NOT NULL DEFAULT '',
    delivery_fee INTEGER NOT NULL DEFAULT 0,
    discount INTEGER NOT NULL DEFAULT 0,
    cost_shipping INTEGER NOT NULL DEFAULT 0,
    cost_customs INTEGER NOT NULL DEFAULT 0,
    cost_other INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_handle TEXT NOT NULL DEFAULT '',
    variant_id INTEGER,
    title TEXT NOT NULL,
    variant_title TEXT NOT NULL DEFAULT '',
    image TEXT,
    qty INTEGER NOT NULL DEFAULT 1,
    site_price INTEGER NOT NULL DEFAULT 0,
    final_price INTEGER,
    unit_cost INTEGER,
    availability TEXT NOT NULL DEFAULT 'unknown',
    note TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    amount INTEGER NOT NULL,
    method TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    paid_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS order_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    at TEXT NOT NULL,
    actor TEXT NOT NULL,
    kind TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (key TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_rate_limits_key ON rate_limits(key, at)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)`,
  `CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id)`,
  `CREATE INDEX IF NOT EXISTS idx_events_order ON order_events(order_id)`,
]

export async function db(): Promise<Client> {
  const c = connect()
  ready ??= c
    .batch(SCHEMA.map((sql) => ({ sql, args: [] })), 'write')
    .then(() => migrate(c))
    .catch((err) => {
      ready = null // let the next request retry instead of caching the failure
      throw err
    })
  await ready
  return c
}

/** Columns added after the first release; CREATE TABLE IF NOT EXISTS won't add them to old databases. */
async function migrate(c: Client): Promise<void> {
  const cols = (await c.execute('PRAGMA table_info(users)')).rows.map((r) => r.name)
  if (!cols.includes('password_hash')) {
    await c.execute(`ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''`)
  }
}

/** libsql rows are array-like; spread them into plain objects. */
export function rowsOf<T>(result: ResultSet): T[] {
  return result.rows.map((r) => ({ ...r }) as unknown as T)
}

export function firstOf<T>(result: ResultSet): T | undefined {
  return rowsOf<T>(result)[0]
}

export const nowIso = () => new Date().toISOString()
