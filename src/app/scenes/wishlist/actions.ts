'use server'

/**
 * actions.ts — the wishlist's server calls, for the client scenes (DS 15).
 *
 * Thin wrappers over `@paakd/actions`, so the scenes import one local module
 * (like `scenes/cart/estimate-delivery.ts`) and every call answers with a
 * result, never a throw.
 */

import {
  moveWishlistItemToCart,
  removeFromWishlist,
  removeProductFromWishlist,
  saveLineForLater,
  saveToWishlist,
  type SaveToWishlistResult,
  type WishlistWriteResult,
} from '@paakd/actions'

export async function moveSavedToCart(
  itemId: string
): Promise<WishlistWriteResult> {
  return await moveWishlistItemToCart(itemId)
}

export async function removeSaved(
  itemId: string
): Promise<WishlistWriteResult> {
  return await removeFromWishlist(itemId)
}

export async function saveCartLineForLater(
  lineItemId: string
): Promise<WishlistWriteResult> {
  return await saveLineForLater(lineItemId)
}

/** The product page's heart: saves the product, or the variant chosen. */
export async function saveProductToWishlist(input: {
  productId: string
  variantId?: string
}): Promise<SaveToWishlistResult> {
  return await saveToWishlist(input)
}

/** The product page's heart, pressed again. */
export async function unsaveProduct(
  productId: string
): Promise<WishlistWriteResult> {
  return await removeProductFromWishlist(productId)
}
