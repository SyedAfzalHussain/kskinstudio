'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { whoami } from '@/app/actions/auth'
import { submitEnquiry } from '@/app/actions/enquiry'
import EnquiryModal, { forgetCustomer, notifyEnquiry, savedPhone, type QuickState } from './EnquiryModal'

export type EnquiryLine = { handle: string; variantId: number; quantity: number }

type Me = { name: string; email: string }

type Ctx = {
  /** Opens the details step; `onDone` runs after a successful hand-off (e.g. clear the list). */
  start: (lines: EnquiryLine[], onDone?: () => void) => void
}

const EnquiryContext = createContext<Ctx | null>(null)

export function EnquiryProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<EnquiryLine[] | null>(null)
  const [onDone, setOnDone] = useState<(() => void) | undefined>()
  const [me, setMe] = useState<Me | null>(null)
  const [quick, setQuick] = useState<QuickState | null>(null)
  const wasSignedIn = useRef(false)
  const pathname = usePathname()

  // Sign-in and sign-out both navigate, so re-check on every route change.
  useEffect(() => {
    let live = true
    whoami()
      .then((user) => {
        if (!live) return
        // Signed out: drop the saved details so the next person on this device doesn't send as them.
        if (wasSignedIn.current && !user) forgetCustomer()
        wasSignedIn.current = Boolean(user)
        setMe(user)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [pathname])

  const start = useCallback(
    (next: EnquiryLine[], done?: () => void) => {
      setLines(next)
      setOnDone(() => done)
      if (!me) {
        setQuick(null)
        return
      }

      // Signed in: nothing to ask, so save and hand off straight away. Open the tab
      // inside the click so popup blockers allow it, then point it at WhatsApp.
      const tab = window.open('', '_blank')
      setQuick({ pending: true })
      const phone = savedPhone(me.email)
      submitEnquiry({ items: next, name: me.name, email: me.email, phone })
        .then((res) => {
          if (res.ok) {
            if (tab) tab.location.href = res.waUrl
            else window.location.href = res.waUrl
            setQuick({ result: { ref: res.ref, waUrl: res.waUrl } })
            notifyEnquiry(res.ref, res.name, res.email, phone, next)
            done?.()
            return
          }
          tab?.close()
          if (res.needDetails) {
            // Session ran out since the last check — fall back to the guest form.
            setMe(null)
            setQuick(null)
          } else {
            setQuick({ error: res.error })
          }
        })
        .catch(() => {
          tab?.close()
          setQuick({ error: 'Something went wrong. Please try again.' })
        })
    },
    [me],
  )

  const value = useMemo(() => ({ start }), [start])

  return (
    <EnquiryContext.Provider value={value}>
      {children}
      {lines ? (
        <EnquiryModal
          lines={lines}
          signedInAs={me?.email ?? null}
          quick={quick}
          onClose={() => {
            setLines(null)
            setQuick(null)
          }}
          onDone={() => {
            onDone?.()
          }}
        />
      ) : null}
    </EnquiryContext.Provider>
  )
}

export function useEnquiry(): Ctx {
  const ctx = useContext(EnquiryContext)
  if (!ctx) throw new Error('useEnquiry must be used inside <EnquiryProvider>')
  return ctx
}
