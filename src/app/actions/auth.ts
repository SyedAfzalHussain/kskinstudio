'use server'

import { redirect } from 'next/navigation'
import {
  endSession,
  isEmail,
  MIN_PASSWORD,
  normalizeEmail,
  registerUser,
  safeNext,
  startSession,
  verifyLogin,
  type AuthResult,
} from '@/lib/server/auth'
import { allow } from '@/lib/server/ratelimit'
import { clientIp } from '@/lib/server/request'

export type LoginState = { error?: string; email?: string } | undefined

export async function authenticate(_prev: LoginState, formData: FormData): Promise<LoginState> {
  // Honeypot: real users never fill this.
  if (String(formData.get('website') ?? '')) return { error: 'Something went wrong. Please try again.' }

  const mode = formData.get('mode') === 'register' ? 'register' : 'login'
  const email = normalizeEmail(String(formData.get('email') ?? ''))
  const password = String(formData.get('password') ?? '')
  const name = String(formData.get('name') ?? '').trim().slice(0, 80)
  if (!isEmail(email)) return { error: 'Enter a valid email address.', email }
  if (password.length < MIN_PASSWORD || password.length > 200) {
    return { error: `Password must be at least ${MIN_PASSWORD} characters.`, email }
  }
  if (mode === 'register' && name.length < 2) return { error: 'Please enter your name.', email }

  // Slows down password guessing without locking real users out for long.
  const ip = await clientIp()
  const ok = (await allow(`auth:email:${email}`, 10, 900)) && (await allow(`auth:ip:${ip}`, 30, 900))
  if (!ok) return { error: 'Too many attempts. Please wait 15 minutes and try again.', email }

  const result: AuthResult =
    mode === 'register' ? await registerUser(name, email, password) : await verifyLogin(email, password)
  if ('error' in result) return { error: result.error, email }

  await startSession(result.user.id)
  redirect(safeNext(String(formData.get('next') ?? '')) ?? (result.user.role === 'admin' ? '/admin' : '/account'))
}

export async function logout(): Promise<void> {
  await endSession()
  redirect('/')
}
