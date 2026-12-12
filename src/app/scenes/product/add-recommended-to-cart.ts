'use server'

/**
 * add-recommended-to-cart.ts — the seam between a recommended *product* and
 * the cart, which only ever speaks variants.
 *
 * A `recommendations/v1` shelf carries product ids and a `ProductCard`; the
 * card has no variant (see `service.proto`'s `ProductCard`). Nothing in the
 * shelf can therefore be handed to `addToCart`, which needs a variant id —
 * and the anchor product's own variants never contain a *different*
 * product's id, so forwarding the shelf's ids as variant ids could only ever
 * end in "We could not add that to your cart".
 *
 * So the resolution happens here, on the server, where the product loader
 * already lives: load the recommended product from `products/v1` (SF 2), in
 * the shopper's currency and region, pick its default variant with the same
 * `selectedVariant` rule the buy box uses, and add that.
 */

import { resolveCartContext } from '@paakd/actions'
import {
  selectedVariant,
  type CartModel,
  type ProductDetailModel,
} from '@paakd/design'
import { toProductDetailModel } from './adapters'
import { addToCart } from './add-to-cart'
import { loadProduct } from './load-product'

export type AddRecommendedToCartResult =
  | {
      ok: true
      variantId: string
      product: ProductDetailModel
      /** The whole cart after the add (SF 2). */
      cart: CartModel
      /** The items the header counts, computed on the server (SF 4). */
      itemCount: number
    }
  | { ok: false; message: string }
  // SF 6: a product a plain add cannot buy — a service needs a time, a gift
  // card its recipient. The page says so in the shopper's language.
  | { ok: false; reason: 'needs_own_page'; title: string; message: string }

export interface AddRecommendedToCartInput {
  /** A `RecommendedProductModel.productId` — a product, never a variant. */
  productId: string
  locale: string
  quantity: number
}

/**
 * Adds one recommended product to the cart as its own default variant, and
 * returns the product it resolved to so the caller can compose the cart line
 * from the recommendation's real model rather than the anchor's.
 */
export async function addRecommendedToCart(
  input: AddRecommendedToCartInput
): Promise<AddRecommendedToCartResult> {
  const context = await resolveCartContext()
  const response = await loadProduct(input.productId, context)
  const model = response
    ? toProductDetailModel(
        response,
        input.locale,
        context.ok ? { currency: context.value.currencyCode } : {}
      )
    : null
  if (!model) {
    return { ok: false, message: 'That product is no longer available.' }
  }

  // SF 6: a service line without its slot, or a gift card without its
  // recipient, is one the cart or the checkout refuses — those are bought on
  // their own page, never from the shelf.
  if (model.kind === 'service' || model.kind === 'gift_card') {
    return {
      ok: false,
      reason: 'needs_own_page',
      title: model.title,
      message: `${model.title} is added from its own page.`,
    }
  }

  const variant = selectedVariant(model)
  if (!variant) {
    return { ok: false, message: 'That product is no longer available.' }
  }

  const result = await addToCart({
    variantId: variant.id,
    quantity: input.quantity,
  })
  if (!result.ok) return { ok: false, message: result.message }

  return {
    ok: true,
    variantId: variant.id,
    product: model,
    cart: result.cart,
    itemCount: result.itemCount,
  }
}
