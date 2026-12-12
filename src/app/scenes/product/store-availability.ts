'use server'

/**
 * store-availability.ts — whether the shop's own stores have this variant (SF
 * Phase 5, task 3; backend Phase 85).
 *
 * The buy box's disclosure asks for this only when a shopper opens it: a
 * product page should not pay for a list nobody asked to see, which is why
 * `StoreAvailability` has an `onOpen` and no fetch of its own.
 *
 * The country is the shopper's (`x-region`, as the delivery promise beside it
 * uses), so a shop whose stores straddle a border offers the ones in the market
 * the rest of the page is priced for. The cart is the shopper's own (B814), so
 * each store's band agrees with the cart's store list. Never throws.
 */

import {
  listPickupLocations,
  type PickupLocationSummaryModel,
} from '@paakd/actions'
import { headers } from 'next/headers'

export type VariantStoresResult =
  | { ok: true; stores: PickupLocationSummaryModel[] }
  | { ok: false }

export async function variantStores({
  variantId,
}: {
  variantId: string
}): Promise<VariantStoresResult> {
  try {
    const countryCode = ((await headers()).get('x-region') ?? '').toUpperCase()
    const listed = await listPickupLocations({
      variantId,
      ...(countryCode ? { countryCode } : {}),
      // B814: the band judges each store by the shopper's cart's sales
      // channel, as the cart's own store list does. The action takes the
      // cart from the cookie; with none, it sends none and creates none.
      shopperCart: true,
    })
    return listed.ok ? { ok: true, stores: listed.locations } : { ok: false }
  } catch {
    return { ok: false }
  }
}
