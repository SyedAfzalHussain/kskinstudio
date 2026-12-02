'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { authenticate, type LoginState } from '@/app/actions/auth'

export default function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(authenticate, undefined)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const register = mode === 'register'

  return (
    <div className="text-left">
      <div role="tablist" className="mb-6 grid grid-cols-2 rounded-full bg-(--color-bg-secondary) p-1 text-sm">
        {(['login', 'register'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`rounded-full py-2 transition-colors ${mode === m ? 'bg-(--color-bg) font-medium shadow-sm' : 'text-(--color-fg-muted)'}`}
          >
            {m === 'login' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>

      <form action={action} className="space-y-3">
        <input type="hidden" name="next" value={next ?? ''} />
        <input type="hidden" name="mode" value={mode} />
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>

        {register ? (
          <label className="block">
            <span className="mb-1 block text-sm">Name</span>
            <input name="name" required autoComplete="name" className="field" placeholder="Your name" />
          </label>
        ) : null}
        <label className="block">
          <span className="mb-1 block text-sm">Email</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            defaultValue={state?.email}
            className="field"
            placeholder="you@example.com"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm">Password</span>
          <input
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={register ? 'new-password' : 'current-password'}
            className="field"
            placeholder={register ? 'At least 6 characters' : 'Your password'}
          />
        </label>

        {state?.error ? (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {state.error}
          </p>
        ) : null}

        <button type="submit" disabled={pending} className="btn btn--primary btn--lg btn--full">
          {pending ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-(--color-fg-muted)">
        {register ? (
          <>
            Already sent us an enquiry?{' '}
            <Link href="/forgot-password" className="underline">
              Set a password by email
            </Link>{' '}
            to see it here.
          </>
        ) : (
          <Link href="/forgot-password" className="underline">
            Forgot your password?
          </Link>
        )}
      </p>
    </div>
  )
}
