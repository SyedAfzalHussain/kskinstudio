/** Shared (client + server) vocabulary for orders. */

export const STATUSES = [
  'enquiry',
  'confirmed',
  'ordered_abroad',
  'arrived',
  'delivered',
  'rejected',
  'cancelled',
] as const
export type OrderStatus = (typeof STATUSES)[number]

export type Tone = 'neutral' | 'info' | 'success' | 'warn' | 'danger'

export const STATUS_META: Record<
  OrderStatus,
  { label: string; customer: string; blurb: string; tone: Tone }
> = {
  enquiry: {
    label: 'Enquiry',
    customer: 'Enquiry received',
    blurb: 'We have your enquiry and will confirm price and availability on WhatsApp.',
    tone: 'warn',
  },
  confirmed: {
    label: 'Confirmed',
    customer: 'Order confirmed',
    blurb: 'Your order is confirmed. See the final price and payment details below.',
    tone: 'info',
  },
  ordered_abroad: {
    label: 'Ordered abroad',
    customer: 'Being sourced',
    blurb: 'We have placed your order with the supplier abroad.',
    tone: 'info',
  },
  arrived: {
    label: 'Arrived',
    customer: 'Arrived — preparing delivery',
    blurb: 'Your products have arrived and are being prepared for delivery.',
    tone: 'info',
  },
  delivered: {
    label: 'Delivered',
    customer: 'Delivered',
    blurb: 'Your order has been delivered. Thank you!',
    tone: 'success',
  },
  rejected: {
    label: 'Rejected',
    customer: 'Not available',
    blurb: "Sorry — we couldn't fulfil this enquiry.",
    tone: 'danger',
  },
  cancelled: {
    label: 'Cancelled',
    customer: 'Cancelled',
    blurb: 'This order was cancelled.',
    tone: 'neutral',
  },
}

/** Statuses that count as real sales for finance. */
export const SALE_STATUSES: OrderStatus[] = ['confirmed', 'ordered_abroad', 'arrived', 'delivered']

/** Where the customer-facing progress bar runs. */
export const PROGRESS: OrderStatus[] = ['enquiry', 'confirmed', 'ordered_abroad', 'arrived', 'delivered']

export const AVAILABILITY = ['unknown', 'in_stock', 'order_on_request', 'unavailable'] as const
export type Availability = (typeof AVAILABILITY)[number]

export const AVAILABILITY_META: Record<Availability, { label: string; tone: Tone }> = {
  unknown: { label: 'To be confirmed', tone: 'neutral' },
  in_stock: { label: 'In stock', tone: 'success' },
  order_on_request: { label: 'Order on request', tone: 'warn' },
  unavailable: { label: 'Unavailable', tone: 'danger' },
}

export const PAYMENT_KINDS = ['advance', 'balance', 'refund'] as const
export type PaymentKind = (typeof PAYMENT_KINDS)[number]

export const PAYMENT_LABEL: Record<PaymentKind, string> = {
  advance: 'Advance',
  balance: 'Balance',
  refund: 'Refund',
}

export function isStatus(v: unknown): v is OrderStatus {
  return typeof v === 'string' && (STATUSES as readonly string[]).includes(v)
}
export function isAvailability(v: unknown): v is Availability {
  return typeof v === 'string' && (AVAILABILITY as readonly string[]).includes(v)
}
export function isPaymentKind(v: unknown): v is PaymentKind {
  return typeof v === 'string' && (PAYMENT_KINDS as readonly string[]).includes(v)
}
