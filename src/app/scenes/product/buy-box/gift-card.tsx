import type { AddToCartRequest, ProductDetailModel } from '@paakd/design'
import {
  giftCardFailureMessage,
  giftCardNotADenomination,
} from '../../cart/gift-card-labels'
import { rankingAttributionFor } from '../../ranking/ranking-grid-events'
import { addGiftCard } from './add-gift-card'
import type { BuyBoxAddResult, BuyBoxContext, BuyBoxSlots } from './slots'

/**
 * SF 6 — a gift card's buy box. The design system swaps the cart row for
 * `GiftCardProductForm` when the model carries `giftCard` options (the
 * adapter sets them from the variants' prices), and the form calls
 * `onAddToCart` with the amount and the recipient. A gift card added without
 * a recipient is one the checkout refuses, so this never lends the form
 * `context.addToCart` (which drops the recipient).
 *
 * Task 4: the amount names the variant — a gift card's variant is its
 * denomination — and `addGiftCard` adds the line and saves its recipient in
 * one server action, taking the line out again if the recipient is refused.
 * An "other amount" that is none of the denominations is refused here: the
 * backend has no open amount (`evidence/04-denominations.txt`).
 */
export function giftCardBuyBox(context: BuyBoxContext): BuyBoxSlots {
  return {
    onAddToCart: (request: AddToCartRequest) => {
      const variant = denominationOf(context.model, request.amountMinor)
      const recipient = request.giftRecipient
      if (!variant || !recipient) {
        context.runAdd(() =>
          Promise.resolve({
            ok: false,
            message: giftCardNotADenomination(context.t),
          })
        )
        return
      }
      const rankingAttribution = rankingAttributionFor(context.model.id)
      context.runAdd(async (): Promise<BuyBoxAddResult> => {
        const result = await addGiftCard({
          variantId: variant.id,
          quantity: request.quantity,
          ...(rankingAttribution ? { rankingAttribution } : {}),
          recipient: {
            email: recipient.email,
            ...(recipient.name ? { name: recipient.name } : {}),
            ...(recipient.message ? { message: recipient.message } : {}),
            // The form's date input: a calendar day, `YYYY-MM-DD`.
            ...(recipient.deliverAt ? { deliverOn: recipient.deliverAt } : {}),
          },
        })
        return result.ok
          ? result
          : {
              ok: false,
              message:
                result.reason === 'kind_not_sellable'
                  ? context.t('giftCard.failed.kind_not_sellable')
                  : giftCardFailureMessage(context.t, result.reason),
            }
      })
    },
  }
}

/** The variant a gift card sells at this amount, if any. */
function denominationOf(
  model: ProductDetailModel,
  amountMinor: number | undefined
) {
  if (amountMinor === undefined) return undefined
  return model.variants.find(
    variant =>
      variant.price.amountMinor === amountMinor &&
      variant.price.currency === model.giftCard?.currency
  )
}
