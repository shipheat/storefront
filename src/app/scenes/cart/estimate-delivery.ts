'use server'

/**
 * estimate-delivery.ts — the cart estimator's server call (DS Phase 13).
 *
 * `CartScene` is a client component; this is the one server action it calls
 * when the shopper asks for an estimate. It stores the destination on the
 * basket (Phase 68 `SetCartEstimateDestination`, so a reload shows it) and
 * answers with the options that destination gets and the free-shipping line.
 * Like every storefront action it never throws.
 */

import {
  setCartEstimateDestination,
  type CartShippingOptionsResult,
} from '@paakd/actions'

export async function estimateDelivery(destination: {
  countryCode: string
  postalCode?: string
}): Promise<CartShippingOptionsResult> {
  return await setCartEstimateDestination(destination)
}
