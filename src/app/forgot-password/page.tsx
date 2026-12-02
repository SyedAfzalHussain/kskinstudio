import type { Metadata } from 'next'
import { ForgotPasswordForm } from '@/components/account/PasswordForms'

export const metadata: Metadata = { title: 'Forgot password', robots: { index: false } }

export default function ForgotPasswordPage() {
  return (
    <div className="page-width pt-10">
      <div className="mx-auto max-w-sm text-center">
        <h1 className="t-display-3">Forgot password</h1>
        <p className="mt-3 mb-8 text-(--color-fg-muted)">
          Enter your email and we&apos;ll send you a link to set a new password.
        </p>
        <ForgotPasswordForm />
      </div>
    </div>
  )
}
