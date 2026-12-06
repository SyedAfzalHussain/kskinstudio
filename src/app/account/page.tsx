import type { Metadata } from 'next'
import Link from 'next/link'
import Breadcrumbs from '@/components/ui/Breadcrumbs'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { logout } from '@/app/actions/auth'
import { ChangePasswordForm } from '@/components/account/PasswordForms'
import { requireUser } from '@/lib/server/auth'
import { redirect } from 'next/navigation'
import { listOrdersForUser, refOf } from '@/lib/server/orders'
import { formatMoney } from '@/lib/format'

export const metadata: Metadata = { title: 'My orders', robots: { index: false } }

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const user = await requireUser('/account')
  if (user.role === 'admin') redirect('/admin')
  const { msg } = await searchParams
  const orders = await listOrdersForUser(user.id)

  return (
    <div className="page-width page-width--narrow pt-6">
      <Breadcrumbs trail={[{ label: 'Home', href: '/' }, { label: 'My orders' }]} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="t-display-2">My orders</h1>
          <p className="mt-1 text-(--color-fg-muted)">Signed in as {user.email}</p>
        </div>
        <div className="flex gap-2">
          {user.role === 'admin' ? (
            <Link href="/admin" className="btn btn--secondary btn--sm">
              Admin panel
            </Link>
          ) : null}
          <form action={logout}>
            <button className="btn btn--outline btn--sm">Sign out</button>
          </form>
        </div>
      </div>

      {msg === 'password' ? (
        <p role="status" className="mt-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Your new password is saved and you&apos;re signed in.
        </p>
      ) : null}

      {orders.length === 0 ? (
        <div className="py-16 text-center">
          <p className="t-h4">No enquiries yet</p>
          <p className="mt-2 text-(--color-fg-muted)">Enquire about a product on WhatsApp and it will appear here.</p>
          <Link href="/collections/all" className="btn btn--primary btn--lg mt-6">
            Browse products
          </Link>
        </div>
      ) : (
        <ul className="mt-8 divide-y divide-(--color-border) rounded-(--radius-block) border border-(--color-border)">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/${refOf(o.id)}`} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 transition-colors hover:bg-(--color-bg-secondary)">
                <span className="w-24 font-medium">{refOf(o.id)}</span>
                <StatusBadge status={o.status} customer />
                <span className="text-sm text-(--color-fg-muted)">
                  {o.item_count} item{o.item_count === 1 ? '' : 's'} · {new Date(o.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
                <span className="ml-auto font-medium">{formatMoney(o.total)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {user.role !== 'admin' ? (
        <section className="mt-12 rounded-(--radius-block) border border-(--color-border) p-5">
          <h2 className="t-h4">Update password</h2>
          <p className="mt-1 mb-4 text-sm text-(--color-fg-muted)">This signs you out on your other devices.</p>
          <ChangePasswordForm />
        </section>
      ) : null}
    </div>
  )
}
