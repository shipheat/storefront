/**
 * voucher-totals.ts — the checkout summary's word on a delivery discount
 * (SF 15). Pure.
 *
 * The checkout's rail shows the totals and their footnotes, not the
 * vouchers one by one. Its delivery row is already the fee after the
 * voucher; the footnote says that something came off, so a fee of 4.50
 * beside an option priced 5.00 does not read as a mistake.
 */

import {
  formatPrice,
  type AppliedPromoCode,
  type CartModel,
} from '@paakd/design'

import type { StorefrontCartTotals } from './adapters'

/** The same totals with the footnote, or the totals as they are. */
export function withDeliveryDiscountNote<T extends StorefrontCartTotals>(
  totals: T,
  /** `{amount}` is what came off the delivery fee. */
  label: string,
  locale: string
): T {
  const off = totals.deliveryDiscount
  if (!off || off.amountMinor <= 0) return totals
  const note = label.replaceAll('{amount}', formatPrice(off, locale))
  if (totals.notes.includes(note)) return totals
  return { ...totals, notes: [...totals.notes, note] }
}

/**
 * B727: the codes the checkout's summary lists under its discount, each with
 * what it took off the items and the delivery, as the cart page lists them.
 * Their delivery scope ("Includes delivery · applied at checkout") is the
 * cart's advice for later; at the checkout the delivery row and its footnote
 * already say it, so it is left out here.
 */
export function checkoutSummaryVouchers(
  cart: Pick<CartModel, 'promoCodes'>
): AppliedPromoCode[] {
  return (cart.promoCodes ?? []).map(
    ({ appliesTo: _scope, shippingPending: _pending, ...voucher }) => voucher
  )
}
