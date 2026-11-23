import 'server-only'
import { emailShell, escapeHtml } from './email'
import { STATUS_META, type OrderStatus } from '../order-meta'

export function loginMail(link: string) {
  return {
    subject: 'Your Kskinstudio sign-in link',
    text: `Use this link to sign in (valid for 20 minutes, one use):\n\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
    html: emailShell(
      'Sign in to Kskinstudio',
      '<p>Use the button below to sign in. The link is valid for 20 minutes and works once.</p><p style="color:#888;font-size:13px">If you didn\'t ask for this, ignore this email.</p>',
      { label: 'Sign in', href: link },
    ),
  }
}

export function enquiryMail(ref: string, link: string) {
  return {
    subject: `We got your enquiry ${ref}`,
    text: `Thanks! Your enquiry ${ref} is saved. We'll confirm price and availability with you on WhatsApp.\n\nTrack it here (signs you in):\n${link}`,
    html: emailShell(
      `Enquiry ${ref} received`,
      "<p>Thanks! We'll confirm price and availability with you on WhatsApp. You can follow the status any time using the button below.</p>",
      { label: 'Track my enquiry', href: link },
    ),
  }
}

export function statusMail(ref: string, status: OrderStatus, note: string, link: string) {
  const meta = STATUS_META[status]
  const noteHtml = note ? `<p style="background:#f5f5f5;padding:12px;border-radius:8px">${escapeHtml(note)}</p>` : ''
  return {
    subject: `${ref}: ${meta.customer}`,
    text: `${meta.customer}\n\n${meta.blurb}${note ? `\n\n${note}` : ''}\n\nView your order:\n${link}`,
    html: emailShell(`${ref}: ${meta.customer}`, `<p>${escapeHtml(meta.blurb)}</p>${noteHtml}`, {
      label: 'View my order',
      href: link,
    }),
  }
}
