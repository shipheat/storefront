'use server'

/**
 * delivery-promise.ts — the buy box's delivery promise for one variant (SF
 * Phase 2, Baymard P1).
 *
 * The country is the shopper's (`x-region`, set by `proxy.ts` from their
 * preferred locale — the `NEXT_LOCALE` cookie, else `Accept-Language` — and
 * the same one `resolveCartContext` picks the region by), so the promise and
 * the cart agree about where the parcel is going. The region is the one the
 * cart would be created in (B590): the region the shopper chose, else the
 * first that lists the country, else the shop's first — the quote decides in
 * it, as the checkout does. The route asks for the default variant; the scene
 * asks again when the shopper picks another. Never throws.
 */

import {
  quoteDelivery,
  resolveCartContext,
  type QuoteDeliveryResult,
} from '@paakd/actions'
import { headers } from 'next/headers'

export async function quoteVariantDelivery({
  variantId,
}: {
  variantId: string
}): Promise<QuoteDeliveryResult> {
  try {
    const countryCode = ((await headers()).get('x-region') ?? '').toUpperCase()
    // Memoised per request: the product page has usually resolved it already.
    const context = await resolveCartContext()
    return await quoteDelivery({
      variantId,
      countryCode,
      ...(context.ok ? { regionId: context.value.regionId } : {}),
    })
  } catch {
    return { ok: false, message: 'Delivery could not be estimated just now.' }
  }
}
