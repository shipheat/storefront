import type { HeaderState } from '@paakd/design'
import type { BasicCustomer } from '@paakd/entities'

/**
 * Who is shopping, what they have saved and what is in their cart, shaped for
 * the header block. SF 4: the numbers come from `@paakd/store`, which the
 * locale layout seeds with `wishlistCount()` (a visitor's list included, DS 15)
 * and `cartLineCount()` — which reads the cart only when the browser already
 * has one and never creates one, because the header renders for every visitor
 * and every crawler (SF 2) — and which action answers keep current.
 */
export function toHeaderState({
  customer,
  cartCount,
  wishlistCount,
}: {
  customer: BasicCustomer | null
  cartCount: number
  wishlistCount: number
}): HeaderState {
  const name = customer
    ? [customer.firstName, customer.lastName].filter(Boolean).join(' ').trim()
    : ''

  return {
    ...(name.length > 0 ? { customer: { name } } : {}),
    cartCount,
    wishlistCount,
  }
}
