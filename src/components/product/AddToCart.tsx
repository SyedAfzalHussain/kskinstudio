'use client'

import { useState } from 'react'
import { useCart } from '@/lib/cart'
import { useEnquiry } from '@/components/enquiry/EnquiryProvider'
import { WhatsappIcon } from '@/components/ui/icons'
import { useVariant } from '@/lib/use-variant'
import { formatMoney, discountPercent } from '@/lib/format'
import VariantPicker from './VariantPicker'
import QuantityStepper from './QuantityStepper'
import type { Product } from '@/lib/types'

export default function AddToCart({
  product,
  showQuantity = true,
  onAdded,
}: {
  product: Product
  showQuantity?: boolean
  onAdded?: () => void
}) {
  const { addLine } = useCart()
  const { start } = useEnquiry()
  const { selected, selectOption, variant, isValueAvailable } = useVariant(product)
  const [quantity, setQuantity] = useState(1)

  const price = variant?.price ?? Math.min(...product.variants.map((v) => v.price))
  const compareAt = variant?.compareAtPrice ?? null
  const off = discountPercent(price, compareAt)
  const unavailable = !variant

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`t-h3 ${off ? 'text-(--color-primary)' : ''}`}>{formatMoney(price)}</span>
        {compareAt && compareAt > price ? (
          <>
            <span className="text-lg text-(--color-fg-muted) line-through">
              {formatMoney(compareAt)}
            </span>
            <span className="badge" style={{ background: 'var(--color-badge-sale)' }}>
              -{off}%
            </span>
          </>
        ) : null}
      </div>

      <VariantPicker
        product={product}
        selected={selected}
        onSelect={selectOption}
        isValueAvailable={isValueAvailable}
      />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          {showQuantity ? <QuantityStepper value={quantity} onChange={setQuantity} /> : null}
          <button
            type="button"
            disabled={unavailable}
            onClick={() => {
              if (!variant) return
              start([{ handle: product.handle, variantId: variant.id, quantity }], onAdded)
            }}
            className="btn btn--primary btn--lg flex-1 gap-2"
          >
            <WhatsappIcon className="h-5 w-5" />
            Enquire on WhatsApp
          </button>
        </div>
        <button
          type="button"
          disabled={unavailable}
          onClick={() => {
            if (!variant) return
            addLine({ variantId: variant.id, productHandle: product.handle, quantity })
            onAdded?.()
          }}
          className="btn btn--outline btn--full"
        >
          Add to enquiry list
        </button>
      </div>

      <p className="text-sm text-(--color-fg-muted)">
        {variant?.available
          ? 'Final price and delivery are confirmed with you on WhatsApp.'
          : "We'll order this in for you — price and timing are confirmed on WhatsApp."}
      </p>
    </div>
  )
}
