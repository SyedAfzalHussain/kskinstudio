import 'server-only'
import { db, firstOf, nowIso, rowsOf } from './db'
import {
  SALE_STATUSES,
  type Availability,
  type OrderStatus,
  type PaymentKind,
} from '../order-meta'

export type OrderRow = {
  id: number
  user_id: number
  customer_name: string
  customer_email: string
  customer_phone: string
  status: OrderStatus
  customer_note: string
  internal_note: string
  delivery_fee: number
  discount: number
  cost_shipping: number
  cost_customs: number
  cost_other: number
  created_at: string
  updated_at: string
}

export type ItemRow = {
  id: number
  order_id: number
  product_handle: string
  variant_id: number | null
  title: string
  variant_title: string
  image: string | null
  qty: number
  site_price: number
  final_price: number | null
  unit_cost: number | null
  availability: Availability
  note: string
}

export type PaymentRow = {
  id: number
  order_id: number
  kind: PaymentKind
  amount: number
  method: string
  note: string
  paid_at: string
  created_at: string
}

export type EventRow = { id: number; order_id: number; at: string; actor: string; kind: string; detail: string }

const REF_BASE = 1000
export const refOf = (id: number) => `KS-${REF_BASE + id}`
export function idFromRef(ref: string): number | null {
  const m = /^KS-(\d{1,9})$/i.exec(ref.trim())
  if (!m) return null
  const id = Number(m[1]) - REF_BASE
  return id > 0 ? id : null
}

export type NewItem = {
  handle: string
  variantId: number | null
  title: string
  variantTitle: string
  image: string | null
  qty: number
  price: number
}

export async function createOrder(args: {
  userId: number
  name: string
  email: string
  phone: string
  items: NewItem[]
}): Promise<{ id: number; ref: string }> {
  const c = await db()
  const now = nowIso()
  const res = await c.execute({
    sql: `INSERT INTO orders (user_id, customer_name, customer_email, customer_phone, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'enquiry', ?, ?)`,
    args: [args.userId, args.name, args.email, args.phone, now, now],
  })
  const id = Number(res.lastInsertRowid)
  await c.batch(
    args.items.map((i) => ({
      sql: `INSERT INTO order_items (order_id, product_handle, variant_id, title, variant_title, image, qty, site_price)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, i.handle, i.variantId, i.title, i.variantTitle, i.image, i.qty, i.price],
    })),
    'write',
  )
  await addEvent(id, args.email, 'created', `Enquiry created with ${args.items.length} item(s)`)
  return { id, ref: refOf(id) }
}

export async function addEvent(orderId: number, actor: string, kind: string, detail = ''): Promise<void> {
  const c = await db()
  await c.execute({
    sql: 'INSERT INTO order_events (order_id, at, actor, kind, detail) VALUES (?, ?, ?, ?, ?)',
    args: [orderId, nowIso(), actor, kind, detail],
  })
}

export async function touchOrder(orderId: number): Promise<void> {
  const c = await db()
  await c.execute({ sql: 'UPDATE orders SET updated_at = ? WHERE id = ?', args: [nowIso(), orderId] })
}

export type OrderBundle = {
  order: OrderRow
  items: ItemRow[]
  payments: PaymentRow[]
  events: EventRow[]
}

export async function getOrderBundle(ref: string): Promise<OrderBundle | null> {
  const id = idFromRef(ref)
  if (!id) return null
  const c = await db()
  const order = firstOf<OrderRow>(await c.execute({ sql: 'SELECT * FROM orders WHERE id = ?', args: [id] }))
  if (!order) return null
  const [items, payments, events] = await Promise.all([
    c.execute({ sql: 'SELECT * FROM order_items WHERE order_id = ? ORDER BY id', args: [id] }),
    c.execute({ sql: 'SELECT * FROM payments WHERE order_id = ? ORDER BY paid_at, id', args: [id] }),
    c.execute({ sql: 'SELECT * FROM order_events WHERE order_id = ? ORDER BY id DESC', args: [id] }),
  ])
  return {
    order,
    items: rowsOf<ItemRow>(items),
    payments: rowsOf<PaymentRow>(payments),
    events: rowsOf<EventRow>(events),
  }
}

export type Totals = {
  subtotal: number
  total: number
  cost: number
  profit: number
  paid: number
  due: number
  /** Every live line has a price the admin set (customer can trust the total). */
  priceConfirmed: boolean
  /** Some live line has no unit cost, so profit is overstated. */
  missingCost: boolean
}

/** Single source of truth for money maths; admin, portal and finance all use it. */
export function computeTotals(order: OrderRow, items: ItemRow[], payments: PaymentRow[]): Totals {
  const live = items.filter((i) => i.availability !== 'unavailable')
  const subtotal = live.reduce((s, i) => s + i.qty * (i.final_price ?? i.site_price), 0)
  const total = Math.max(0, subtotal + order.delivery_fee - order.discount)
  const itemCost = live.reduce((s, i) => s + i.qty * (i.unit_cost ?? 0), 0)
  const cost = itemCost + order.cost_shipping + order.cost_customs + order.cost_other
  const paid = payments.reduce((s, p) => s + (p.kind === 'refund' ? -p.amount : p.amount), 0)
  return {
    subtotal,
    total,
    cost,
    profit: total - cost,
    paid,
    due: total - paid,
    priceConfirmed: live.length > 0 && live.every((i) => i.final_price != null),
    missingCost: live.some((i) => i.unit_cost == null),
  }
}

export type OrderListItem = OrderRow & { item_count: number; total: number; paid: number }

export async function listOrders(opts: { status?: OrderStatus | 'all'; q?: string } = {}): Promise<OrderListItem[]> {
  const c = await db()
  const where: string[] = []
  const args: (string | number)[] = []
  if (opts.status && opts.status !== 'all') {
    where.push('o.status = ?')
    args.push(opts.status)
  }
  const q = opts.q?.trim()
  if (q) {
    const id = idFromRef(q) ?? (/^\d+$/.test(q) ? Number(q) - REF_BASE : null)
    where.push('(o.customer_name LIKE ? OR o.customer_email LIKE ? OR o.customer_phone LIKE ?' + (id ? ' OR o.id = ?' : '') + ')')
    args.push(`%${q}%`, `%${q}%`, `%${q}%`)
    if (id) args.push(id)
  }
  const res = await c.execute({
    sql: `SELECT o.* FROM orders o ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY o.created_at DESC LIMIT 500`,
    args,
  })
  return hydrateList(rowsOf<OrderRow>(res))
}

export async function listOrdersForUser(userId: number): Promise<OrderListItem[]> {
  const c = await db()
  const res = await c.execute({ sql: 'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', args: [userId] })
  return hydrateList(rowsOf<OrderRow>(res))
}

async function hydrateList(orders: OrderRow[]): Promise<OrderListItem[]> {
  if (!orders.length) return []
  const c = await db()
  const ids = orders.map((o) => o.id)
  const marks = ids.map(() => '?').join(',')
  const [items, pays] = await Promise.all([
    c.execute({ sql: `SELECT * FROM order_items WHERE order_id IN (${marks})`, args: ids }),
    c.execute({ sql: `SELECT * FROM payments WHERE order_id IN (${marks})`, args: ids }),
  ])
  const itemsBy = groupBy(rowsOf<ItemRow>(items), (i) => i.order_id)
  const paysBy = groupBy(rowsOf<PaymentRow>(pays), (p) => p.order_id)
  return orders.map((o) => {
    const its = itemsBy.get(o.id) ?? []
    const t = computeTotals(o, its, paysBy.get(o.id) ?? [])
    return { ...o, item_count: its.reduce((s, i) => s + i.qty, 0), total: t.total, paid: t.paid }
  })
}

function groupBy<T>(rows: T[], key: (r: T) => number): Map<number, T[]> {
  const m = new Map<number, T[]>()
  for (const r of rows) {
    const k = key(r)
    const list = m.get(k)
    if (list) list.push(r)
    else m.set(k, [r])
  }
  return m
}

export async function statusCounts(): Promise<Record<string, number>> {
  const c = await db()
  const res = await c.execute('SELECT status, COUNT(*) AS n FROM orders GROUP BY status')
  return Object.fromEntries(res.rows.map((r) => [r.status as string, Number(r.n)]))
}

export type FinanceRow = {
  ref: string
  id: number
  name: string
  email: string
  status: OrderStatus
  created_at: string
  total: number
  cost: number
  profit: number
  paid: number
  due: number
  missingCost: boolean
}

export type Finance = {
  rows: FinanceRow[]
  revenue: number
  cost: number
  profit: number
  outstanding: number
  /** Net cash actually received in the period, including refunds going out. */
  cashIn: number
  missingCostOrders: number
}

/** `month` is "YYYY-MM" or "all". Sales are bucketed by order date; cash by payment date. */
export async function financeFor(month: string): Promise<Finance> {
  const c = await db()
  const range = /^\d{4}-\d{2}$/.test(month)
    ? { from: `${month}-01T00:00:00.000Z`, to: nextMonth(month) }
    : null

  const marks = SALE_STATUSES.map(() => '?').join(',')
  const orderArgs: string[] = [...SALE_STATUSES]
  let orderSql = `SELECT * FROM orders WHERE status IN (${marks})`
  if (range) {
    orderSql += ' AND created_at >= ? AND created_at < ?'
    orderArgs.push(range.from, range.to)
  }
  orderSql += ' ORDER BY created_at DESC'
  const orders = rowsOf<OrderRow>(await c.execute({ sql: orderSql, args: orderArgs }))

  const rows: FinanceRow[] = []
  if (orders.length) {
    const ids = orders.map((o) => o.id)
    const m = ids.map(() => '?').join(',')
    const [items, pays] = await Promise.all([
      c.execute({ sql: `SELECT * FROM order_items WHERE order_id IN (${m})`, args: ids }),
      c.execute({ sql: `SELECT * FROM payments WHERE order_id IN (${m})`, args: ids }),
    ])
    const itemsBy = groupBy(rowsOf<ItemRow>(items), (i) => i.order_id)
    const paysBy = groupBy(rowsOf<PaymentRow>(pays), (p) => p.order_id)
    for (const o of orders) {
      const t = computeTotals(o, itemsBy.get(o.id) ?? [], paysBy.get(o.id) ?? [])
      rows.push({
        ref: refOf(o.id), id: o.id, name: o.customer_name, email: o.customer_email, status: o.status,
        created_at: o.created_at, total: t.total, cost: t.cost, profit: t.profit, paid: t.paid, due: t.due,
        missingCost: t.missingCost,
      })
    }
  }

  let cashSql = "SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END), 0) AS net FROM payments"
  const cashArgs: string[] = []
  if (range) {
    cashSql += ' WHERE paid_at >= ? AND paid_at < ?'
    cashArgs.push(range.from, range.to)
  }
  const cash = Number((await c.execute({ sql: cashSql, args: cashArgs })).rows[0]?.net ?? 0)

  return {
    rows,
    revenue: sum(rows, (r) => r.total),
    cost: sum(rows, (r) => r.cost),
    profit: sum(rows, (r) => r.profit),
    outstanding: sum(rows, (r) => Math.max(0, r.due)),
    cashIn: cash,
    missingCostOrders: rows.filter((r) => r.missingCost).length,
  }
}

const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0)

function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m, 1))
  return d.toISOString()
}

export async function financeMonths(): Promise<string[]> {
  const c = await db()
  const res = await c.execute("SELECT DISTINCT substr(created_at, 1, 7) AS m FROM orders ORDER BY m DESC")
  return res.rows.map((r) => r.m as string)
}
