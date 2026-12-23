'use server'

/**
 * add-gift-card.ts — the gift-card buy box's cart call (SF Phase 6, task 4).
 *
 * `@paakd/actions`' `addGiftCardToCart` adds the line and sets its recipient,
 * or adds nothing; this maps the cart it answers with into the design
 * system's `CartModel` on the server, the way `../add-to-cart.ts` does for
 * the plain add, so the mini-cart shows the service's lines and totals.
 * Never throws.
 */

import {
  addGiftCardToCart,
  cartItemCount,
  type GiftCardFailureReason,
  type GiftCardRecipientInput,
} from '@paakd/actions'
import type { CartModel } from '@paakd/design'
import { toCartModel, type WireCart } from '../../cart/adapters'
import type { RankingAttribution } from '../../ranking/ranking-events'
import { scheduleConfirmedRankingAdd } from '../../ranking/ranking-cart-attribution'
import { requestLang } from '../../../lib/request-lang'
import { giftCardPurchase } from '../../../lib/flags'

export interface AddGiftCardInput {
  variantId: string
  quantity: number
  rankingAttribution?: RankingAttribution
  recipient: GiftCardRecipientInput
}

export type AddGiftCardResult =
  | { ok: true; cart: CartModel; itemCount: number }
  | {
      ok: false
      reason: GiftCardFailureReason | 'kind_not_sellable'
      message: string
    }

export async function addGiftCard(
  input: AddGiftCardInput
): Promise<AddGiftCardResult> {
  try {
    if (!(await giftCardPurchase())) {
      return {
        ok: false,
        reason: 'kind_not_sellable',
        message: 'Gift cards are not available right now.',
      }
    }
    const result = await addGiftCardToCart({
      variantId: input.variantId,
      quantity: input.quantity,
      recipient: input.recipient,
    })
    if (!result.ok) {
      return { ok: false, reason: result.reason, message: result.message }
    }
    const cart = toCartModel(result.cart as WireCart, await requestLang())
    scheduleConfirmedRankingAdd(
      input.rankingAttribution,
      input.variantId,
      cart.lines
    )
    return {
      ok: true,
      cart,
      itemCount: cartItemCount(result.cart),
    }
  } catch {
    return {
      ok: false,
      reason: 'unreachable',
      message: 'The cart could not be reached. Please try again.',
    }
  }
}
