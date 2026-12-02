'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import {
  requestPasswordReset,
  resetPassword,
  updatePassword,
  type PasswordState,
  type ResetRequestState,
} from '@/app/actions/auth'

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
      {children}
    </p>
  )
}

function PasswordField({ name, label, autoComplete }: { name: string; label: string; autoComplete: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm">{label}</span>
      <input name={name} type="password" required minLength={6} autoComplete={autoComplete} className="field" />
    </label>
  )
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<ResetRequestState, FormData>(requestPasswordReset, undefined)

  if (state?.sent) {
    return (
      <div className="rounded-(--radius-block) bg-(--color-bg-secondary) p-6 text-left">
        <p className="font-medium">Check your email</p>
        <p className="mt-2 text-sm text-(--color-fg-muted)">
          If that email has an account with us, a reset link is on its way. It works once and expires in 30 minutes.
          Check your spam folder too.
        </p>
        {state.devLink ? (
          <div className="mt-4 rounded-lg border border-dashed border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">Dev mode — email isn&apos;t set up</p>
            <a href={state.devLink} className="mt-1 block break-all underline">
              Open reset link
            </a>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <form action={action} className="space-y-3 text-left">
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-sm">Email</span>
        <input name="email" type="email" required autoComplete="email" className="field" placeholder="you@example.com" />
      </label>
      {state?.error ? <Alert>{state.error}</Alert> : null}
      <button type="submit" disabled={pending} className="btn btn--primary btn--lg btn--full">
        {pending ? 'Sending…' : 'Email me a reset link'}
      </button>
      <p className="pt-2 text-center text-sm">
        <Link href="/login" className="underline">
          Back to sign in
        </Link>
      </p>
    </form>
  )
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(resetPassword, undefined)
  return (
    <form action={action} className="space-y-3 text-left">
      <input type="hidden" name="token" value={token} />
      <PasswordField name="password" label="New password" autoComplete="new-password" />
      <PasswordField name="confirm" label="Confirm new password" autoComplete="new-password" />
      {state?.error ? <Alert>{state.error}</Alert> : null}
      <button type="submit" disabled={pending} className="btn btn--primary btn--lg btn--full">
        {pending ? 'Saving…' : 'Save new password'}
      </button>
    </form>
  )
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(updatePassword, undefined)
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-3">
      <PasswordField name="current" label="Current password" autoComplete="current-password" />
      <PasswordField name="password" label="New password" autoComplete="new-password" />
      <PasswordField name="confirm" label="Confirm new password" autoComplete="new-password" />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button type="submit" disabled={pending} className="btn btn--secondary">
          {pending ? 'Saving…' : 'Update password'}
        </button>
        {state?.done ? <p className="text-sm text-emerald-700">Password updated.</p> : null}
        {state?.error ? <Alert>{state.error}</Alert> : null}
      </div>
    </form>
  )
}
