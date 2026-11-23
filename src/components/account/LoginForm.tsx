'use client'

import { useActionState } from 'react'
import { requestLoginLink, type LoginState } from '@/app/actions/auth'

export default function LoginForm({ next, expired }: { next?: string; expired?: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestLoginLink, undefined)

  if (state?.ok) {
    return (
      <div className="rounded-(--radius-block) bg-(--color-bg-secondary) p-6 text-left">
        <p className="font-medium">Check your email</p>
        <p className="mt-2 text-sm text-(--color-fg-muted)">
          If <strong className="text-(--color-fg)">{state.email}</strong> is valid, a sign-in link is on its way. It
          works once and expires in 20 minutes.
        </p>
        {state.devLink ? (
          <div className="mt-4 rounded-lg border border-dashed border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">Dev mode — no email provider configured</p>
            <a href={state.devLink} className="mt-1 block break-all underline">
              Open sign-in link
            </a>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <form action={action} className="space-y-3 text-left">
      <input type="hidden" name="next" value={next ?? ''} />
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {expired ? (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          That link has expired or was already used. Enter your email for a new one.
        </p>
      ) : null}
      <label className="block">
        <span className="mb-1 block text-sm">Email</span>
        <input name="email" type="email" required autoComplete="email" className="field" placeholder="you@example.com" />
      </label>
      {state?.error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn btn--primary btn--lg btn--full">
        {pending ? 'Sending…' : 'Email me a sign-in link'}
      </button>
    </form>
  )
}
