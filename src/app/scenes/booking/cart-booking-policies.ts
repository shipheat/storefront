import { serviceMenu, type BookingPolicyView } from '@paakd/actions'

import type { BookedLineRef } from '../cart/adapters'

/**
 * cart-booking-policies.ts — how the booked lines in a cart are paid for
 * (SF Phase 6, task 6; design §3 "Cart and checkout").
 *
 * The backend prices a deposit or a pay-at-the-venue visit at checkout; the
 * storefront shows what it priced and never works out an amount itself. But
 * `cart/v1` `CartTotals` carries no due-now or due-at-venue figure yet
 * (DEVIATIONS, task 6), so the cart can only say *how* its appointments are
 * paid: the payment mode of each booked option, from the service menu the
 * product page reads too (`serviceMenu`, memoised per request). One notice per
 * distinct policy — two services on the same terms say it once.
 */
export async function readCartBookingPolicies(
  refs: Record<string, BookedLineRef>
): Promise<BookingPolicyView[]> {
  const byProduct = new Map<string, Set<string>>()
  for (const { productId, offeringId } of Object.values(refs)) {
    if (!offeringId) continue
    const offerings = byProduct.get(productId) ?? new Set<string>()
    offerings.add(offeringId)
    byProduct.set(productId, offerings)
  }
  if (byProduct.size === 0) return []

  const menus = await Promise.all(
    Array.from(byProduct.keys()).map(async productId => ({
      productId,
      menu: await serviceMenu(productId),
    }))
  )

  const policies = new Map<string, BookingPolicyView>()
  for (const { productId, menu } of menus) {
    if (!menu.ok) continue
    const wanted = byProduct.get(productId)
    for (const offering of menu.menu.offerings) {
      if (!wanted?.has(offering.id)) continue
      const { mode, depositPercent, cardRequiredAtVenue } = offering.policy
      const key = `${mode}:${depositPercent}:${cardRequiredAtVenue}`
      if (!policies.has(key)) policies.set(key, offering.policy)
    }
  }
  return Array.from(policies.values())
}
