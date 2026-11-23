'use server'

import { getProduct } from '@/lib/catalog'
import { isEmail, normalizeEmail, createLoginToken, upsertUser } from '@/lib/server/auth'
import { sendEmail } from '@/lib/server/email'
import { enquiryMail } from '@/lib/server/mail-templates'
import { createOrder, type NewItem } from '@/lib/server/orders'
import { allow } from '@/lib/server/ratelimit'
import { clientIp, siteOrigin } from '@/lib/server/request'
import { whatsappNumber } from '@/lib/server/settings'
import { enquiryMessage, waLink } from '@/lib/whatsapp'

export type EnquiryInput = {
  items: { handle: string; variantId: number; quantity: number }[]
  name: string
  email: string
  phone: string
  /** Honeypot — must stay empty. */
  website?: string
}

export type EnquiryResult =
  | { ok: true; ref: string; waUrl: string; emailed: boolean }
  | { ok: false; error: string }

export async function submitEnquiry(input: EnquiryInput): Promise<EnquiryResult> {
  if (input.website) return { ok: false, error: 'Something went wrong. Please try again.' }

  const name = String(input.name ?? '').trim().slice(0, 80)
  const email = normalizeEmail(String(input.email ?? ''))
  const phone = String(input.phone ?? '').trim().slice(0, 30)
  if (name.length < 2) return { ok: false, error: 'Please enter your name.' }
  if (!isEmail(email)) return { ok: false, error: 'Please enter a valid email address.' }
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 30) {
    return { ok: false, error: 'Your enquiry list is empty.' }
  }

  const ip = await clientIp()
  const allowed =
    (await allow(`enquiry:email:${email}`, 6, 3600)) && (await allow(`enquiry:ip:${ip}`, 15, 3600))
  if (!allowed) return { ok: false, error: 'Too many enquiries just now. Please try again later.' }

  // Never trust client prices: resolve every line against the catalog on the server.
  const items: NewItem[] = []
  for (const line of input.items) {
    const product = getProduct(String(line.handle))
    const variant = product?.variants.find((v) => v.id === Number(line.variantId))
    const qty = Math.floor(Number(line.quantity))
    if (!product || !variant || !Number.isFinite(qty) || qty < 1 || qty > 99) {
      return { ok: false, error: 'One of the products is no longer available. Please refresh and try again.' }
    }
    items.push({
      handle: product.handle,
      variantId: variant.id,
      title: product.title,
      variantTitle: variant.title,
      image: variant.featuredImage ?? product.images[0]?.src ?? null,
      qty,
      price: Math.round(variant.price),
    })
  }

  const user = await upsertUser(email, name)
  const { ref } = await createOrder({ userId: user.id, name, email, phone, items })

  const origin = await siteOrigin()
  const trackUrl = `${origin}/orders/${ref}`
  const estimate = items.reduce((s, i) => s + i.price * i.qty, 0)

  // Sign-in link that lands on the order; best-effort, never blocks the WhatsApp hand-off.
  const raw = await createLoginToken(email, `/orders/${ref}`)
  const mail = await sendEmail({
    to: email,
    ...enquiryMail(ref, `${origin}/auth/verify?token=${encodeURIComponent(raw)}`),
  })

  const text = enquiryMessage({
    ref,
    lines: items.map((i) => ({ title: i.title, variantTitle: i.variantTitle, qty: i.qty, price: i.price })),
    estimate,
    trackUrl,
  })
  return { ok: true, ref, waUrl: waLink(await whatsappNumber(), text), emailed: mail.delivered }
}
