import type { CartLineModel } from '@paakd/design'

/**
 * gift-recipient-target.ts — the gift-card line a shopper is sent back to
 * (SF Phase 6, task 4). Pure.
 *
 * The checkout refuses a gift-card line with no recipient
 * (`ReasonGiftRecipientRequired`, subject = the line). The storefront does not
 * wait for that refusal at payment: the checkout page sends such a cart to
 * `/cart?giftRecipient=<line>` before any step renders, and the cart opens
 * that line's recipient field. A refusal at completion (the recipient went
 * between the page and the order) is sent to the same place.
 */

/** The cart page's query parameter naming the line to fix. */
export const GIFT_RECIPIENT_PARAM = 'giftRecipient'

interface WireLine {
  id?: string
  kind?: string
  isGiftCard?: boolean
  giftRecipient?: { email?: string }
}

/** The first gift-card line with nobody to send it to, on a `cart/v1` cart. */
export function lineMissingGiftRecipient(cart: {
  items?: WireLine[]
}): string | undefined {
  const line = (cart.items ?? []).find(
    item =>
      (item.isGiftCard === true || item.kind === 'gift_card') &&
      !item.giftRecipient?.email
  )
  return line?.id || undefined
}

/**
 * Which line's recipient field the cart opens: the one the checkout named, or
 * — for an id this cart does not spell the same way — the first gift card
 * that still has no recipient. Nothing when nobody asked.
 */
export function giftRecipientTarget(
  lines: Pick<CartLineModel, 'id' | 'kind' | 'giftRecipient'>[],
  requested: string | undefined
): string | undefined {
  if (!requested) return undefined
  const named = lines.find(
    line => line.kind === 'gift_card' && line.id === requested
  )
  if (named) return named.id
  return lines.find(line => line.kind === 'gift_card' && !line.giftRecipient)
    ?.id
}
