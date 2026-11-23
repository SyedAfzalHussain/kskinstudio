'use server'

import { redirect } from 'next/navigation'
import {
  consumeLoginToken,
  createLoginToken,
  endSession,
  isEmail,
  normalizeEmail,
  safeNext,
  startSession,
  upsertUser,
} from '@/lib/server/auth'
import { sendEmail } from '@/lib/server/email'
import { loginMail } from '@/lib/server/mail-templates'
import { allow } from '@/lib/server/ratelimit'
import { clientIp, siteOrigin } from '@/lib/server/request'

export type LoginState = { ok?: boolean; error?: string; email?: string; devLink?: string } | undefined

export async function requestLoginLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  // Honeypot: real users never fill this.
  if (String(formData.get('website') ?? '')) return { ok: true }

  const email = normalizeEmail(String(formData.get('email') ?? ''))
  if (!isEmail(email)) return { error: 'Enter a valid email address.' }

  const ip = await clientIp()
  const ok = (await allow(`login:email:${email}`, 5, 3600)) && (await allow(`login:ip:${ip}`, 20, 3600))
  if (!ok) return { error: 'Too many sign-in requests. Please try again in an hour.' }

  const next = safeNext(String(formData.get('next') ?? ''))
  const raw = await createLoginToken(email, next)
  const link = `${await siteOrigin()}/auth/verify?token=${encodeURIComponent(raw)}`
  const mail = await sendEmail({ to: email, ...loginMail(link) })

  if (mail.error) return { error: "We couldn't send the email right now. Please try again shortly." }
  // Same response whether or not the account exists. In local dev, surface the link so no mail account is needed.
  return { ok: true, email, devLink: mail.provider === 'console' && process.env.NODE_ENV !== 'production' ? link : undefined }
}

export async function completeLogin(formData: FormData): Promise<void> {
  const raw = String(formData.get('token') ?? '')
  const used = raw ? await consumeLoginToken(raw) : null
  if (!used) redirect('/login?error=expired')

  const user = await upsertUser(used.email)
  await startSession(user.id)
  redirect(used.next ?? (user.role === 'admin' ? '/admin' : '/account'))
}

export async function logout(): Promise<void> {
  await endSession()
  redirect('/')
}
