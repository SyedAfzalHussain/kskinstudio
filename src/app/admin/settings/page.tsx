import type { Metadata } from 'next'
import Flash from '@/components/admin/Flash'
import SubmitButton from '@/components/admin/SubmitButton'
import { saveSettings } from '@/app/actions/admin'
import { adminEmail, requireAdmin } from '@/lib/server/auth'
import { whatsappNumber } from '@/lib/server/settings'

export const metadata: Metadata = { title: 'Settings' }

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin()
  const { msg } = await searchParams
  const number = await whatsappNumber()
  const admin = adminEmail()

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="t-h2">Settings</h1>
      <Flash msg={msg} />

      <section className="rounded-(--radius-block) bg-(--color-bg) p-5">
        <h2 className="mb-1 text-sm font-medium">WhatsApp number</h2>
        <p className="mb-4 text-xs text-(--color-fg-muted)">Customers are sent to this number. Include the country code, e.g. 92300 1234567 (a leading 0 is treated as +92).</p>
        <form action={saveSettings} className="flex gap-2">
          <input name="whatsapp_number" defaultValue={number} placeholder="923001234567" inputMode="tel" className="field bg-(--color-bg-secondary)" />
          <SubmitButton>Save</SubmitButton>
        </form>
        {!number ? <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">No number set — the WhatsApp button will open a blank chat picker until you add one.</p> : null}
      </section>

      <section className="rounded-(--radius-block) bg-(--color-bg) p-5 text-sm">
        <h2 className="mb-3 font-medium">System</h2>
        <dl className="space-y-2">
          <div className="flex justify-between gap-4"><dt className="text-(--color-fg-muted)">Admin email</dt><dd className="text-right">{admin || 'none — set ADMIN_EMAIL'}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-(--color-fg-muted)">New-enquiry emails</dt><dd className="text-right">{process.env.NEXT_PUBLIC_WEB3FORMS_KEY ? 'Web3Forms connected' : 'Off — set NEXT_PUBLIC_WEB3FORMS_KEY'}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-(--color-fg-muted)">Database</dt><dd>{process.env.TURSO_DATABASE_URL ? 'Turso (hosted)' : 'Local file (data/kskin.db)'}</dd></div>
        </dl>
        <p className="mt-4 text-xs text-(--color-fg-muted)">The admin login, Web3Forms key and database are set in environment variables — see the README.</p>
      </section>
    </div>
  )
}
