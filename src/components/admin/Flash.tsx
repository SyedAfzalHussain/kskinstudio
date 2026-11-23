export default function Flash({ msg, error }: { msg?: string; error?: boolean }) {
  if (!msg) return null
  return (
    <p
      role="status"
      className={`mb-6 rounded-lg px-4 py-3 text-sm ${error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}
    >
      {msg}
    </p>
  )
}
