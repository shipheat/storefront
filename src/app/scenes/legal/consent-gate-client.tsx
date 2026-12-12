'use client'

import { acceptDocuments } from '@paakd/actions'
import { ConsentGate, type ConsentRequestModel } from '@paakd/design'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'

export interface ConsentGateClientProps {
  request: ConsentRequestModel
  children: ReactNode
}

/** Shown when the action came back failed with no reason of its own. */
const ACCEPT_FAILED = 'We could not record that. Please try again.'

/**
 * The client half of `ConsentGateScene`.
 *
 * It exists as its own file only because the boundary needs one: the scene
 * that fetches the request is a Server Component, `ConsentGate` takes an
 * `onAccept` callback, and a closure cannot be serialised across that line.
 *
 * The gate holds no accepted state of its own, so the dialog closes because
 * `router.refresh()` brought back a request that says the document is
 * accepted — not because a boolean here says the click happened. The two
 * answers differ exactly when the write failed, which is the case that must
 * not close the dialog.
 *
 * And a failure that is not shown is a failure the shopper cannot act on: the
 * refresh is skipped, the dialog stays open, and it says why. `busy` covers
 * the round trip, so the Accept button cannot send a second acceptance of the
 * same document while the first is still in flight.
 */
export function ConsentGateClient({
  request,
  children,
}: ConsentGateClientProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)

  const onAccept = async (items: { id: string; version: string }[]) => {
    if (busy) return
    setBusy(true)
    setError(undefined)
    const recorded = await acceptDocuments(items, 'account')
    setBusy(false)
    if (recorded.status === 'failed') {
      setError(recorded.reason || ACCEPT_FAILED)
      return
    }
    router.refresh()
  }

  return (
    <ConsentGate
      request={request}
      onAccept={items => void onAccept(items)}
      busy={busy}
      {...(error ? { error } : {})}
    >
      {children}
    </ConsentGate>
  )
}
