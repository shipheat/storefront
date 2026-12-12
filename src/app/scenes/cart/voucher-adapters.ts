/**
 * voucher-adapters.ts — a customer's vouchers as the picker shows them
 * (SF 15). Pure.
 *
 * The server sends a fixed value as decimal text in major units ("5.00") so
 * no precision is lost on the way; the design package takes minor units. The
 * text is read digit by digit, never through a float: 19.99 × 100 is
 * 1998.9999999999998.
 */

import type { VoucherView } from '@paakd/actions'
import { currencyDigits, type VoucherModel } from '@paakd/design'

export interface VoucherCartContext {
  /** The cart's currency, for a voucher that names none. */
  currency: string
  /** The cart's lines, to name the ones a voucher does not cover. */
  lines: { id: string; title: string }[]
}

const SOURCES = new Set(['staff', 'saved', 'welcome', 'birthday'])

const bareId = (id: string): string =>
  id.replace(/^[a-z]{2,4}_/i, '').toLowerCase()

/**
 * Decimal text in major units → minor units, or nothing when it is not a
 * plain non-negative decimal. Digits beyond the currency's own are dropped,
 * not rounded: a voucher is never worth more than it says.
 */
export function minorFromDecimal(
  value: string,
  currency: string
): number | undefined {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value.trim())
  if (!match) return undefined
  const digits = currencyDigits(currency)
  const fraction = (match[2] ?? '').slice(0, digits).padEnd(digits, '0')
  const minor = Number(`${match[1]}${fraction}`)
  return Number.isSafeInteger(minor) ? minor : undefined
}

function valueOf(
  view: VoucherView,
  currency: string
): VoucherModel['value'] | undefined {
  if (view.valueType === 'free_shipping') {
    return { kind: 'percentage', percent: 100 }
  }
  if (view.valueType === 'percentage') {
    const percent = Number(view.value)
    if (!Number.isFinite(percent) || percent <= 0 || percent > 100)
      return undefined
    return { kind: 'percentage', percent }
  }
  if (view.valueType === 'fixed') {
    const amountMinor = minorFromDecimal(view.value, currency)
    if (amountMinor === undefined || amountMinor <= 0) return undefined
    return { kind: 'fixed', amountMinor, currency }
  }
  return undefined
}

/** One voucher; nothing for one whose value cannot be shown. */
export function toVoucherModel(
  view: VoucherView,
  cart: VoucherCartContext
): VoucherModel | undefined {
  const currency = (view.currency || cart.currency).toUpperCase()
  const value = valueOf(view, currency)
  if (!value) return undefined

  const titles = new Map(
    cart.lines.map(line => [bareId(line.id), line] as const)
  )
  const preview = view.preview
  const money = (amountMinor: number) => ({ amountMinor, currency })

  return {
    id: view.id,
    code: view.code,
    title: view.description || view.code,
    value,
    source: (SOURCES.has(view.source)
      ? view.source
      : 'staff') as VoucherModel['source'],
    // Free shipping is the delivery fee, whatever the row says.
    appliesTo: view.valueType === 'free_shipping' ? 'shipping' : view.appliesTo,
    ...(view.expiresAt ? { expiresAt: view.expiresAt } : {}),
    applied: view.applied,
    ...(preview
      ? {
          preview: {
            applicable: preview.applicable,
            ...(preview.blockedReason
              ? { blockedReason: preview.blockedReason }
              : {}),
            ...(preview.applicable
              ? {
                  estimatedDiscount: money(preview.estimatedDiscountMinor),
                  estimatedShippingDiscount: money(
                    preview.estimatedShippingDiscountMinor
                  ),
                }
              : {}),
            shippingPending: preview.shippingPending,
            // The cart's own count when it has lines: the server's entries
            // may name a line that has since left.
            lineCount:
              cart.lines.length > 0 ? cart.lines.length : preview.lines.length,
            uncovered: preview.lines
              .filter(line => !line.covered)
              .map(line => {
                const known = titles.get(bareId(line.lineItemId))
                return {
                  lineId: known?.id ?? line.lineItemId,
                  title: known?.title ?? line.title,
                  reason: line.reason ?? 'not_targeted',
                }
              }),
            ...(preview.wouldReplaceCode
              ? { wouldReplaceCode: preview.wouldReplaceCode }
              : {}),
          },
        }
      : {}),
  }
}

const rank = (voucher: VoucherModel): number =>
  voucher.applied ? 0 : (voucher.preview?.applicable ?? true) ? 1 : 2

/**
 * The vouchers the picker lists: the usable ones, the one on the cart first,
 * then what can be applied, then what cannot. The server's order is kept
 * within each group (`Array.prototype.sort` is stable).
 */
export function toVoucherModels(
  views: VoucherView[],
  cart: VoucherCartContext
): VoucherModel[] {
  return views
    .filter(view => view.status === 'available' || view.status === '')
    .map(view => toVoucherModel(view, cart))
    .filter((voucher): voucher is VoucherModel => voucher !== undefined)
    .sort((a, b) => rank(a) - rank(b))
}
