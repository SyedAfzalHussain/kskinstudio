import type { Metadata } from 'next'
import Link from 'next/link'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { requireAdmin } from '@/lib/server/auth'
import { listOrders, refOf, statusCounts } from '@/lib/server/orders'
import { STATUSES, STATUS_META, isStatus } from '@/lib/order-meta'
import { formatMoney } from '@/lib/format'

export const metadata: Metadata = { title: 'Orders' }

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>
}) {
  await requireAdmin()
  const { status, q } = await searchParams
  const active = isStatus(status) ? status : 'all'
  const [orders, counts] = await Promise.all([listOrders({ status: active, q }), statusCounts()])
  const total = Object.values(counts).reduce((a, b) => a + b, 0)

  const tab = (value: string, label: string, n: number) => (
    <Link
      key={value}
      href={`/admin/orders${value === 'all' ? '' : `?status=${value}`}${q ? `${value === 'all' ? '?' : '&'}q=${encodeURIComponent(q)}` : ''}`}
      className={`rounded-full px-3 py-1.5 text-sm ${active === value ? 'bg-black text-white' : 'bg-(--color-bg) hover:bg-neutral-100'}`}
    >
      {label} <span className={active === value ? 'text-white/70' : 'text-(--color-fg-muted)'}>{n}</span>
    </Link>
  )

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="t-h2">Orders</h1>
        <form className="flex gap-2" role="search">
          {active !== 'all' ? <input type="hidden" name="status" value={active} /> : null}
          <input name="q" defaultValue={q ?? ''} placeholder="Ref, name, email or phone" className="field w-64 bg-(--color-bg)" />
          <button className="btn btn--primary btn--sm self-center">Search</button>
        </form>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {tab('all', 'All', total)}
        {STATUSES.map((s) => tab(s, STATUS_META[s].label, counts[s] ?? 0))}
      </div>

      <div className="overflow-x-auto rounded-(--radius-block) bg-(--color-bg)">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-(--color-border) text-xs uppercase tracking-wide text-(--color-fg-muted)">
            <tr>
              <th className="p-3 font-medium">Ref</th>
              <th className="p-3 font-medium">Customer</th>
              <th className="p-3 font-medium">Items</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 text-right font-medium">Total</th>
              <th className="p-3 text-right font-medium">Paid</th>
              <th className="p-3 font-medium">Date</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const href = `/admin/orders/${refOf(o.id)}`
              const cell = (content: React.ReactNode, cls = '') => (
                <td className={`p-0 ${cls}`}>
                  <Link href={href} className="block p-3" tabIndex={-1}>
                    {content}
                  </Link>
                </td>
              )
              return (
                <tr key={o.id} className="border-b border-(--color-border) last:border-0 hover:bg-(--color-bg-secondary)">
                  {cell(<span className="font-medium">{refOf(o.id)}</span>)}
                  {cell(
                    <>
                      <p>{o.customer_name || '—'}</p>
                      <p className="text-xs text-(--color-fg-muted)">{o.customer_email}</p>
                    </>,
                  )}
                  {cell(o.item_count)}
                  {cell(<StatusBadge status={o.status} />)}
                  {cell(formatMoney(o.total), 'text-right')}
                  {cell(o.paid ? formatMoney(o.paid) : '—', 'text-right')}
                  {cell(
                    <span className="text-(--color-fg-muted)">
                      {new Date(o.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>,
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
        {orders.length === 0 ? <p className="p-10 text-center text-(--color-fg-muted)">No orders match.</p> : null}
      </div>
    </div>
  )
}
