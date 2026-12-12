'use server'

/**
 * claim-offer.ts — the raffle claim's cart call (DS Phase 10, task 04).
 *
 * `hype/v1`'s `ClaimRaffleOffer` adds the won unit to a cart, so it needs one.
 * Until this task the storefront held no cart at all and this seam refused
 * every claim with a message; `currentCart` now creates one on demand, so the
 * claim goes through.
 *
 * The cart is resolved here rather than passed in: a shopper arriving from the
 * email has usually never had a cart, and asking the page to produce one before
 * it can render the claim button would put a cart-creation failure in front of
 * the win itself.
 */

import { claimRaffleOffer, currentCart } from '@paakd/actions'

/**
 * The win being claimed: the email's token, or the event a signed-in winner
 * was linked here by from the product page (B304).
 */
export type ClaimOfferInput = ({ token: string } | { eventId: string }) & {
  /** Overrides the shopper's own cart. Only a test passes this. */
  cartId?: string
}

export type ClaimOfferResult =
  | { ok: true; lineItemId: string; claimExpiresAt: string }
  | { ok: false; message: string }

/** Claims a win into the shopper's cart, creating the cart if they have none. */
export async function claimOffer(
  input: ClaimOfferInput
): Promise<ClaimOfferResult> {
  let cartId = input.cartId
  let owned = false

  if (!cartId) {
    const cart = await currentCart()
    if (!cart.ok) {
      // The win is still theirs — the offer holds until it expires — so the
      // message says what failed rather than implying the claim was refused.
      return { ok: false, message: cart.message }
    }
    cartId = cart.cartId
    // B573: a signed-in shopper's cart is theirs, and the claim must say so.
    owned = Boolean((cart.cart as { customerId?: string }).customerId)
  }

  const result = await claimRaffleOffer({
    ...('token' in input ? { token: input.token } : { eventId: input.eventId }),
    cartId,
    ...(owned ? { owned } : {}),
  })

  return result.status === 'success'
    ? {
        ok: true,
        lineItemId: result.value.lineItemId,
        claimExpiresAt: result.value.claimExpiresAt,
      }
    : { ok: false, message: result.reason }
}
