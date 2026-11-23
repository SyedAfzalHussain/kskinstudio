import 'server-only'
import { db } from './db'

/** Sliding-window limiter backed by the DB. Returns false when over the limit. */
export async function allow(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const c = await db()
  const now = Math.floor(Date.now() / 1000)
  await c.execute({ sql: 'DELETE FROM rate_limits WHERE key = ? AND at < ?', args: [key, now - windowSeconds] })
  const res = await c.execute({ sql: 'SELECT COUNT(*) AS n FROM rate_limits WHERE key = ?', args: [key] })
  if (Number(res.rows[0]?.n ?? 0) >= limit) return false
  await c.execute({ sql: 'INSERT INTO rate_limits (key, at) VALUES (?, ?)', args: [key, now] })
  return true
}
