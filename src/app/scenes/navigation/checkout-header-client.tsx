'use client'

import { CheckoutHeader, type CheckoutHeaderProps } from '@paakd/design'
import { useStorefrontStore } from '../store/use-storefront-store'

/**
 * B694: the checkout header with the cart's count read from `@paakd/store`,
 * so it moves when a line changes without the layout rendering again.
 */
export function CheckoutHeaderClient(
  props: Omit<CheckoutHeaderProps, 'cartCount'>
) {
  const cartCount = useStorefrontStore(s => s.cart.itemCount)
  return <CheckoutHeader {...props} cartCount={cartCount} />
}
