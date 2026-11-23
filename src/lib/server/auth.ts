import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { db, firstOf, nowIso } from './db'

export type User = { id: number; email: string; name: string; role: 'customer' | 'admin' }

const COOKIE = 'ks_session'
const SESSION_DAYS = 30
const LOGIN_MINUTES = 20

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
const token = () => randomBytes(32).toString('base64url')
const addMs = (ms: number) => new Date(Date.now() + ms).toISOString()

export const normalizeEmail = (e: string) => e.trim().toLowerCase()
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map(normalizeEmail)
    .filter(Boolean)
}

/** Only same-site relative paths; blocks open redirects like //evil.com. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return null
  return next
}

/** Creates the user if needed. Admin role always follows ADMIN_EMAILS. */
export async function upsertUser(email: string, name = ''): Promise<User> {
  const c = await db()
  const e = normalizeEmail(email)
  const role = adminEmails().includes(e) ? 'admin' : 'customer'
  await c.execute({
    sql: `INSERT INTO users (email, name, role, created_at) VALUES (?, ?, ?, ?)
          ON CONFLICT(email) DO UPDATE SET role = excluded.role,
          name = CASE WHEN users.name = '' THEN excluded.name ELSE users.name END`,
    args: [e, name.trim(), role, nowIso()],
  })
  const user = firstOf<User>(await c.execute({ sql: 'SELECT id, email, name, role FROM users WHERE email = ?', args: [e] }))
  if (!user) throw new Error('Could not load user')
  return user
}

/** Returns the raw token to embed in the emailed link. Only its hash is stored. */
export async function createLoginToken(email: string, next?: string | null): Promise<string> {
  const c = await db()
  const raw = token()
  await c.execute({
    sql: 'INSERT INTO login_tokens (token_hash, email, next, expires_at) VALUES (?, ?, ?, ?)',
    args: [sha256(raw), normalizeEmail(email), safeNext(next), addMs(LOGIN_MINUTES * 60_000)],
  })
  return raw
}

/** Single-use. Returns null if unknown, expired or already used. */
export async function consumeLoginToken(raw: string): Promise<{ email: string; next: string | null } | null> {
  const c = await db()
  const hash = sha256(raw)
  const res = await c.execute({
    sql: `UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
          RETURNING email, next`,
    args: [nowIso(), hash, nowIso()],
  })
  const row = res.rows[0]
  if (!row) return null
  return { email: row.email as string, next: (row.next as string | null) ?? null }
}

export async function startSession(userId: number): Promise<void> {
  const c = await db()
  const raw = token()
  await c.execute({
    sql: 'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    args: [sha256(raw), userId, addMs(SESSION_DAYS * 86_400_000), nowIso()],
  })
  const store = await cookies()
  store.set(COOKIE, raw, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  })
}

export async function endSession(): Promise<void> {
  const store = await cookies()
  const raw = store.get(COOKIE)?.value
  if (raw) {
    const c = await db()
    await c.execute({ sql: 'DELETE FROM sessions WHERE token_hash = ?', args: [sha256(raw)] })
  }
  store.delete(COOKIE)
}

/** Current user or null. Deduped per request. */
export const getUser = cache(async (): Promise<User | null> => {
  const store = await cookies()
  const raw = store.get(COOKIE)?.value
  if (!raw) return null
  const c = await db()
  const user = firstOf<User>(
    await c.execute({
      sql: `SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > ?`,
      args: [sha256(raw), nowIso()],
    }),
  )
  if (!user) return null
  // Role is always derived from the env list, so removing an admin takes effect immediately.
  return { ...user, role: adminEmails().includes(user.email) ? 'admin' : 'customer' }
})

export async function requireUser(next: string): Promise<User> {
  const user = await getUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`)
  return user
}

/** Call at the top of every admin page AND every admin action — layouts alone are not a guard. */
export async function requireAdmin(): Promise<User> {
  const user = await getUser()
  if (!user) redirect('/login?next=/admin')
  if (user.role !== 'admin') redirect('/account')
  return user
}
