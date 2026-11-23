import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import LoginForm from '@/components/account/LoginForm'
import { getUser, safeNext } from '@/lib/server/auth'

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } }

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>
}) {
  const { next, error } = await searchParams
  const user = await getUser()
  if (user) redirect(safeNext(next) ?? (user.role === 'admin' ? '/admin' : '/account'))

  return (
    <div className="page-width pt-10">
      <div className="mx-auto max-w-sm text-center">
        <h1 className="t-display-3">Sign in</h1>
        <p className="mt-3 mb-8 text-(--color-fg-muted)">
          No password. We email you a one-time link to view your enquiries and orders.
        </p>
        <LoginForm next={safeNext(next) ?? undefined} expired={error === 'expired'} />
      </div>
    </div>
  )
}
