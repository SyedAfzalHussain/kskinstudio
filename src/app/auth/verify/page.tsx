import type { Metadata } from 'next'
import Link from 'next/link'
import { completeLogin } from '@/app/actions/auth'

export const metadata: Metadata = { title: 'Confirm sign-in', robots: { index: false } }

/**
 * Deliberately a button, not an auto-login GET: mail scanners and link
 * previewers open links, and that would burn the single-use token.
 */
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams

  return (
    <div className="page-width pt-10">
      <div className="mx-auto max-w-sm text-center">
        <h1 className="t-display-3">Confirm sign-in</h1>
        {token ? (
          <form action={completeLogin} className="mt-6">
            <input type="hidden" name="token" value={token} />
            <p className="mb-6 text-(--color-fg-muted)">Tap below to finish signing in.</p>
            <button type="submit" className="btn btn--primary btn--lg btn--full">
              Sign in
            </button>
          </form>
        ) : (
          <div className="mt-6">
            <p className="mb-6 text-(--color-fg-muted)">This sign-in link is incomplete.</p>
            <Link href="/login" className="btn btn--primary btn--lg">
              Request a new link
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
