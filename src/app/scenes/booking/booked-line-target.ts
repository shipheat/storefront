import { productHref } from '../../lib/product-href'
import type { CartLineModel } from '@paakd/design'
import type { Route } from 'next'

/**
 * booked-line-target.ts — the booked line a shopper is sent back to, and
 * where they pick another time for it (SF Phase 6, task 6). Pure.
 *
 * The checkout refuses a cart whose booking hold ran out
 * (`ReasonBookingExpired`, Phase 44, subject = the line). Only a new time can
 * fix it, and only for that one service, so the checkout sends the shopper to
 * `/cart?bookingHold=<line>`: the cart flags that line — the rest of the bag
 * is untouched — and the line links to its product's slot picker with
 * `?rebook=<line>`, which the booking flow can read to say which line it is
 * replacing.
 */

/** The cart page's query parameter naming the lapsed line. */
export const BOOKING_HOLD_PARAM = 'bookingHold'

/** The product page's query parameter naming the line being rebooked. */
export const REBOOK_PARAM = 'rebook'

/**
 * Which booked line the cart flags as lapsed: the one the checkout named, or
 * — for an id this cart spells differently — the first booked line whose hold
 * has already run out at `now`. Nothing when nobody asked.
 */
export function bookingHoldTarget(
  lines: Pick<CartLineModel, 'id' | 'booking'>[],
  requested: string | undefined,
  now: number
): string | undefined {
  if (!requested) return undefined
  const named = lines.find(line => line.booking && line.id === requested)
  if (named) return named.id
  return lines.find(line => {
    const hold = line.booking?.holdExpiresAt
    return hold !== undefined && Date.parse(hold) <= now
  })?.id
}

/**
 * The first booked line of a `cart/v1` cart whose hold has already run out at
 * `now` — the checkout sends the shopper back to it before any step, rather
 * than let the order be refused after they have paid.
 */
export function lineWithLapsedHold(
  cart: {
    items?: {
      id?: string
      booking?: { holdExpiresAt?: { seconds?: bigint | number } }
    }[]
  },
  now: number
): string | undefined {
  const line = (cart.items ?? []).find(item => {
    const seconds = item.booking?.holdExpiresAt?.seconds
    return seconds !== undefined && Number(seconds) * 1000 <= now
  })
  return line?.id || undefined
}

/** `/cart?bookingHold=<line>` — where a lapsed hold at "Place order" goes. */
export const lapsedHoldCartPath = (locale: string, lineId: string): Route =>
  `/${locale}/cart?${BOOKING_HOLD_PARAM}=${encodeURIComponent(lineId)}` as Route

/** The product's slot picker, told which line it is replacing. */
export const rebookPath = (
  locale: string,
  productId: string,
  lineId: string,
  slug?: string
): string =>
  `${productHref(locale, productId, undefined, slug)}?${REBOOK_PARAM}=${encodeURIComponent(lineId)}`
