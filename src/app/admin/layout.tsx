import type { Metadata } from 'next'
import Link from 'next/link'
import { logout } from '@/app/actions/auth'
import { requireAdmin } from '@/lib/server/auth'

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s – Admin' },
  robots: { index: false, follow: false },
}

const NAV = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/orders', label: 'Orders' },
  { href: '/admin/finance', label: 'Finance' },
  { href: '/admin/settings', label: 'Settings' },
]

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin()

  return (
    <div className="min-h-screen bg-(--color-bg-secondary)">
      <header className="border-b border-(--color-border) bg-(--color-bg)">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3">
          <Link href="/admin" className="font-medium tracking-tight">
            Kskinstudio <span className="text-(--color-fg-muted)">Admin</span>
          </Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-full px-3 py-1.5 hover:bg-(--color-bg-secondary)">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <Link href="/" className="text-(--color-fg-muted) hover:text-(--color-fg)">
              View shop
            </Link>
            <span className="hidden text-(--color-fg-muted) sm:inline">{user.email}</span>
            <form action={logout}>
              <button className="btn btn--outline btn--sm">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-8">{children}</div>
    </div>
  )
}
