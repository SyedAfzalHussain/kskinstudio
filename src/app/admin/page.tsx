import Link from 'next/link'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { requireAdmin } from '@/lib/server/auth'
import { financeFor, listOrders, refOf, statusCounts } from '@/lib/server/orders'
import { STATUSES, STATUS_META } from '@/lib/order-meta'
import { formatMoney } from '@/lib/format'

const ago = (iso: string) => {
  const h = Math.floor((Date.now() - Date.parse(iso)) / 3_600_000)
  return h < 1 ? 'just now' : h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`
}

export default async function AdminHome() {
  await requireAdmin()
  const month = new Date().toISOString().slice(0, 7)
  const [counts, orders, fin] = await Promise.all([statusCounts(), listOrders(), financeFor(month)])

  const waiting = orders.filter((o) => o.status === 'enquiry').slice(-6).reverse()
  const owing = orders.filter((o) => ['confirmed', 'ordered_abroad', 'arrived', 'delivered'].includes(o.status) && o.total - o.paid > 0).slice(0, 6)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="t-h2">Overview</h1>
        <p className="text-sm text-(--color-fg-muted)">Enquiries from WhatsApp, and where the money stands.</p>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/orders?status=${s}`}
            className="rounded-(--radius-block) bg-(--color-bg) p-4 transition-shadow hover:shadow-sm"
          >
            <p className="text-2xl font-medium">{counts[s] ?? 0}</p>
            <p className="text-xs text-(--color-fg-muted)">{STATUS_META[s].label}</p>
          </Link>
        ))}
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="t-h4">This month</h2>
          <Link href="/admin/finance" className="link-underline text-sm">
            Full finance →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Kpi label="Revenue" value={fin.revenue} />
          <Kpi label="Cost" value={fin.cost} />
          <Kpi label="Profit" value={fin.profit} strong />
          <Kpi label="Cash received" value={fin.cashIn} />
          <Kpi label="Still owed" value={fin.outstanding} />
        </div>
        {fin.missingCostOrders ? (
          <p className="mt-2 text-xs text-amber-800">
            {fin.missingCostOrders} order(s) have items with no unit cost entered — profit is overstated until you add it.
          </p>
        ) : null}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <List title="Waiting for a reply" empty="No open enquiries 🎉" href="/admin/orders?status=enquiry">
          {waiting.map((o) => (
            <Row key={o.id} href={`/admin/orders/${refOf(o.id)}`} left={refOf(o.id)} mid={o.customer_name || o.customer_email} right={ago(o.created_at)} />
          ))}
        </List>
        <List title="Balances to collect" empty="Nothing outstanding" href="/admin/finance">
          {owing.map((o) => (
            <Row key={o.id} href={`/admin/orders/${refOf(o.id)}`} left={refOf(o.id)} mid={o.customer_name || o.customer_email} right={formatMoney(o.total - o.paid)} />
          ))}
        </List>
      </div>

      <section>
        <h2 className="t-h4 mb-3">Latest</h2>
        <div className="overflow-hidden rounded-(--radius-block) bg-(--color-bg)">
          {orders.slice(0, 8).map((o) => (
            <Link key={o.id} href={`/admin/orders/${refOf(o.id)}`} className="flex items-center gap-4 border-b border-(--color-border) p-3 text-sm last:border-0 hover:bg-(--color-bg-secondary)">
              <span className="w-20 font-medium">{refOf(o.id)}</span>
              <span className="min-w-0 flex-1 truncate">{o.customer_name || o.customer_email}</span>
              <StatusBadge status={o.status} />
              <span className="w-28 text-right">{formatMoney(o.total)}</span>
            </Link>
          ))}
          {orders.length === 0 ? <p className="p-6 text-center text-sm text-(--color-fg-muted)">No enquiries yet. They appear here the moment a customer taps “Enquire on WhatsApp”.</p> : null}
        </div>
      </section>
    </div>
  )
}

function Kpi({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`rounded-(--radius-block) p-4 ${strong ? 'bg-black text-white' : 'bg-(--color-bg)'}`}>
      <p className={`text-xs ${strong ? 'text-white/70' : 'text-(--color-fg-muted)'}`}>{label}</p>
      <p className="mt-1 text-lg font-medium">{formatMoney(value)}</p>
    </div>
  )
}

function List({ title, empty, href, children }: { title: string; empty: string; href: string; children: React.ReactNode[] }) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="t-h4">{title}</h2>
        <Link href={href} className="link-underline text-sm">View all →</Link>
      </div>
      <div className="overflow-hidden rounded-(--radius-block) bg-(--color-bg)">
        {children.length ? children : <p className="p-6 text-center text-sm text-(--color-fg-muted)">{empty}</p>}
      </div>
    </section>
  )
}

function Row({ href, left, mid, right }: { href: string; left: string; mid: string; right: string }) {
  return (
    <Link href={href} className="flex items-center gap-4 border-b border-(--color-border) p-3 text-sm last:border-0 hover:bg-(--color-bg-secondary)">
      <span className="w-20 font-medium">{left}</span>
      <span className="min-w-0 flex-1 truncate">{mid}</span>
      <span className="text-(--color-fg-muted)">{right}</span>
    </Link>
  )
}
