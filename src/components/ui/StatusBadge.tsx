import { AVAILABILITY_META, STATUS_META, type Availability, type OrderStatus, type Tone } from '@/lib/order-meta'

const TONES: Record<Tone, string> = {
  neutral: 'bg-neutral-100 text-neutral-700',
  info: 'bg-blue-50 text-blue-700',
  success: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-800',
  danger: 'bg-red-50 text-red-700',
}

function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex h-fit shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  )
}

export function StatusBadge({ status, customer = false }: { status: OrderStatus; customer?: boolean }) {
  const meta = STATUS_META[status]
  return <Pill tone={meta.tone}>{customer ? meta.customer : meta.label}</Pill>
}

export function AvailabilityBadge({ value }: { value: Availability }) {
  const meta = AVAILABILITY_META[value]
  return <Pill tone={meta.tone}>{meta.label}</Pill>
}
