'use client'

import { useEffect, useState, useTransition } from 'react'
import Image from 'next/image'
import { submitEnquiry } from '@/app/actions/enquiry'
import { getLiteProduct } from '@/lib/catalog-lite'
import { cdnImage, formatMoney, splitTitle } from '@/lib/format'
import { notifyOwner } from '@/lib/web3forms'
import { WhatsappIcon, CloseIcon } from '@/components/ui/icons'
import type { EnquiryLine } from './EnquiryProvider'

const KEY = 'kskin.customer.v1'

type Saved = { name: string; email: string; phone: string }

function readSaved(): Saved {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (raw) return { name: '', email: '', phone: '', ...(JSON.parse(raw) as Partial<Saved>) }
  } catch {
    /* storage unavailable */
  }
  return { name: '', email: '', phone: '' }
}

export default function EnquiryModal({
  lines,
  onClose,
  onDone,
}: {
  lines: EnquiryLine[]
  onClose: () => void
  onDone: () => void
}) {
  const [saved] = useState<Saved>(() => (typeof window === 'undefined' ? { name: '', email: '', phone: '' } : readSaved()))
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ ref: string; waUrl: string } | null>(null)
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const rows = lines.flatMap((line) => {
    const product = getLiteProduct(line.handle)
    const variant = product?.variants.find((v) => v.id === line.variantId)
    return product && variant ? [{ line, product, variant }] : []
  })
  const estimate = rows.reduce((s, r) => s + r.variant.price * r.line.quantity, 0)

  const submit = (formData: FormData) => {
    setError('')
    // Open the tab inside the click so mobile popup blockers allow it; we point it at WhatsApp once saved.
    const tab = window.open('', '_blank')
    startTransition(async () => {
      const res = await submitEnquiry({
        items: lines,
        name: String(formData.get('name') ?? ''),
        email: String(formData.get('email') ?? ''),
        phone: String(formData.get('phone') ?? ''),
        website: String(formData.get('website') ?? ''),
      })
      if (!res.ok) {
        tab?.close()
        setError(res.error)
        return
      }
      try {
        window.localStorage.setItem(
          KEY,
          JSON.stringify({
            name: String(formData.get('name') ?? ''),
            email: String(formData.get('email') ?? ''),
            phone: String(formData.get('phone') ?? ''),
          }),
        )
      } catch {
        /* ignore */
      }
      if (tab) tab.location.href = res.waUrl
      else window.location.href = res.waUrl
      setResult({ ref: res.ref, waUrl: res.waUrl })
      notifyOwner(`New enquiry ${res.ref}`, {
        Ref: res.ref,
        Name: String(formData.get('name') ?? ''),
        Email: String(formData.get('email') ?? ''),
        Phone: String(formData.get('phone') ?? '') || '—',
        Items: rows
          .map((r) => `${splitTitle(r.product.title).name} × ${r.line.quantity} — ${formatMoney(r.variant.price * r.line.quantity)}`)
          .join('\n'),
        Estimate: formatMoney(estimate),
      })
      onDone()
    })
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4">
      <div onClick={onClose} aria-hidden="true" className="absolute inset-0 bg-black/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Enquire on WhatsApp"
        className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-(--radius-block) bg-(--color-bg) p-6 sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-(--color-field)"
        >
          <CloseIcon className="h-4 w-4" />
        </button>

        {result ? (
          <div className="py-4 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
              <WhatsappIcon className="h-7 w-7" />
            </div>
            <h2 className="t-h3 mt-4">Enquiry {result.ref} saved</h2>
            <p className="mt-2 text-(--color-fg-muted)">
              WhatsApp should have opened with your message. Send it and we&apos;ll confirm the final price and
              availability there.
            </p>
            <a href={result.waUrl} target="_blank" rel="noreferrer noopener" className="btn btn--primary btn--lg mt-6">
              Open WhatsApp again
            </a>
            <p className="mt-5 text-sm text-(--color-fg-muted)">
              Track it any time: create an account with the same email under My account.
            </p>
            <button type="button" onClick={onClose} className="link-underline mt-4 text-sm font-medium">
              Keep browsing
            </button>
          </div>
        ) : (
          <form action={submit} noValidate={false}>
            <h2 className="t-h3 pr-10">Enquire on WhatsApp</h2>
            <p className="mt-1 text-sm text-(--color-fg-muted)">
              We confirm the final price and availability with you in the chat — nothing is charged now.
            </p>

            <ul className="mt-5 max-h-44 divide-y divide-(--color-border) overflow-y-auto rounded-(--radius-card-inner) border border-(--color-border)">
              {rows.map(({ line, product, variant }) => (
                <li key={variant.id} className="flex items-center gap-3 p-3">
                  <span className="relative aspect-square w-12 shrink-0 overflow-hidden rounded-md bg-(--color-bg-secondary)">
                    {product.image ? (
                      <Image src={cdnImage(variant.image ?? product.image, 120)} alt="" fill sizes="48px" className="object-cover mix-blend-multiply" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="line-clamp-1 font-medium">{splitTitle(product.title).name}</span>
                    <span className="text-(--color-fg-muted)">
                      {variant.title !== 'Default Title' ? `${variant.title} · ` : ''}× {line.quantity}
                    </span>
                  </span>
                  <span className="text-sm">{formatMoney(variant.price * line.quantity)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex justify-between text-sm">
              <span className="text-(--color-fg-muted)">Estimated total</span>
              <span className="font-medium">{formatMoney(estimate)}</span>
            </p>

            <div className="mt-5 space-y-3">
              <label className="block">
                <span className="mb-1 block text-sm">Name</span>
                <input name="name" required minLength={2} defaultValue={saved.name} autoComplete="name" className="field" />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm">Email</span>
                <input name="email" type="email" required defaultValue={saved.email} autoComplete="email" className="field" />
                <span className="mt-1 block text-xs text-(--color-fg-muted)">
                  Used to track your enquiry and sign in — no password needed.
                </span>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm">Phone / WhatsApp (optional)</span>
                <input name="phone" type="tel" defaultValue={saved.phone} autoComplete="tel" className="field" />
              </label>
              {/* Honeypot: hidden from people, irresistible to bots. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>
                  Website
                  <input name="website" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
            </div>

            {error ? (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            ) : null}

            <button type="submit" disabled={pending || rows.length === 0} className="btn btn--primary btn--lg btn--full mt-6 gap-2">
              <WhatsappIcon className="h-5 w-5" />
              {pending ? 'Saving…' : 'Continue to WhatsApp'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
