'use server'

/**
 * line-options.ts — the server half of the cart's "Change option" (DS Phase
 * 17, Baymard C23).
 *
 * `CartScene` is a client component; these are the two server actions its
 * change-option dialog calls. The product is read from the line the server's
 * cart holds, never from anything the client sends, then shaped by the product
 * page's own adapter, so the dialog offers exactly the colours, sizes, prices
 * and stock the product page would. Like every storefront action, neither
 * throws.
 */

import {
  changeLineVariant,
  currentCart,
  getProductsByIds,
  resolveCartContext,
  type CatalogueReadOptions,
} from '@paakd/actions'
import type { LineVariantOptions } from '@paakd/design'

import { toProductDetailModel } from '../product/adapters'

export type LineVariantOptionsResult =
  | { ok: true; options: LineVariantOptions }
  | { ok: false; message: string }

const UNAVAILABLE = 'This item’s options can’t be changed here.'

export async function lineVariantOptions(
  lineItemId: string,
  locale: string
): Promise<LineVariantOptionsResult> {
  try {
    const cart = await currentCart()
    if (!cart.ok) return { ok: false, message: cart.message }
    const items =
      (cart.cart as { items?: { id?: string; productId?: string }[] }).items ??
      []
    const productId = items.find(item => item.id === lineItemId)?.productId
    if (!productId) {
      return { ok: false, message: 'That line is no longer in your cart.' }
    }

    // The cart's own currency and region, so each choice is priced as the
    // cart will charge it; without them the base prices stand in.
    const context = await resolveCartContext()
    const read: CatalogueReadOptions = context.ok
      ? {
          currencyCode: context.value.currencyCode,
          regionId: context.value.regionId,
        }
      : {}
    const batch = await getProductsByIds([productId], read)
    const response = batch.values[productId]
    if (!response) return { ok: false, message: UNAVAILABLE }

    const model = toProductDetailModel(
      response,
      locale,
      read.currencyCode ? { currency: read.currencyCode } : {}
    )
    if (!model) return { ok: false, message: UNAVAILABLE }
    return {
      ok: true,
      options: {
        swatches: model.swatches,
        sizes: model.sizes,
        variants: model.variants,
      },
    }
  } catch {
    return { ok: false, message: UNAVAILABLE }
  }
}

export async function changeCartLineVariant(
  lineItemId: string,
  variantId: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  return await changeLineVariant({ lineItemId, variantId })
}
