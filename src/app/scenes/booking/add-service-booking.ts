'use server'

/**
 * add-service-booking.ts — a service page's add (SF 6 task 5).
 *
 * `@paakd/actions`' `addBookingToCart` puts the option's variant in the cart
 * with its `BookingRequest`; the answer carries the `cart/v1` cart after the
 * add, which is mapped into the design system's `CartModel` here on the
 * server, as `scenes/product/add-to-cart.ts` does for a plain add — the page
 * then hands it to the mini-cart and the header's count the same way.
 *
 * Refusals pass through untouched: `slot_gone` makes the flow reload the day,
 * `refused` carries the server's own sentence.
 *
 * SF 6 task 8 (D29): a page opened with `?rebook=<line>` passes
 * `replacesLineItemId`; the add then goes through `rebookBooking`, which
 * holds the new time and takes the lapsed line out, so the rest of the
 * basket stays as it was.
 */

import {
  addBookingToCart,
  rebookBooking,
  type AddBookingToCartInput,
  type BookedLineView,
} from '@paakd/actions'
import { accountBookings } from '@app/lib/flags'
import type { CartModel } from '@paakd/design'
import { toCartModel, type WireCart } from '../cart/adapters'
import type { RankingAttribution } from '../ranking/ranking-events'
import { scheduleConfirmedRankingAdd } from '../ranking/ranking-cart-attribution'
import { requestLang } from '../../lib/request-lang'

export type AddServiceBookingResult =
  | {
      ok: true
      /** The whole cart after the add, as the mini-cart renders it. */
      cart: CartModel
      /** The items the header counts. */
      itemCount: number
      /** The booked line; null if the answer did not show it. */
      line: BookedLineView | null
      /**
       * The line's quantity in the cart: party × occurrences for a series
       * (`BookingRequest.recurrence`), 0 when the line was not found.
       */
      quantity: number
      /** A rebook took the lapsed line out (absent for a plain add). */
      replaced?: boolean
    }
  | {
      ok: false
      reason: 'slot_gone' | 'refused' | 'invalid' | 'failed'
      message?: string
    }

export interface AddServiceBookingInput extends AddBookingToCartInput {
  rankingAttribution?: RankingAttribution
  /** The booked line whose hold lapsed, which this time replaces. */
  replacesLineItemId?: string
}

export async function addServiceBooking({
  replacesLineItemId,
  rankingAttribution,
  ...input
}: AddServiceBookingInput): Promise<AddServiceBookingResult> {
  try {
    if (!(await accountBookings())) return { ok: false, reason: 'failed' }
    const result = replacesLineItemId
      ? await rebookBooking({ ...input, lineItemId: replacesLineItemId })
      : await addBookingToCart(input)
    if (!result.ok) return result
    const wire = result.cart as WireCart
    const cart = toCartModel(wire, await requestLang())
    const quantity = result.line
      ? (wire.items?.find(item => item.id === result.line?.lineItemId)
          ?.quantity ?? 0)
      : 0
    if (!replacesLineItemId && rankingAttribution && result.line) {
      const bookedLine = cart.lines.find(
        line => line.id === result.line?.lineItemId
      )
      if (bookedLine)
        scheduleConfirmedRankingAdd(rankingAttribution, input.variantId, [
          bookedLine,
        ])
    }
    return {
      ok: true,
      cart,
      itemCount: result.itemCount,
      line: result.line,
      quantity,
      ...(replacesLineItemId
        ? { replaced: (result as { replaced?: boolean }).replaced === true }
        : {}),
    }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}
