'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import EnquiryModal from './EnquiryModal'

export type EnquiryLine = { handle: string; variantId: number; quantity: number }

type Ctx = {
  /** Opens the details step; `onDone` runs after a successful hand-off (e.g. clear the list). */
  start: (lines: EnquiryLine[], onDone?: () => void) => void
}

const EnquiryContext = createContext<Ctx | null>(null)

export function EnquiryProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<EnquiryLine[] | null>(null)
  const [onDone, setOnDone] = useState<(() => void) | undefined>()

  const start = useCallback((next: EnquiryLine[], done?: () => void) => {
    setLines(next)
    setOnDone(() => done)
  }, [])

  const value = useMemo(() => ({ start }), [start])

  return (
    <EnquiryContext.Provider value={value}>
      {children}
      {lines ? (
        <EnquiryModal
          lines={lines}
          onClose={() => setLines(null)}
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
