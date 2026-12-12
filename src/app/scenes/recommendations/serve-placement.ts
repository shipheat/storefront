import 'server-only'

import { serveShelf, shopRegions } from '@paakd/actions'
import type { RecommendationShelfModel } from '@paakd/design'
import { recommendationsServing } from '@app/lib/flags'

/**
 * serve-placement.ts — one recommendation placement for the shopper on this
 * request (SF 24): the empty search's `search_empty`, a category's
 * `category_top`, the home page's `home_personalized`.
 *
 * Priced in the currency of the shopper's region as the header's region
 * switch decides it (`shopRegions`: the region they chose, their cart's, their
 * country's, else the first — `resolveCartContext`'s order). The regions are
 * kept across requests and the header and footer read them on every page, so
 * this costs a warm page nothing; `resolveCartContext` would have added three
 * reads (regions, their countries, sales channels) to pages that price no cart
 * — the home page read nothing before (task 08's measurement, DEVIATIONS D2).
 * A shop with no region has no currency to price in, and gets no shelf rather
 * than a shelf in a currency it does not sell in.
 *
 * Answered as `@paakd/design`'s shelf — what every caller hands a rail — of
 * which the action's own narrower model is one.
 *
 * Never throws and never hands back an empty shelf: `undefined` is the one
 * answer for "nothing to show" — no currency, no subject, a placement the shop
 * has not configured, a recommender outage — so a caller draws the shelf or
 * nothing, and the page around it never notices.
 */
export interface PlacementRequest {
  placement: string
  locale: string
  /** `pct_…` — what a category placement recommends within. */
  categoryId?: string
}

export async function servePlacement(
  request: PlacementRequest
): Promise<RecommendationShelfModel | undefined> {
  try {
    if (!(await recommendationsServing())) return undefined
    const regions = await shopRegions()
    const currencyCode = regions.ok
      ? regions.regions.find(region => region.id === regions.currentId)
          ?.currencyCode
      : undefined
    if (!currencyCode) return undefined
    const served = await serveShelf({
      placement: request.placement,
      locale: request.locale,
      currencyCode,
      ...(request.categoryId ? { categoryId: request.categoryId } : {}),
    })
    const shelf = served.status === 'success' ? served.value : null
    return shelf && shelf.items.length > 0 ? shelf : undefined
  } catch {
    return undefined
  }
}
