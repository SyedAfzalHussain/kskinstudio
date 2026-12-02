import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Flash from '@/components/admin/Flash'
import SubmitButton from '@/components/admin/SubmitButton'
import { AvailabilityBadge, StatusBadge } from '@/components/ui/StatusBadge'
import {
  addCustomItem, addPayment, deletePayment, removeItem, resetCustomerPassword, saveOrder, setStatus,
} from '@/app/actions/admin'
import { requireAdmin } from '@/lib/server/auth'
import { computeTotals, getOrderBundle } from '@/lib/server/orders'
import { normalizePhone } from '@/lib/server/settings'
import {
  AVAILABILITY, AVAILABILITY_META, PAYMENT_KINDS, PAYMENT_LABEL, STATUSES, STATUS_META,
} from '@/lib/order-meta'
import { cdnImage, formatMoney, splitTitle } from '@/lib/format'

export const metadata: Metadata = { title: 'Order' }

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default async function AdminOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>
  searchParams: Promise<{ msg?: string; err?: string }>
}) {
  await requireAdmin()
  const { ref: raw } = await params
  const { msg, err } = await searchParams
  const ref = raw.toUpperCase()
  const bundle = await getOrderBundle(ref)
  if (!bundle) notFound()

  const { order, items, payments, events } = bundle
  const t = computeTotals(order, items, payments)
  const phone = normalizePhone(order.customer_phone)
  const chatUrl = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(`Hi ${order.customer_name || ''}, regarding your Kskinstudio enquiry ${ref}`)}`
    : null

  return (
    <div>
      <div className="mb-2 text-sm">
        <Link href="/admin/orders" className="text-(--color-fg-muted) hover:text-(--color-fg)">← Orders</Link>
      </div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="t-h2">{ref}</h1>
        <StatusBadge status={order.status} />
        <span className="text-sm text-(--color-fg-muted)">Created {when(order.created_at)}</span>
      </div>
      <Flash msg={msg} error={err === '1'} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ── Left: everything editable, saved together ───────────────────── */}
        <div className="space-y-6">
          <form action={saveOrder.bind(null, ref)} className="space-y-6">
            <Card title="Customer">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Name"><input name="customer_name" defaultValue={order.customer_name} className="field bg-(--color-bg-secondary)" /></Field>
                <Field label="Email"><input name="customer_email" type="email" defaultValue={order.customer_email} className="field bg-(--color-bg-secondary)" /></Field>
                <Field label="Phone / WhatsApp"><input name="customer_phone" defaultValue={order.customer_phone} className="field bg-(--color-bg-secondary)" /></Field>
              </div>
              {chatUrl ? (
                <a href={chatUrl} target="_blank" rel="noreferrer noopener" className="link-underline mt-3 inline-block text-sm">Open WhatsApp chat with customer →</a>
              ) : (
                <p className="mt-3 text-xs text-(--color-fg-muted)">No phone on file — the customer messages you first, so find them in WhatsApp by the ref {ref}.</p>
              )}
            </Card>

            <Card title={`Items (${items.length})`}>
              <ul className="space-y-4">
                {items.map((item) => {
                  const p = `i${item.id}_`
                  return (
                    <li key={item.id} className="rounded-(--radius-card-inner) border border-(--color-border) p-3">
                      <div className="flex gap-3">
                        <span className="relative aspect-square w-14 shrink-0 overflow-hidden rounded-md bg-(--color-bg-secondary)">
                          {item.image ? <Image src={cdnImage(item.image, 140)} alt="" fill sizes="56px" className="object-cover mix-blend-multiply" /> : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium leading-snug">{splitTitle(item.title).name}</p>
                          <p className="text-xs text-(--color-fg-muted)">
                            {item.variant_title && item.variant_title !== 'Default Title' ? `${item.variant_title} · ` : ''}
                            Site price {formatMoney(item.site_price)}
                            {item.product_handle ? (
                              <> · <Link href={`/products/${item.product_handle}`} target="_blank" className="underline">view</Link></>
                            ) : null}
                          </p>
                        </div>
                        <AvailabilityBadge value={item.availability} />
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                        <Field label="Qty"><input name={`${p}qty`} type="number" min={1} max={99} defaultValue={item.qty} className="field bg-(--color-bg-secondary)" /></Field>
                        <Field label="Final price (each)"><input name={`${p}final`} inputMode="numeric" defaultValue={item.final_price ?? ''} placeholder={String(item.site_price)} className="field bg-(--color-bg-secondary)" /></Field>
                        <Field label="Your cost (each)"><input name={`${p}cost`} inputMode="numeric" defaultValue={item.unit_cost ?? ''} placeholder="landed cost" className="field bg-(--color-bg-secondary)" /></Field>
                        <Field label="Availability" className="col-span-2">
                          <select name={`${p}avail`} defaultValue={item.availability} className="field bg-(--color-bg-secondary)">
                            {AVAILABILITY.map((a) => <option key={a} value={a}>{AVAILABILITY_META[a].label}</option>)}
                          </select>
                        </Field>
                      </div>
                      <div className="mt-3 flex items-end gap-3">
                        <Field label="Note to customer (shown on item)" className="flex-1">
                          <input name={`${p}note`} defaultValue={item.note} maxLength={300} placeholder="e.g. arrives in ~3 weeks" className="field bg-(--color-bg-secondary)" />
                        </Field>
                        {items.length > 1 ? (
                          <SubmitButton formAction={removeItem.bind(null, ref, item.id)} className="btn btn--outline btn--sm text-red-700" pendingLabel="…">
                            Remove
                          </SubmitButton>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </Card>

            <Card title="Fees & your costs">
              <div className="grid gap-3 sm:grid-cols-5">
                <Field label="Delivery fee (customer)"><Num name="delivery_fee" v={order.delivery_fee} /></Field>
                <Field label="Discount (customer)"><Num name="discount" v={order.discount} /></Field>
                <Field label="Shipping cost (you)"><Num name="cost_shipping" v={order.cost_shipping} /></Field>
                <Field label="Customs (you)"><Num name="cost_customs" v={order.cost_customs} /></Field>
                <Field label="Other cost (you)"><Num name="cost_other" v={order.cost_other} /></Field>
              </div>
              <p className="mt-2 text-xs text-(--color-fg-muted)">Delivery and discount change what the customer pays. Costs are private and only feed profit.</p>
            </Card>

            <Card title="Notes">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Message to customer (shown in their portal)">
                  <textarea name="customer_note" rows={4} defaultValue={order.customer_note} className="field bg-(--color-bg-secondary)" />
                </Field>
                <Field label="Internal note (private)">
                  <textarea name="internal_note" rows={4} defaultValue={order.internal_note} className="field bg-(--color-bg-secondary)" />
                </Field>
              </div>
            </Card>

            <div className="sticky bottom-4 z-10 flex items-center gap-3 rounded-full bg-(--color-bg) p-2 pl-5 shadow-lg ring-1 ring-black/5">
              <p className="flex-1 text-sm text-(--color-fg-muted)">Edits to items, prices, fees and notes save together.</p>
              <SubmitButton>Save changes</SubmitButton>
            </div>
          </form>

          <Card title="Add an item not in the catalogue">
            <form action={addCustomItem.bind(null, ref)} className="grid gap-3 sm:grid-cols-[1fr_90px_140px_auto] sm:items-end">
              <Field label="Name"><input name="title" required className="field bg-(--color-bg-secondary)" /></Field>
              <Field label="Qty"><input name="qty" type="number" min={1} defaultValue={1} className="field bg-(--color-bg-secondary)" /></Field>
              <Field label="Price (each)"><input name="price" inputMode="numeric" className="field bg-(--color-bg-secondary)" /></Field>
              <SubmitButton className="btn btn--secondary" pendingLabel="Adding…">Add</SubmitButton>
            </form>
          </Card>
        </div>

        {/* ── Right: status, money, history ───────────────────────────────── */}
        <aside className="space-y-6 lg:sticky lg:top-4">
          <Card title="Status">
            <form className="space-y-3">
              <textarea name="reason" rows={2} placeholder="Optional message to the customer (required for reject / cancel)" className="field bg-(--color-bg-secondary)" />
              <div className="flex flex-wrap gap-2">
                {STATUSES.filter((s) => s !== order.status).map((s) => (
                  <SubmitButton
                    key={s}
                    formAction={setStatus.bind(null, ref, s)}
                    className={`btn btn--sm ${s === 'confirmed' ? 'btn--primary' : s === 'rejected' || s === 'cancelled' ? 'btn--outline text-red-700' : 'btn--secondary'}`}
                    pendingLabel="…"
                  >
                    {s === 'confirmed' ? 'Confirm' : s === 'rejected' ? 'Reject' : STATUS_META[s].label}
                  </SubmitButton>
                ))}
              </div>
            </form>
          </Card>

          <Card title="Money">
            <dl className="space-y-1.5 text-sm">
              <Line label="Items" v={t.subtotal} />
              {order.delivery_fee ? <Line label="Delivery" v={order.delivery_fee} /> : null}
              {order.discount ? <Line label="Discount" v={-order.discount} /> : null}
              <Line label="Customer total" v={t.total} strong />
              <Line label="Paid" v={t.paid} />
              <Line label="Balance due" v={t.due} strong />
              <div className="my-2 border-t border-(--color-border)" />
              <Line label="Your cost" v={t.cost} />
              <Line label="Profit" v={t.profit} strong />
            </dl>
            {t.missingCost ? <p className="mt-2 text-xs text-amber-800">Some items have no cost — profit is overstated.</p> : null}
            <p className="mt-2 text-xs text-(--color-fg-muted)">Updates after you save.</p>
          </Card>

          <Card title="Payments">
            {payments.length ? (
              <ul className="mb-4 divide-y divide-(--color-border) text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      {PAYMENT_LABEL[p.kind]} · {p.paid_at.slice(0, 10)}
                      {p.method ? <span className="text-(--color-fg-muted)"> · {p.method}</span> : null}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-medium">{p.kind === 'refund' ? '-' : ''}{formatMoney(p.amount)}</span>
                      <form action={deletePayment.bind(null, ref, p.id)}>
                        <button aria-label="Remove payment" className="text-(--color-fg-muted) hover:text-red-700">✕</button>
                      </form>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="mb-4 text-sm text-(--color-fg-muted)">No payments recorded.</p>}
            <form action={addPayment.bind(null, ref)} className="grid grid-cols-2 gap-2">
              <select name="kind" className="field bg-(--color-bg-secondary)">
                {PAYMENT_KINDS.map((k) => <option key={k} value={k}>{PAYMENT_LABEL[k]}</option>)}
              </select>
              <input name="amount" inputMode="numeric" required placeholder="Amount" className="field bg-(--color-bg-secondary)" />
              <input name="method" placeholder="Method (cash, bank…)" className="field bg-(--color-bg-secondary)" />
              <input name="paid_at" type="date" className="field bg-(--color-bg-secondary)" />
              <SubmitButton className="btn btn--secondary btn--sm col-span-2" pendingLabel="Recording…">Record payment</SubmitButton>
            </form>
          </Card>

          <Card title="Customer access">
            <form action={resetCustomerPassword.bind(null, ref)} className="space-y-2">
              <p className="text-xs text-(--color-fg-muted)">
                {order.customer_email} signs in with email + password. If they forget it, set a new one here and send it to them on WhatsApp.
              </p>
              <input name="password" type="text" required minLength={6} autoComplete="off" placeholder="New password (min 6)" className="field bg-(--color-bg-secondary)" />
              <SubmitButton className="btn btn--outline btn--sm" pendingLabel="Saving…">Set password</SubmitButton>
            </form>
            <Link href={`/orders/${ref}`} target="_blank" className="link-underline mt-3 inline-block text-xs">Preview customer view →</Link>
          </Card>

          <Card title="History">
            <ul className="space-y-3 text-sm">
              {events.map((e) => (
                <li key={e.id}>
                  <p>{e.detail || e.kind}</p>
                  <p className="text-xs text-(--color-fg-muted)">{when(e.at)} · {e.actor}</p>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  )
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-(--radius-block) bg-(--color-bg) p-5">
      <h2 className="mb-4 text-sm font-medium">{title}</h2>
      {children}
    </section>
  )
}

function Field({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs text-(--color-fg-muted)">{label}</span>
      {children}
    </label>
  )
}

function Num({ name, v }: { name: string; v: number }) {
  return <input name={name} inputMode="numeric" defaultValue={v || ''} placeholder="0" className="field bg-(--color-bg-secondary)" />
}

function Line({ label, v, strong }: { label: string; v: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'font-medium' : ''}`}>
      <dt className={strong ? '' : 'text-(--color-fg-muted)'}>{label}</dt>
      <dd>{v < 0 ? `-${formatMoney(-v)}` : formatMoney(v)}</dd>
    </div>
  )
}
