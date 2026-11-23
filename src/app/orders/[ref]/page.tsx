import type { Metadata } from 'next'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import Breadcrumbs from '@/components/ui/Breadcrumbs'
import { AvailabilityBadge, StatusBadge } from '@/components/ui/StatusBadge'
import { WhatsappIcon } from '@/components/ui/icons'
import { requireUser } from '@/lib/server/auth'
import { computeTotals, getOrderBundle } from '@/lib/server/orders'
import { whatsappNumber } from '@/lib/server/settings'
import { PAYMENT_LABEL, PROGRESS, STATUS_META } from '@/lib/order-meta'
import { cdnImage, formatMoney, splitTitle } from '@/lib/format'
import { waLink } from '@/lib/whatsapp'

export const metadata: Metadata = { title: 'Order status', robots: { index: false } }

const date = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default async function OrderPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref: rawRef } = await params
  const ref = rawRef.toUpperCase()
  const user = await requireUser(`/orders/${ref}`)

  const bundle = await getOrderBundle(ref)
  // 404 rather than 403 so refs can't be probed for existence.
  if (!bundle || (bundle.order.user_id !== user.id && user.role !== 'admin')) notFound()

  const { order, items, payments, events } = bundle
  const t = computeTotals(order, items, payments)
  const meta = STATUS_META[order.status]
  const reached = PROGRESS.indexOf(order.status)
  const closed = order.status === 'rejected' || order.status === 'cancelled'
  const history = events.filter((e) => e.kind === 'status').reverse()
  const chat = waLink(await whatsappNumber(), `Hi Kskinstudio, about my order ${ref}`)

  return (
    <div className="page-width page-width--narrow pt-6">
      <Breadcrumbs trail={[{ label: 'Home', href: '/' }, { label: 'My orders', href: '/account' }, { label: ref }]} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="t-display-3">Order {ref}</h1>
          <p className="mt-1 text-sm text-(--color-fg-muted)">Placed {date(order.created_at)}</p>
        </div>
        <StatusBadge status={order.status} customer />
      </div>

      <p className="mt-4 text-(--color-fg-muted)">{meta.blurb}</p>

      {!closed ? (
        <ol className="mt-6 grid grid-cols-5 gap-2" aria-label="Order progress">
          {PROGRESS.map((s, i) => (
            <li key={s} className="text-center">
              <div className={`h-1.5 rounded-full ${i <= reached ? 'bg-black' : 'bg-(--color-border)'}`} />
              <p className={`mt-2 text-[0.7rem] leading-tight sm:text-xs ${i <= reached ? 'font-medium' : 'text-(--color-fg-muted)'}`}>
                {STATUS_META[s].customer}
              </p>
            </li>
          ))}
        </ol>
      ) : null}

      {order.customer_note ? (
        <div className="mt-6 rounded-(--radius-block) bg-(--color-bg-secondary) p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-(--color-fg-muted)">Message from Kskinstudio</p>
          <p className="mt-1 whitespace-pre-line">{order.customer_note}</p>
        </div>
      ) : null}

      <section className="mt-8">
        <h2 className="t-h4 mb-3">Items</h2>
        <ul className="divide-y divide-(--color-border) rounded-(--radius-block) border border-(--color-border)">
          {items.map((item) => {
            const price = item.final_price ?? item.site_price
            const gone = item.availability === 'unavailable'
            return (
              <li key={item.id} className="flex gap-4 p-4">
                <span className="relative aspect-square w-16 shrink-0 overflow-hidden rounded-(--radius-card-inner) bg-(--color-bg-secondary)">
                  {item.image ? (
                    <Image src={cdnImage(item.image, 160)} alt="" fill sizes="64px" className="object-cover mix-blend-multiply" />
                  ) : null}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`font-medium leading-snug ${gone ? 'text-(--color-fg-muted) line-through' : ''}`}>
                    {splitTitle(item.title).name}
                  </p>
                  <p className="mt-0.5 text-sm text-(--color-fg-muted)">
                    {item.variant_title && item.variant_title !== 'Default Title' ? `${item.variant_title} · ` : ''}Qty {item.qty}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <AvailabilityBadge value={item.availability} />
                    {item.note ? <span className="text-xs text-(--color-fg-muted)">{item.note}</span> : null}
                  </div>
                </div>
                <div className="text-right">
                  <p className={gone ? 'text-(--color-fg-muted) line-through' : 'font-medium'}>{formatMoney(price * item.qty)}</p>
                  {item.final_price == null ? <p className="text-xs text-(--color-fg-muted)">to be confirmed</p> : null}
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="mt-8 rounded-(--radius-block) bg-(--color-bg-secondary) p-5">
        <dl className="space-y-2 text-sm">
          <Row label="Items" value={formatMoney(t.subtotal)} />
          {order.delivery_fee ? <Row label="Delivery" value={formatMoney(order.delivery_fee)} /> : null}
          {order.discount ? <Row label="Discount" value={`-${formatMoney(order.discount)}`} /> : null}
          <div className="flex justify-between border-t border-(--color-border) pt-3 text-base font-medium">
            <dt>{t.priceConfirmed ? 'Total' : 'Estimated total'}</dt>
            <dd>{formatMoney(t.total)}</dd>
          </div>
          {t.priceConfirmed ? (
            <>
              <Row label="Paid so far" value={formatMoney(t.paid)} />
              <div className="flex justify-between font-medium">
                <dt>{t.due > 0 ? 'Balance due' : t.due < 0 ? 'Credit' : 'Balance'}</dt>
                <dd>{t.due === 0 ? 'Settled' : formatMoney(Math.abs(t.due))}</dd>
              </div>
            </>
          ) : (
            <p className="pt-1 text-xs text-(--color-fg-muted)">
              Final prices are still being confirmed with you on WhatsApp.
            </p>
          )}
        </dl>
      </section>

      {payments.length ? (
        <section className="mt-8">
          <h2 className="t-h4 mb-3">Payments</h2>
          <ul className="divide-y divide-(--color-border) rounded-(--radius-block) border border-(--color-border) text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between p-3">
                <span>
                  {PAYMENT_LABEL[p.kind]}
                  <span className="text-(--color-fg-muted)">
                    {' '}· {date(p.paid_at)}{p.method ? ` · ${p.method}` : ''}
                  </span>
                </span>
                <span className="font-medium">
                  {p.kind === 'refund' ? '-' : ''}
                  {formatMoney(p.amount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {history.length ? (
        <section className="mt-8">
          <h2 className="t-h4 mb-3">Updates</h2>
          <ul className="space-y-2 text-sm">
            {history.map((e) => (
              <li key={e.id} className="flex gap-3">
                <span className="w-24 shrink-0 text-(--color-fg-muted)">{date(e.at)}</span>
                <span>{e.detail.split(' — ')[0].split(' → ').pop()}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-10">
        <a href={chat} target="_blank" rel="noreferrer noopener" className="btn btn--primary btn--lg gap-2">
          <WhatsappIcon className="h-5 w-5" />
          Message us about this order
        </a>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-(--color-fg-muted)">{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
