/**
 * Confirms the app can reach its database and shows which one it is using.
 * Run: npm run db:check   (reads .env.local). Never prints the auth token.
 */
import { createClient } from '@libsql/client'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const url = process.env.TURSO_DATABASE_URL
const token = process.env.TURSO_AUTH_TOKEN

let target
let client
if (url) {
  if (!token && url.startsWith('libsql://')) {
    console.error('✗ TURSO_DATABASE_URL is set but TURSO_AUTH_TOKEN is empty.')
    process.exit(1)
  }
  client = createClient({ url, authToken: token })
  target = `Turso (${new URL(url.replace('libsql://', 'https://')).host})`
} else {
  const dir = path.join(process.cwd(), 'data')
  mkdirSync(dir, { recursive: true })
  client = createClient({ url: `file:${path.join(dir, 'kskin.db')}` })
  target = 'local file data/kskin.db (TURSO_DATABASE_URL is not set)'
}

try {
  const t0 = Date.now()
  await client.execute('SELECT 1')
  const tables = await client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
  console.log(`✓ Connected to ${target} in ${Date.now() - t0} ms`)
  console.log(tables.rows.length ? `  Tables: ${tables.rows.map((r) => r.name).join(', ')}` : '  No tables yet — they are created automatically on first use.')
} catch (err) {
  console.error(`✗ Could not connect to ${target}\n  ${err instanceof Error ? err.message : err}`)
  process.exit(1)
}
