'use server'

import { redirect } from 'next/navigation'
import {
  changePassword,
  consumeResetToken,
  createResetToken,
  endSession,
  getUser,
  isEmail,
  MIN_PASSWORD,
  normalizeEmail,
  registerUser,
  safeNext,
  setPassword,
  startSession,
  verifyLogin,
  type AuthResult,
} from '@/lib/server/auth'
import { mailConfigured, resetMail, sendMail } from '@/lib/server/mailer'
import { allow } from '@/lib/server/ratelimit'
import { clientIp, siteOrigin } from '@/lib/server/request'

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

/** Lets client components know who is signed in without making every page dynamic. */
export async function whoami(): Promise<{ name: string; email: string } | null> {
  const user = await getUser()
  return user ? { name: user.name, email: user.email } : null
}

export async function logout(): Promise<void> {
  await endSession()
  redirect('/')
}

export type ResetRequestState = { sent?: boolean; error?: string; devLink?: string } | undefined

/** Same answer whether or not the email has an account, so it can't be used to look up customers. */
export async function requestPasswordReset(_prev: ResetRequestState, formData: FormData): Promise<ResetRequestState> {
  if (String(formData.get('website') ?? '')) return { sent: true }
  const email = normalizeEmail(String(formData.get('email') ?? ''))
  if (!isEmail(email)) return { error: 'Enter a valid email address.' }

  const ip = await clientIp()
  const ok = (await allow(`reset:email:${email}`, 3, 3600)) && (await allow(`reset:ip:${ip}`, 10, 3600))
  if (!ok) return { error: 'Too many reset requests. Please try again in an hour.' }

  const raw = await createResetToken(email)
  if (!raw) return { sent: true }
  const link = `${await siteOrigin()}/reset-password?token=${encodeURIComponent(raw)}`

  if (!mailConfigured()) {
    // Local dev without an email account: show the link instead of sending it.
    if (process.env.NODE_ENV !== 'production') return { sent: true, devLink: link }
    return { error: "Password reset email isn't set up yet. Please contact us on WhatsApp." }
  }
  try {
    await sendMail({ to: email, ...resetMail(link) })
  } catch (err) {
    console.error('Reset email failed:', err)
    return { error: "We couldn't send the email right now. Please try again shortly." }
  }
  return { sent: true }
}

export type PasswordState = { error?: string; done?: boolean } | undefined

const passwordProblem = (pw: string, confirm: string) =>
  pw.length < MIN_PASSWORD || pw.length > 200
    ? `Password must be at least ${MIN_PASSWORD} characters.`
    : pw !== confirm
      ? "The two passwords don't match."
      : null

export async function resetPassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const password = String(formData.get('password') ?? '')
  const problem = passwordProblem(password, String(formData.get('confirm') ?? ''))
  if (problem) return { error: problem }

  const userId = await consumeResetToken(String(formData.get('token') ?? ''))
  if (!userId) return { error: 'This reset link has expired or was already used. Ask for a new one.' }

  await setPassword(userId, password)
  await startSession(userId)
  redirect('/account?msg=password')
}

export async function updatePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const user = await getUser()
  if (!user) redirect('/login?next=/account')
  const password = String(formData.get('password') ?? '')
  const problem = passwordProblem(password, String(formData.get('confirm') ?? ''))
  if (problem) return { error: problem }

  const res = await changePassword(user, String(formData.get('current') ?? ''), password)
  if (res.error) return { error: res.error }
  // Changing the password ends every session, this one included; start a fresh one.
  await startSession(user.id)
  return { done: true }
}
