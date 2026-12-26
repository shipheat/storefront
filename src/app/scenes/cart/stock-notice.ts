/**
 * stock-notice.ts — why the checkout sent the shopper back to the cart
 * (B728, B729), carried in the cart's address so a reload keeps it.
 *
 * - `session_expired`: the checkout sat idle for 30 minutes; the holds were
 *   let go and the cart was checked again.
 * - `stock_changed`: the checkout's re-check found a line it can no longer
 *   sell (on entry, or just before a payment would have started).
 * - `payment_released`: it sold out while the shopper was paying; no order was
 *   placed and the money is being returned (B1028).
 */

import type { Route } from 'next'

export type CartSceneNotice =
  | 'session_expired'
  | 'stock_changed'
  | 'payment_released'

export const CART_NOTICE_PARAM = 'notice'

/** The notice a query value names, or none. */
export function cartNoticeOf(value: unknown): CartSceneNotice | undefined {
  return value === 'session_expired' ||
    value === 'stock_changed' ||
    value === 'payment_released'
    ? value
    : undefined
}

/** The cart page, telling the shopper why they are there. */
export function cartNoticeHref(lang: string, notice: CartSceneNotice): Route {
  return `/${lang}/cart?${CART_NOTICE_PARAM}=${notice}` as Route
}

/** `cart/v1` `CartItemStatus.OUT_OF_STOCK`. */
const OUT_OF_STOCK = 2

/**
 * B729: whether the cart the service answered has a line it can no longer
 * sell — the checkout's entry sends such a cart back to the cart page.
 */
export function soldOutLine(cart: unknown): boolean {
  const items = (cart as { items?: readonly { status?: unknown }[] } | null)
    ?.items
  return (items ?? []).some(item => Number(item?.status) === OUT_OF_STOCK)
}
