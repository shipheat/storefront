import type { OrderSnapshot } from '@paakd/checkout-extension'
import { currencyDigits, type OrderDetailModel } from '@paakd/design'

interface OrderTotals {
  subtotalDecimal?: string
  discountTotalDecimal?: string
  shippingTotalDecimal?: string
  taxTotalDecimal?: string
  grandTotalDecimal?: string
}

const decimal = (value: string | undefined): string => {
  const clean = value?.trim() ?? ''
  return /^-?\d+(?:\.\d+)?$/.test(clean) ? clean : '0'
}

const major = (minor: number, currency: string): string => {
  const digits = currencyDigits(currency)
  const scale = 10 ** digits
  return (minor / scale).toFixed(digits)
}

/** The exact, deliberately narrow order projection an account block may read. */
export function accountOrderSnapshot(
  rendered: OrderDetailModel,
  totals: OrderTotals
): OrderSnapshot {
  const currency = rendered.total.currency
  return {
    id: rendered.id,
    reference: rendered.number,
    status: rendered.status,
    paymentStatus: rendered.paymentStatus,
    fulfillmentStatus: rendered.fulfillmentStatus,
    currency,
    subtotal: decimal(totals.subtotalDecimal),
    discount: decimal(totals.discountTotalDecimal),
    shipping: decimal(totals.shippingTotalDecimal),
    tax: decimal(totals.taxTotalDecimal),
    total: decimal(totals.grandTotalDecimal),
    lines: rendered.lines.map(line => ({
      id: line.id,
      title: line.title,
      quantity: line.quantity,
      unitPrice: major(line.unitPrice.amountMinor, currency),
      totalPrice: major(line.lineTotal.amountMinor, currency),
    })),
  }
}
