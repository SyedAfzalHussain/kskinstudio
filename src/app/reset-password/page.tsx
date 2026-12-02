import type { Metadata } from 'next'
import Link from 'next/link'
import { ResetPasswordForm } from '@/components/account/PasswordForms'
import { resetTokenValid } from '@/lib/server/auth'

export const metadata: Metadata = { title: 'Set a new password', robots: { index: false } }

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = '' } = await searchParams
  const valid = token ? await resetTokenValid(token) : false

  return (
    <div className="page-width pt-10">
      <div className="mx-auto max-w-sm text-center">
        <h1 className="t-display-3">Set a new password</h1>
        {valid ? (
          <>
            <p className="mt-3 mb-8 text-(--color-fg-muted)">Choose a password with at least 6 characters.</p>
            <ResetPasswordForm token={token} />
          </>
        ) : (
          <>
            <p className="mt-3 mb-8 text-(--color-fg-muted)">
              This link has expired or was already used. Reset links work once and last 30 minutes.
            </p>
            <Link href="/forgot-password" className="btn btn--primary btn--lg">
              Send a new link
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
