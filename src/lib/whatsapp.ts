import { splitTitle, formatMoney } from './format'

type Line = { title: string; variantTitle: string; qty: number; price: number }

/** Pre-filled first message: items, estimate, and the ref the admin searches by. */
export function enquiryMessage(args: { ref: string; lines: Line[]; estimate: number; trackUrl: string }): string {
  const rows = args.lines.map((l, i) => {
    const variant = l.variantTitle && l.variantTitle !== 'Default Title' ? ` (${l.variantTitle})` : ''
    return `${i + 1}. ${splitTitle(l.title).name}${variant} × ${l.qty} — ${formatMoney(l.price * l.qty)}`
  })
  return [
    "Hi Kskinstudio 👋 I'd like to order:",
    '',
    ...rows,
    '',
    `Estimated total: ${formatMoney(args.estimate)} (please confirm final price & availability)`,
    '',
    `Ref: ${args.ref}`,
    `Track: ${args.trackUrl}`,
  ].join('\n')
}

export function waLink(number: string, text: string): string {
  const base = number ? `https://wa.me/${number}` : 'https://wa.me/'
  return `${base}?text=${encodeURIComponent(text)}`
}
