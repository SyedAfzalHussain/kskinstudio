import { requireAdmin } from '@/lib/server/auth'
import { financeFor } from '@/lib/server/orders'

const cell = (v: string | number) => {
  const s = String(v)
  // Quote everything and neutralise spreadsheet formula injection from customer-supplied names.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}

export async function GET(request: Request) {
  await requireAdmin()
  const month = new URL(request.url).searchParams.get('m') ?? 'all'
  const fin = await financeFor(month)

  const lines = [
    ['Ref', 'Date', 'Customer', 'Email', 'Status', 'Revenue', 'Cost', 'Profit', 'Paid', 'Due'].map(cell).join(','),
    ...fin.rows.map((r) =>
      [r.ref, r.created_at.slice(0, 10), r.name, r.email, r.status, r.total, r.cost, r.profit, r.paid, r.due]
        .map(cell)
        .join(','),
    ),
  ]
  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="kskin-finance-${/^[\d-]+$|^all$/.test(month) ? month : 'all'}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
