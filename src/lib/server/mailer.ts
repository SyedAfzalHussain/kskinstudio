import 'server-only'
import nodemailer from 'nodemailer'

/**
 * Sends through any SMTP account; the defaults suit a Gmail address with an
 * App Password (free, no domain needed, a few hundred emails a day).
 */
export const mailConfigured = () => Boolean(process.env.SMTP_USER && process.env.SMTP_PASS)

export async function sendMail(mail: { to: string; subject: string; text: string; html: string }): Promise<void> {
  const user = process.env.SMTP_USER
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: Number(process.env.SMTP_PORT ?? 465) === 465,
    auth: { user, pass: process.env.SMTP_PASS },
  })
  await transport.sendMail({ from: `Kskinstudio <${user}>`, ...mail })
}

export function resetMail(link: string) {
  return {
    subject: 'Reset your Kskinstudio password',
    text: `Someone asked to reset the password for your Kskinstudio account.\n\nSet a new password here (valid for 30 minutes, one use):\n${link}\n\nIf it wasn't you, ignore this email — your password stays the same.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111">
  <h2 style="margin:0 0 16px;font-size:20px">Reset your password</h2>
  <p style="font-size:15px;line-height:1.6;color:#333">Someone asked to reset the password for your Kskinstudio account. The link is valid for 30 minutes and works once.</p>
  <p style="margin:24px 0"><a href="${link}" style="background:#000;color:#fff;padding:12px 22px;border-radius:24px;text-decoration:none;font-size:15px">Set a new password</a></p>
  <p style="font-size:13px;color:#888">If it wasn't you, ignore this email — your password stays the same.</p>
</div>`,
  }
}
