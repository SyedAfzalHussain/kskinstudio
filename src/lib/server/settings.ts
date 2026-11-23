import 'server-only'
import { db } from './db'

export async function getSetting(key: string): Promise<string | null> {
  const c = await db()
  const res = await c.execute({ sql: 'SELECT value FROM settings WHERE key = ?', args: [key] })
  return (res.rows[0]?.value as string | undefined) ?? null
}

export async function setSetting(key: string, value: string): Promise<void> {
  const c = await db()
  await c.execute({
    sql: 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    args: [key, value],
  })
}

/** Digits only, international format, no "+" — what wa.me expects. */
export function normalizePhone(input: string): string {
  let digits = input.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  // Pakistani local format 03xx… → 923xx…
  if (digits.startsWith('0')) digits = `92${digits.slice(1)}`
  return digits
}

export async function whatsappNumber(): Promise<string> {
  const stored = await getSetting('whatsapp_number')
  return normalizePhone(stored || process.env.WHATSAPP_NUMBER || '')
}
