'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { useStorefrontStore } from '../store/use-storefront-store'
import { moveSavedToCart, removeSaved } from './actions'

const NEEDS_OPTION = 'Choose an option on the product page first.'
const FAILED = 'That didn’t work. Please try again.'

/**
 * The saved items' two actions, shared by `/wishlist` and the cart's
 * saved-for-later section (DS 15): one item busy at a time, the answer's
 * message kept for the page to announce, and `router.refresh()` on success so
 * the server's list — and the cart — are what the shopper sees next.
 *
 * SF 4: the answer's count goes to the header's badge through `@paakd/store`.
 * The refresh stays: the list and the cart are server-rendered props, and no
 * answer carries the cart (sf-phase-4-client-state design §0 D3, U3).
 */
export function useSavedItems(initialMessage?: string) {
  const router = useRouter()
  const [busyId, setBusyId] = useState<string>()
  const [message, setMessage] = useState(initialMessage)
  const setWishlistCount = useStorefrontStore(state => state.setWishlistCount)

  const run =
    (call: typeof moveSavedToCart) =>
    async (id: string): Promise<void> => {
      setBusyId(id)
      setMessage(undefined)
      try {
        const answer = await call(id)
        if (answer.ok) {
          setWishlistCount(answer.count)
          router.refresh()
        } else {
          setMessage(answer.needsOption ? NEEDS_OPTION : answer.message)
        }
      } catch {
        // The action never throws; the request carrying it can.
        setMessage(FAILED)
      } finally {
        setBusyId(undefined)
      }
    }

  return {
    busyId,
    message,
    onMoveToCart: run(moveSavedToCart),
    onRemove: run(removeSaved),
  }
}
