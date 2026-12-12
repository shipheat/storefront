import { headers } from 'next/headers'

/**
 * cart-pages.ts — whether the page being rendered reads the shopper's whole
 * cart itself (B542).
 *
 * `/[lang]/cart` and `/[lang]/checkout` read the cart as they render
 * (`existingCart()` in their `page.tsx`). On those two the header's count
 * comes from that same read (`cartLineCount({ fromCart: true })`, memoised
 * for the request), so the page asks for its cart once and nothing more.
 * Every other page asks Phase 127's `GetCartCount`, which reads no cart.
 *
 * A page added here must read the cart on every render, or it would pay a
 * whole cart for a number.
 */
const CART_READING_PAGE = /^\/[^/]+\/(?:cart|checkout)\/?$/

/** Whether `path` (the proxy's `x-sitepath`) is a page that reads the cart. */
export function readsWholeCart(path: string | null | undefined): boolean {
  return CART_READING_PAGE.test(path ?? '')
}

/** Whether this request renders a page that reads the cart (above). */
export async function pageReadsCart(): Promise<boolean> {
  try {
    return readsWholeCart((await headers()).get('x-sitepath'))
  } catch {
    // Outside a request (a unit test, a script): the count read decides.
    return false
  }
}
