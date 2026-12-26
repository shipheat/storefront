'use server'

/**
 * add-to-cart.ts — the product scene's cart call (DS Phase 10, task 04).
 *
 * This used to only acknowledge the request: the comment here said `cart/v1`
 * had no client and the storefront held no cart id. The client was generated
 * all along — it was simply missing from `@paakd/api`'s barrel — and
 * `@paakd/actions`' `addToCart` now resolves a region, a sales channel and a
 * currency, creates a cart and remembers it.
 *
 * SF 2: the answer carries the cart the service holds after the add, mapped
 * into the design system's `CartModel` here on the server, and the mini-cart
 * renders that — the service's lines and totals (Baymard C25), not lines
 * composed from the product model.
 */

import { addToCart as addLine, cartItemCount } from '@paakd/actions'
import type { CartModel } from '@paakd/design'
import { toCartModel, type WireCart } from '../cart/adapters'
import type { RankingAttribution } from '../ranking/ranking-events'
import { scheduleConfirmedRankingAdd } from '../ranking/ranking-cart-attribution'
import { requestLang } from '../../lib/request-lang'

/** What the buy box asks for: a variant and how many of it. */
export interface AddToCartInput {
  variantId: string
  quantity: number
  /** Set when a raffle winner is adding the unit they won. */
  hypeClaimToken?: string
  /** B592: the click's own command id, the same when its request is sent
   * again, so the cart replays the add instead of adding it twice. */
  commandId?: string
  rankingAttribution?: RankingAttribution
}

export type AddToCartResult =
  | {
      ok: true
      variantId: string
      quantity: number
      cartId: string
      /** The whole cart after the add. */
      cart: CartModel
      /** The items the header counts, computed on the server (SF 4). */
      itemCount: number
    }
  | { ok: false; message: string }

export async function addToCart(
  request: AddToCartInput
): Promise<AddToCartResult> {
  const result = await addLine({
    variantId: request.variantId,
    quantity: request.quantity,
    ...(request.hypeClaimToken
      ? { hypeClaimToken: request.hypeClaimToken }
      : {}),
    ...(request.commandId ? { commandId: request.commandId } : {}),
  })

  if (!result.ok) return { ok: false, message: result.message }
  let cart: CartModel
  try {
    cart = toCartModel(result.cart as WireCart, await requestLang())
  } catch {
    return { ok: false, message: 'The cart could not be read after the add.' }
  }
  scheduleConfirmedRankingAdd(
    request.rankingAttribution,
    request.variantId,
    cart.lines
  )
  return {
    ok: true,
    variantId: request.variantId,
    quantity: request.quantity,
    cartId: result.cartId,
    cart,
    itemCount: cartItemCount(result.cart),
  }
}
