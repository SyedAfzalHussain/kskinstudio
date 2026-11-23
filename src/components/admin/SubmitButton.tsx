'use client'

import { useFormStatus } from 'react-dom'

export default function SubmitButton({
  children,
  className = 'btn btn--primary',
  formAction,
  pendingLabel = 'Saving…',
}: {
  children: React.ReactNode
  className?: string
  formAction?: (formData: FormData) => void | Promise<void>
  pendingLabel?: string
}) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" formAction={formAction} disabled={pending} className={className}>
      {pending ? pendingLabel : children}
    </button>
  )
}
