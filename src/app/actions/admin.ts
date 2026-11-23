'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createLoginToken, isEmail, normalizeEmail, requireAdmin, upsertUser } from '@/lib/server/auth'
import { db, nowIso } from '@/lib/server/db'
import { sendEmail } from '@/lib/server/email'
import { statusMail } from '@/lib/server/mail-templates'
import {
  addEvent,
  getOrderBundle,
  touchOrder,
  type ItemRow,
  type OrderBundle,
} from '@/lib/server/orders'
import { siteOrigin } from '@/lib/server/request'
import { normalizePhone, setSetting } from '@/lib/server/settings'
import {
  STATUS_META,
  isAvailability,
  isPaymentKind,
  isStatus,
  type OrderStatus,
} from '@/lib/order-meta'
import { formatMoney } from '@/lib/format'

/** Statuses the customer is emailed about. */
const NOTIFY: OrderStatus[] = ['confirmed', 'rejected', 'ordered_abroad', 'arrived', 'delivered', 'cancelled']

const str = (f: FormData, k: string, max = 500) => String(f.get(k) ?? '').trim().slice(0, max)

/** Whole rupees, never negative; blank → fallback. */
function money(f: FormData, k: string, fallback: number | null): number | null {
  const raw = str(f, k, 20).replace(/,/g, '')
  if (raw === '') return fallback
  const n = Math.round(Number(raw))
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

async function load(ref: string): Promise<OrderBundle> {
  const bundle = await getOrderBundle(ref)
  if (!bundle) redirect('/admin/orders')
  return bundle
}

function done(ref: string, msg: string): never {
  revalidatePath(`/admin/orders/${ref}`)
  revalidatePath('/admin/orders')
  revalidatePath('/admin')
  revalidatePath('/admin/finance')
  revalidatePath(`/orders/${ref}`)
  redirect(`/admin/orders/${ref}?msg=${encodeURIComponent(msg)}`)
}

/** Main form: customer details, every line, fees/costs and both notes. Logs a human-readable diff. */
export async function saveOrder(ref: string, formData: FormData): Promise<void> {
  const admin = await requireAdmin()
  const { order, items } = await load(ref)
  const c = await db()
  const changes: string[] = []

  const next = {
    name: str(formData, 'customer_name', 80),
    email: normalizeEmail(str(formData, 'customer_email', 254)),
    phone: str(formData, 'customer_phone', 30),
    customer_note: str(formData, 'customer_note', 1000),
    internal_note: str(formData, 'internal_note', 2000),
    delivery_fee: money(formData, 'delivery_fee', 0) ?? 0,
    discount: money(formData, 'discount', 0) ?? 0,
    cost_shipping: money(formData, 'cost_shipping', 0) ?? 0,
    cost_customs: money(formData, 'cost_customs', 0) ?? 0,
    cost_other: money(formData, 'cost_other', 0) ?? 0,
  }
  if (!isEmail(next.email)) next.email = order.customer_email

  const labels: [keyof typeof next, string, unknown][] = [
    ['name', 'Name', order.customer_name],
    ['email', 'Email', order.customer_email],
    ['phone', 'Phone', order.customer_phone],
    ['delivery_fee', 'Delivery fee', order.delivery_fee],
    ['discount', 'Discount', order.discount],
    ['cost_shipping', 'Shipping cost', order.cost_shipping],
    ['cost_customs', 'Customs cost', order.cost_customs],
    ['cost_other', 'Other cost', order.cost_other],
    ['customer_note', 'Customer note', order.customer_note],
    ['internal_note', 'Internal note', order.internal_note],
  ]
  for (const [key, label, before] of labels) {
    if (next[key] !== before) {
      const long = key.endsWith('note')
      changes.push(long ? `${label} edited` : `${label}: ${before || '—'} → ${next[key] || '—'}`)
    }
  }

  await c.execute({
    sql: `UPDATE orders SET customer_name=?, customer_email=?, customer_phone=?, customer_note=?, internal_note=?,
          delivery_fee=?, discount=?, cost_shipping=?, cost_customs=?, cost_other=?, updated_at=? WHERE id=?`,
    args: [
      next.name, next.email, next.phone, next.customer_note, next.internal_note,
      next.delivery_fee, next.discount, next.cost_shipping, next.cost_customs, next.cost_other,
      nowIso(), order.id,
    ],
  })

  for (const item of items) {
    const p = `i${item.id}_`
    const qty = Math.min(99, Math.max(1, money(formData, `${p}qty`, item.qty) ?? item.qty))
    const final = money(formData, `${p}final`, null)
    const cost = money(formData, `${p}cost`, null)
    const availRaw = str(formData, `${p}avail`, 30)
    const avail = isAvailability(availRaw) ? availRaw : item.availability
    const note = str(formData, `${p}note`, 300)

    const label = item.title.slice(0, 40)
    if (qty !== item.qty) changes.push(`${label}: qty ${item.qty} → ${qty}`)
    if (final !== item.final_price) changes.push(`${label}: final price ${fmt(item.final_price)} → ${fmt(final)}`)
    if (cost !== item.unit_cost) changes.push(`${label}: unit cost ${fmt(item.unit_cost)} → ${fmt(cost)}`)
    if (avail !== item.availability) changes.push(`${label}: ${item.availability} → ${avail}`)

    await c.execute({
      sql: 'UPDATE order_items SET qty=?, final_price=?, unit_cost=?, availability=?, note=? WHERE id=? AND order_id=?',
      args: [qty, final, cost, avail, note, item.id, order.id],
    })
  }

  // Keep the linked customer account in step with the email so the portal follows the order.
  if (next.email !== order.customer_email) {
    const user = await upsertUser(next.email, next.name)
    await c.execute({ sql: 'UPDATE orders SET user_id = ? WHERE id = ?', args: [user.id, order.id] })
  }

  if (changes.length) await addEvent(order.id, admin.email, 'edited', changes.join('; '))
  done(ref, changes.length ? 'Changes saved' : 'Nothing changed')
}

const fmt = (n: number | null) => (n == null ? '—' : formatMoney(n))

export async function setStatus(ref: string, status: string, formData: FormData): Promise<void> {
  const admin = await requireAdmin()
  if (!isStatus(status)) redirect(`/admin/orders/${ref}`)
  const { order } = await load(ref)
  const c = await db()

  const reason = str(formData, 'reason', 1000)
  // A rejection or cancellation without an explanation leaves the customer guessing.
  if ((status === 'rejected' || status === 'cancelled') && !reason && !order.customer_note) {
    redirect(`/admin/orders/${ref}?msg=${encodeURIComponent('Add a short reason for the customer first')}&err=1`)
  }
  const customerNote = reason || order.customer_note

  await c.execute({
    sql: 'UPDATE orders SET status = ?, customer_note = ?, updated_at = ? WHERE id = ?',
    args: [status, customerNote, nowIso(), order.id],
  })
  await addEvent(
    order.id,
    admin.email,
    'status',
    `${STATUS_META[order.status].label} → ${STATUS_META[status].label}${reason ? ` — ${reason}` : ''}`,
  )

  let emailed = ''
  if (NOTIFY.includes(status) && formData.get('silent') !== 'on') {
    const origin = await siteOrigin()
    const raw = await createLoginToken(order.customer_email, `/orders/${ref}`)
    const res = await sendEmail({
      to: order.customer_email,
      ...statusMail(ref, status, customerNote, `${origin}/auth/verify?token=${encodeURIComponent(raw)}`),
    })
    emailed = res.delivered ? ' · customer emailed' : res.provider === 'console' ? ' · email logged (dev)' : ' · email failed'
  }
  done(ref, `Status set to ${STATUS_META[status].label}${emailed}`)
}

export async function addPayment(ref: string, formData: FormData): Promise<void> {
  const admin = await requireAdmin()
  const { order } = await load(ref)
  const kind = str(formData, 'kind', 20)
  const amount = money(formData, 'amount', null)
  if (!isPaymentKind(kind) || !amount || amount <= 0) {
    redirect(`/admin/orders/${ref}?msg=${encodeURIComponent('Enter a payment type and amount')}&err=1`)
  }
  const date = str(formData, 'paid_at', 10)
  const paidAt = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T12:00:00.000Z` : nowIso()
  const method = str(formData, 'method', 40)
  const c = await db()
  await c.execute({
    sql: 'INSERT INTO payments (order_id, kind, amount, method, note, paid_at, created_at) VALUES (?,?,?,?,?,?,?)',
    args: [order.id, kind, amount, method, str(formData, 'note', 200), paidAt, nowIso()],
  })
  await touchOrder(order.id)
  await addEvent(order.id, admin.email, 'payment', `${kind} ${formatMoney(amount)}${method ? ` via ${method}` : ''}`)
  done(ref, 'Payment recorded')
}

export async function deletePayment(ref: string, paymentId: number): Promise<void> {
  const admin = await requireAdmin()
  const { order, payments } = await load(ref)
  const p = payments.find((x) => x.id === paymentId)
  if (p) {
    const c = await db()
    await c.execute({ sql: 'DELETE FROM payments WHERE id = ? AND order_id = ?', args: [paymentId, order.id] })
    await touchOrder(order.id)
    await addEvent(order.id, admin.email, 'payment', `Removed ${p.kind} ${formatMoney(p.amount)}`)
  }
  done(ref, 'Payment removed')
}

export async function addCustomItem(ref: string, formData: FormData): Promise<void> {
  const admin = await requireAdmin()
  const { order } = await load(ref)
  const title = str(formData, 'title', 160)
  const qty = Math.min(99, Math.max(1, money(formData, 'qty', 1) ?? 1))
  const price = money(formData, 'price', 0) ?? 0
  if (title.length < 2) redirect(`/admin/orders/${ref}?msg=${encodeURIComponent('Give the item a name')}&err=1`)
  const c = await db()
  await c.execute({
    sql: `INSERT INTO order_items (order_id, title, qty, site_price, final_price, availability)
          VALUES (?, ?, ?, ?, ?, 'unknown')`,
    args: [order.id, title, qty, price, price || null],
  })
  await touchOrder(order.id)
  await addEvent(order.id, admin.email, 'edited', `Added item: ${title} × ${qty}`)
  done(ref, 'Item added')
}

export async function removeItem(ref: string, itemId: number): Promise<void> {
  const admin = await requireAdmin()
  const { order, items } = await load(ref)
  const item = items.find((i: ItemRow) => i.id === itemId)
  if (item && items.length > 1) {
    const c = await db()
    await c.execute({ sql: 'DELETE FROM order_items WHERE id = ? AND order_id = ?', args: [itemId, order.id] })
    await touchOrder(order.id)
    await addEvent(order.id, admin.email, 'edited', `Removed item: ${item.title.slice(0, 60)}`)
    done(ref, 'Item removed')
  }
  done(ref, items.length <= 1 ? 'An order needs at least one item — reject it instead' : 'Item not found')
}

export async function resendLink(ref: string): Promise<void> {
  const admin = await requireAdmin()
  const { order } = await load(ref)
  const origin = await siteOrigin()
  const raw = await createLoginToken(order.customer_email, `/orders/${ref}`)
  const res = await sendEmail({
    to: order.customer_email,
    ...statusMail(ref, order.status, order.customer_note, `${origin}/auth/verify?token=${encodeURIComponent(raw)}`),
  })
  await addEvent(order.id, admin.email, 'email', 'Sent portal link to customer')
  done(ref, res.delivered ? 'Link emailed to customer' : res.provider === 'console' ? 'Email logged (dev mode)' : 'Email failed')
}

export async function saveSettings(formData: FormData): Promise<void> {
  await requireAdmin()
  const phone = normalizePhone(str(formData, 'whatsapp_number', 30))
  await setSetting('whatsapp_number', phone)
  revalidatePath('/admin/settings')
  redirect(`/admin/settings?msg=${encodeURIComponent(phone ? 'Saved' : 'WhatsApp number cleared')}`)
}
