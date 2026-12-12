'use client'

/**
 * use-cart-stock-hold.ts — the cart page's stock hold (B730) and its idle
 * timeout (B728).
 *
 * When the cart page opens with something in it, `hold` asks the service to
 * put every line's units aside for 30 minutes (`cart/v1 HoldCartStock`). The
 * answer is the cart with each line's stock state, and it replaces the model
 * as any edit's answer does, so a line someone else bought arrives marked.
 *
 * The page then refreshes on activity (the owner, 2026-10-21): coming back to
 * the tab or the window re-checks the cart at once, and an interaction does
 * when the last check is a minute old. An interaction after 30 minutes
 * without one is the shopper coming back to a session that timed out: the
 * holds were let go, so the page says so and checks the cart again — stock
 * and prices. So does an answer whose hold had lapsed on the server (a tab
 * that was closed). A failed check keeps the cart and reports its state.
 */

import * as React from 'react'
import type { CartLineActionResult } from './line-actions'

/** Thirty minutes without activity ends the session (the owner's rule). */
export const CART_IDLE_MS = 30 * 60 * 1000
/** An interaction re-checks the cart at most once a minute. */
const INTERACTION_REFRESH_MS = 60 * 1000
/** Coming back to the tab re-checks at most every five seconds. */
const RETURN_REFRESH_MS = 5 * 1000

type HeldCart = Extract<CartLineActionResult, { ok: true }>['cart']
type StockHoldStatus = 'idle' | 'pending' | 'complete' | 'failed'
type HoldScope = { enabled: boolean; cartId?: string }

export function useCartStockHold({
  enabled,
  cartId,
  readCartSnapshot,
  hold,
  replace,
  idleMs = CART_IDLE_MS,
}: {
  /** False for an empty cart: there is nothing to hold. */
  enabled: boolean
  /** The real scene supplies its cart identity; isolated hook callers may omit it. */
  cartId?: string
  /** Reads the live immutable model without depending on its render timing. */
  readCartSnapshot?: () => object | null | undefined
  hold: () => Promise<CartLineActionResult>
  replace: (_cart: HeldCart, _itemCount: number) => void
  /** Only a spec shortens it. */
  idleMs?: number
}): { expired: boolean; status: StockHoldStatus } {
  const [expired, setExpired] = React.useState(false)
  const [previousScope, setScope] = React.useState<HoldScope>({
    enabled,
    cartId,
  })
  let scope = previousScope
  if (previousScope.enabled !== enabled || previousScope.cartId !== cartId) {
    scope = { enabled, cartId }
    setScope(scope)
  }
  const scopeRef = React.useRef(scope)
  scopeRef.current = scope
  const [result, setResult] = React.useState<{
    scope: HoldScope
    status: StockHoldStatus
  }>(() => ({ scope, status: enabled ? 'pending' : 'idle' }))
  // A new eligible cart cannot expose the previous check before effects run.
  const status: StockHoldStatus = !enabled
    ? 'idle'
    : result.scope === scope
      ? result.status
      : 'pending'
  const snapshotReader = React.useRef(readCartSnapshot)
  snapshotReader.current = readCartSnapshot
  const generation = React.useRef(0)
  const holdRef = React.useRef(hold)
  const replaceRef = React.useRef(replace)
  holdRef.current = hold
  replaceRef.current = replace
  const lastActivity = React.useRef(0)
  const lastHold = React.useRef(0)
  const live = React.useRef(true)
  // The page asks once when it opens — not twice under React's strict mode,
  // whose development double effect would otherwise hold the cart twice.
  const opened = React.useRef<HoldScope | undefined>(undefined)

  const check = React.useCallback(() => {
    const owner = scopeRef.current
    if (!live.current || !owner.enabled) return
    opened.current = owner
    const request = ++generation.current
    const current = () =>
      live.current &&
      scopeRef.current === owner &&
      request === generation.current
    const settle = (next: StockHoldStatus) => {
      if (current()) setResult({ scope: owner, status: next })
    }
    const fail = () => settle('failed')
    settle('pending')
    lastHold.current = Date.now()
    try {
      const snapshot = snapshotReader.current?.()
      void holdRef
        .current()
        .then(answer => {
          if (!current()) return
          if (!answer.ok) {
            fail()
            return
          }
          // An edit may already have adopted a newer same-cart snapshot.
          if (snapshotReader.current?.() !== snapshot) {
            fail()
            return
          }
          replaceRef.current(answer.cart, answer.itemCount)
          // Replacement can synchronously start a newer check.
          if (!current()) return
          if ((answer.cart as { stockLapsed?: boolean }).stockLapsed) {
            setExpired(true)
          }
          settle('complete')
        })
        .catch(fail)
    } catch {
      fail()
    }
  }, [])

  React.useEffect(() => {
    live.current = true
    if (!enabled) {
      generation.current += 1
      opened.current = undefined
      return () => {
        live.current = false
      }
    }
    lastActivity.current = Date.now()
    if (opened.current !== scope) check()

    const activity = (minGap: number) => {
      const now = Date.now()
      const idle = now - lastActivity.current >= idleMs
      lastActivity.current = now
      if (idle) {
        setExpired(true)
        check()
        return
      }
      if (now - lastHold.current >= minGap) check()
    }
    const interact = () => activity(INTERACTION_REFRESH_MS)
    const back = () => activity(RETURN_REFRESH_MS)
    const visible = () => {
      if (document.visibilityState === 'visible') back()
    }
    window.addEventListener('pointerdown', interact)
    window.addEventListener('keydown', interact)
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', visible)
    return () => {
      live.current = false
      window.removeEventListener('pointerdown', interact)
      window.removeEventListener('keydown', interact)
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [enabled, scope, idleMs, check])

  return { expired, status }
}
