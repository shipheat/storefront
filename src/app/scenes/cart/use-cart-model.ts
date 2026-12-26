'use client'

/**
 * use-cart-model.ts — a cart the shopper is editing (SF Phase 2).
 *
 * The model lives in state and is **replaced by the cart each edit answers
 * with** — it is never re-derived after a `router.refresh()`, which is the
 * stale-state bug #291 fixed for the delivery column. When the server page
 * does re-render (save for later, a lapsed claim, a changed option), a new
 * `serverCart` arrives and is adopted during render, so the stale one never
 * paints.
 *
 * Each edit runs under a key — the line id, or `promoCode` — and a key that is
 * still waiting ignores the next change: a double tap on "+" must not send a
 * second quantity built on a model the first is about to replace. A refusal
 * keeps the model and records the message against the key.
 *
 * SF 4: the model is kept in `@paakd/store` rather than in this hook's state,
 * with the item count the server computed beside it, so the header's badge
 * and the mini-cart move on the same answer without re-rendering the page. A
 * page's own cart (`serverCart`) is put in the store before paint and returned
 * directly on the render that brings it, so a stale model never paints; a
 * scene without one (the product page's mini-cart) shows the store's cart, or
 * `fallback` until there is one.
 */

import type { CartModel } from '@paakd/design'
import * as React from 'react'
import {
  useStorefrontStore,
  useStorefrontStoreApi,
} from '../store/use-storefront-store'
import type { CartLineActionResult } from './line-actions'

const FAILED = 'That didn’t work. Please try again.'

export interface UseCartModel {
  cart: CartModel
  /** The keys waiting for an answer. */
  pending: string[]
  /** The last refusal, per key. */
  messages: Record<string, string>
  /**
   * Runs an edit under `key`; false when the key was already busy.
   * `accepted` is told when the server took the edit.
   */
  run: (
    _key: string,
    _edit: () => Promise<CartLineActionResult>,
    _accepted?: () => void
  ) => Promise<boolean>
  /** Puts a cart in place without an edit (an add answered with it). */
  replace: (_cart: CartModel, _itemCount: number) => void
}

const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect

export function useCartModel(
  serverCart?: CartModel,
  fallback?: CartModel
): UseCartModel {
  const api = useStorefrontStoreApi()
  const stored = useStorefrontStore(state => state.cart.model)
  const adopted = React.useRef<CartModel | undefined>(undefined)
  const fresh = serverCart !== undefined && serverCart !== adopted.current
  useIsomorphicLayoutEffect(() => {
    if (serverCart !== undefined && serverCart !== adopted.current) {
      adopted.current = serverCart
      const state = api.getState()
      state.replaceCart(serverCart, state.cart.itemCount)
    }
  }, [api, serverCart])
  const cart = ((fresh ? serverCart : stored) ??
    serverCart ??
    fallback) as CartModel
  const [pending, setPending] = React.useState<string[]>([])
  const [messages, setMessages] = React.useState<Record<string, string>>({})
  const busy = React.useRef(new Set<string>())

  const run = React.useCallback(
    async (
      key: string,
      edit: () => Promise<CartLineActionResult>,
      accepted?: () => void
    ) => {
      if (busy.current.has(key)) return false
      busy.current.add(key)
      setPending(Array.from(busy.current))
      let answer: CartLineActionResult
      try {
        answer = await edit()
      } catch {
        answer = { ok: false, message: FAILED }
      }
      busy.current.delete(key)
      setPending(Array.from(busy.current))
      if (answer.ok) {
        accepted?.()
        api.getState().replaceCart(answer.cart, answer.itemCount)
        setMessages(current => {
          const { [key]: _cleared, ...rest } = current
          return rest
        })
      } else {
        const message = answer.message || FAILED
        setMessages(current => ({ ...current, [key]: message }))
      }
      return true
    },
    [api]
  )

  const replace = React.useCallback(
    (next: CartModel, itemCount: number) =>
      api.getState().replaceCart(next, itemCount),
    [api]
  )

  return { cart, pending, messages, run, replace }
}
