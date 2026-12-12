import { getShopTimezone } from '@paakd/actions'
import { cache } from 'react'

/**
 * shop-zone.ts — the shop's own zone, the one source every storefront time not
 * tied to a place is read in (B487): an order placed, a payment, a review, a
 * case's history, a blog date. A carrier scan keeps its own zone (B480), a
 * booking its venue's and a pickup its store's; a delivery estimate is a day
 * (B481) and goes through no zone at all.
 *
 * The root layout reads it once per request and hands it to `ZoneProvider`,
 * where `<DateTime>` and `useShopZone()` find it, and seeds the same value into
 * the browser's store (`shop.timeZone`): a server render and the browser's
 * hydration read one zone and agree.
 *
 * B498: it is the store's own zone (`stores/v1 GetShopTimezone`, read through
 * the store cache B416 keeps), memoised for the request and, since B534, kept
 * across requests for ten minutes (`getShopTimezone`). A failed read shows
 * UTC, which the storefront names after each time, so a shopper is never told
 * a time without its zone.
 */
export const shopTimeZone = cache(async (): Promise<string> => {
  const result = await getShopTimezone()
  return result.ok ? result.timezone : 'UTC'
})
