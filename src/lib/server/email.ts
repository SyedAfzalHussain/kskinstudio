import 'server-only'

type Mail = { to: string; subject: string; text: string; html?: string }
export type MailResult = { delivered: boolean; provider: 'resend' | 'console'; error?: string }

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY)

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * Sends through Resend when RESEND_API_KEY is set (free tier is plenty for this
 * volume). Without it, outside production, the message is printed to the server
 * console so the whole flow works locally with no email account.
 */
export async function sendEmail(mail: Mail): Promise<MailResult> {
  const key = process.env.RESEND_API_KEY
  if (!key) {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`\n── email (dev, not sent) ─────────────\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n──────────────────────────────────────\n`)
      return { delivered: false, provider: 'console' }
    }
    return { delivered: false, provider: 'console', error: 'Email is not configured (RESEND_API_KEY).' }
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? 'Kskinstudio <onboarding@resend.dev>',
        to: [mail.to],
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      }),
    })
    if (!res.ok) return { delivered: false, provider: 'resend', error: `Resend ${res.status}: ${(await res.text()).slice(0, 200)}` }
    return { delivered: true, provider: 'resend' }
  } catch (err) {
    return { delivered: false, provider: 'resend', error: err instanceof Error ? err.message : 'Email failed' }
  }
}

/** Minimal branded wrapper so emails look intentional without a template engine. */
export function emailShell(title: string, bodyHtml: string, cta?: { label: string; href: string }): string {
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111">
  <h2 style="margin:0 0 16px;font-size:20px">${escapeHtml(title)}</h2>
  <div style="font-size:15px;line-height:1.6;color:#333">${bodyHtml}</div>
  ${cta ? `<p style="margin:24px 0"><a href="${escapeHtml(cta.href)}" style="background:#000;color:#fff;padding:12px 22px;border-radius:24px;text-decoration:none;font-size:15px">${escapeHtml(cta.label)}</a></p>` : ''}
  <p style="font-size:12px;color:#888;margin-top:32px">Kskinstudio — Korean skin store</p>
</div>`
}
