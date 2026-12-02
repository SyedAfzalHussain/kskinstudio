import 'server-only'
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { db, firstOf, nowIso } from './db'

export type User = { id: number; email: string; name: string; role: 'customer' | 'admin' }

const COOKIE = 'ks_session'
const SESSION_DAYS = 30
const RESET_MINUTES = 30

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
const token = () => randomBytes(32).toString('base64url')
const addMs = (ms: number) => new Date(Date.now() + ms).toISOString()
const scrypt = promisify(scryptCb) as (pw: string, salt: string, len: number) => Promise<Buffer>

export const normalizeEmail = (e: string) => e.trim().toLowerCase()
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254

/** The one admin account. Signing in with this email (and ADMIN_PASSWORD) opens /admin. */
export function adminEmail(): string {
  return normalizeEmail(process.env.ADMIN_EMAIL ?? '')
}

export const isAdminEmail = (e: string) => Boolean(adminEmail()) && normalizeEmail(e) === adminEmail()

export const MIN_PASSWORD = 6

/** `salt:hash`, both hex. scrypt is built into Node, so no extra dependency. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${(await scrypt(password, salt, 32)).toString('hex')}`
}

async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const expected = Buffer.from(hash, 'hex')
  const actual = await scrypt(password, salt, expected.length)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

const sameSecret = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)))

/** Only same-site relative paths; blocks open redirects like //evil.com. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return null
  return next
}

/** Creates the user if needed. Admin role always follows ADMIN_EMAIL. */
export async function upsertUser(email: string, name = ''): Promise<User> {
  const c = await db()
  const e = normalizeEmail(email)
  const role = isAdminEmail(e) ? 'admin' : 'customer'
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

export type AuthResult = { user: User } | { error: string }

/** Admin checks against ADMIN_PASSWORD; everyone else against their stored hash. */
export async function verifyLogin(email: string, password: string): Promise<AuthResult> {
  const e = normalizeEmail(email)
  const wrong = { error: 'Wrong email or password.' }
  if (isAdminEmail(e)) {
    const secret = process.env.ADMIN_PASSWORD ?? ''
    if (!secret) return { error: 'Admin password is not set on the server (ADMIN_PASSWORD).' }
    return sameSecret(password, secret) ? { user: await upsertUser(e) } : wrong
  }
  const c = await db()
  const row = firstOf<User & { password_hash: string }>(
    await c.execute({ sql: 'SELECT id, email, name, role, password_hash FROM users WHERE email = ?', args: [e] }),
  )
  if (!row?.password_hash || !(await checkPassword(password, row.password_hash))) return wrong
  return { user: { id: row.id, email: row.email, name: row.name, role: 'customer' } }
}

/**
 * Customers who only ever enquired already have a row with no password. Anyone
 * could type their email here, so they set a password through the emailed reset
 * link instead, which proves the address is theirs.
 */
export async function registerUser(name: string, email: string, password: string): Promise<AuthResult> {
  const e = normalizeEmail(email)
  if (isAdminEmail(e)) return { error: 'This email is reserved. Use Sign in instead.' }
  const c = await db()
  const existing = firstOf<{ password_hash: string }>(
    await c.execute({ sql: 'SELECT password_hash FROM users WHERE email = ?', args: [e] }),
  )
  if (existing?.password_hash) return { error: 'An account with this email already exists. Sign in instead.' }
  if (existing) {
    return { error: 'You already have enquiries with this email. Use "Forgot password?" and we\'ll email you a link to set your password.' }
  }
  const user = await upsertUser(e, name)
  await setPassword(user.id, password)
  return { user }
}

/** Also signs the user out everywhere, so an old session can't outlive a password change. */
export async function setPassword(userId: number, password: string): Promise<void> {
  const c = await db()
  await c.batch(
    [
      { sql: 'UPDATE users SET password_hash = ? WHERE id = ?', args: [await hashPassword(password), userId] },
      { sql: 'DELETE FROM sessions WHERE user_id = ?', args: [userId] },
    ],
    'write',
  )
}

/** Signed-in "change password": needs the current one. Admin's lives in ADMIN_PASSWORD instead. */
export async function changePassword(user: User, current: string, next: string): Promise<{ error?: string }> {
  if (isAdminEmail(user.email)) return { error: 'The admin password is set in Vercel (ADMIN_PASSWORD).' }
  const check = await verifyLogin(user.email, current)
  if ('error' in check) return { error: 'Your current password is wrong.' }
  await setPassword(user.id, next)
  return {}
}

/**
 * Returns the raw token for the emailed link (only its hash is stored), or null
 * when there's no customer with that email. Customers who only ever enquired
 * have a row without a password; the link lets them set one, which also proves
 * the email is theirs.
 */
export async function createResetToken(email: string): Promise<string | null> {
  const e = normalizeEmail(email)
  if (isAdminEmail(e)) return null
  const c = await db()
  const user = firstOf<{ id: number }>(await c.execute({ sql: 'SELECT id FROM users WHERE email = ?', args: [e] }))
  if (!user) return null
  const raw = token()
  await c.execute({
    sql: 'INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
    args: [sha256(raw), user.id, addMs(RESET_MINUTES * 60_000)],
  })
  return raw
}

/** Checks a reset token without using it up — for showing the form. */
export async function resetTokenValid(raw: string): Promise<boolean> {
  const c = await db()
  const row = await c.execute({
    sql: 'SELECT 1 FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?',
    args: [sha256(raw), nowIso()],
  })
  return row.rows.length > 0
}

/** Single-use. Returns the user id, or null if unknown, expired or already used. */
export async function consumeResetToken(raw: string): Promise<number | null> {
  const c = await db()
  const res = await c.execute({
    sql: `UPDATE password_resets SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
          RETURNING user_id`,
    args: [nowIso(), sha256(raw), nowIso()],
  })
  const row = res.rows[0]
  return row ? Number(row.user_id) : null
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
  // Role is always derived from ADMIN_EMAIL, so changing it takes effect immediately.
  return { ...user, role: isAdminEmail(user.email) ? 'admin' : 'customer' }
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
