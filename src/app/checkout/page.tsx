import { redirect } from 'next/navigation'

/** Orders are confirmed on WhatsApp now; old checkout links land on the enquiry list. */
export default function CheckoutPage() {
  redirect('/cart')
}
