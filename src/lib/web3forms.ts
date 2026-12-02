/**
 * Emails the shop owner through Web3Forms. Its free plan only accepts calls
 * from the browser (server calls are blocked), and the access key is public by
 * design — it can only send to the inbox it was created for.
 * Best-effort: never blocks or fails the enquiry.
 */
export function notifyOwner(subject: string, fields: Record<string, string>): void {
  const key = process.env.NEXT_PUBLIC_WEB3FORMS_KEY
  if (!key) return
  fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ access_key: key, subject, from_name: 'Kskinstudio website', ...fields }),
  }).catch(() => {
    /* the enquiry is already saved; the email is only a heads-up */
  })
}
