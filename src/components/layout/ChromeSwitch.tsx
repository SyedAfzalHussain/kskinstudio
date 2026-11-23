'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'

/** The admin area is a tool, not the shop — drop the storefront header/footer/popups there. */
export default function ChromeSwitch({
  header,
  footer,
  overlays,
  children,
}: {
  header: ReactNode
  footer: ReactNode
  overlays: ReactNode
  children: ReactNode
}) {
  const pathname = usePathname()
  if (pathname.startsWith('/admin')) return <main id="MainContent">{children}</main>

  return (
    <>
      {header}
      <main id="MainContent">{children}</main>
      {footer}
      {overlays}
    </>
  )
}
