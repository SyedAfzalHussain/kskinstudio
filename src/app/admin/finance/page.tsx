import type { Metadata } from 'next'
import Link from 'next/link'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { requireAdmin } from '@/lib/server/auth'
import { financeFor, financeMonths } from '@/lib/server/orders'
import { formatMoney } from '@/lib/format'

export const metadata: Metadata = { title: 'Finance' }

const monthLabel = (m: string) =>
  m === 'all' ? 'All time' : new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireAdmin()
  const { m } = await searchParams
  const months = await financeMonths()
  const current = new Date().toISOString().slice(0, 7)
  const month = m === 'all' || (m && months.includes(m)) ? m : months.includes(current) ? current : (months[0] ?? 'all')
  const fin = await financeFor(month)
  const margin = fin.revenue ? Math.round((fin.profit / fin.revenue) * 100) : 0

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="t-h2">Finance</h1>
          <p className="text-sm text-(--color-fg-muted)">Confirmed orders onward. Enquiries, rejected and cancelled orders are excluded from revenue.</p>
        </div>
        <div className="flex items-center gap-2">
          <form className="flex items-center gap-2">
            <select name="m" defaultValue={month} className="field w-48 bg-(--color-bg)">
              <option value="all">All time</option>
              {months.map((x) => <option key={x} value={x}>{monthLabel(x)}</option>)}
            </select>
            <button className="btn btn--secondary btn--sm">Show</button>
          </form>
          <a href={`/admin/finance/export?m=${month}`} className="btn btn--outline btn--sm">Export CSV</a>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Revenue" value={formatMoney(fin.revenue)} />
        <Kpi label="Your cost" value={formatMoney(fin.cost)} />
        <Kpi label={`Profit${fin.revenue ? ` · ${margin}%` : ''}`} value={formatMoney(fin.profit)} dark />
        <Kpi label="Cash received (net)" value={formatMoney(fin.cashIn)} />
        <Kpi label="Still to collect" value={formatMoney(fin.outstanding)} />
      </section>
      {fin.missingCostOrders ? (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {fin.missingCostOrders} order(s) below have items with no unit cost — their profit is overstated. Open them and fill in “Your cost”.
        </p>
      ) : null}

      <div className="mt-6 overflow-x-auto rounded-(--radius-block) bg-(--color-bg)">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-(--color-border) text-xs uppercase tracking-wide text-(--color-fg-muted)">
            <tr>
              <th className="p-3 font-medium">Ref</th>
              <th className="p-3 font-medium">Customer</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 text-right font-medium">Revenue</th>
              <th className="p-3 text-right font-medium">Cost</th>
              <th className="p-3 text-right font-medium">Profit</th>
              <th className="p-3 text-right font-medium">Paid</th>
              <th className="p-3 text-right font-medium">Due</th>
            </tr>
          </thead>
          <tbody>
            {fin.rows.map((r) => (
              <tr key={r.id} className="border-b border-(--color-border) last:border-0 hover:bg-(--color-bg-secondary)">
                <td className="p-3 font-medium"><Link href={`/admin/orders/${r.ref}`} className="underline-offset-2 hover:underline">{r.ref}</Link></td>
                <td className="p-3">{r.name || r.email}</td>
                <td className="p-3"><StatusBadge status={r.status} /></td>
                <td className="p-3 text-right">{formatMoney(r.total)}</td>
                <td className="p-3 text-right">{formatMoney(r.cost)}{r.missingCost ? <span title="Missing item cost" className="ml-1 text-amber-700">⚠</span> : null}</td>
                <td className={`p-3 text-right font-medium ${r.profit < 0 ? 'text-red-700' : ''}`}>{formatMoney(r.profit)}</td>
                <td className="p-3 text-right">{formatMoney(r.paid)}</td>
                <td className={`p-3 text-right ${r.due > 0 ? 'font-medium' : 'text-(--color-fg-muted)'}`}>{r.due > 0 ? formatMoney(r.due) : '—'}</td>
              </tr>
            ))}
          </tbody>
          {fin.rows.length ? (
            <tfoot className="border-t border-(--color-border) font-medium">
              <tr>
                <td className="p-3" colSpan={3}>Total ({fin.rows.length} orders)</td>
                <td className="p-3 text-right">{formatMoney(fin.revenue)}</td>
                <td className="p-3 text-right">{formatMoney(fin.cost)}</td>
                <td className="p-3 text-right">{formatMoney(fin.profit)}</td>
                <td className="p-3 text-right">{formatMoney(fin.rows.reduce((s, r) => s + r.paid, 0))}</td>
                <td className="p-3 text-right">{formatMoney(fin.outstanding)}</td>
              </tr>
            </tfoot>
          ) : null}
        </table>
        {fin.rows.length === 0 ? <p className="p-10 text-center text-(--color-fg-muted)">No confirmed orders in {monthLabel(month)}.</p> : null}
      </div>
    </div>
  )
}

function Kpi({ label, value, dark }: { label: string; value: string; dark?: boolean }) {
  return (
    <div className={`rounded-(--radius-block) p-4 ${dark ? 'bg-black text-white' : 'bg-(--color-bg)'}`}>
      <p className={`text-xs ${dark ? 'text-white/70' : 'text-(--color-fg-muted)'}`}>{label}</p>
      <p className="mt-1 text-lg font-medium">{value}</p>
    </div>
  )
}
