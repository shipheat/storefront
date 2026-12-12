import type { CaseOrder } from '@paakd/actions'
import type { TaxBreakdownView } from '@paakd/actions/tax'
import {
  currencyDigits,
  type DeliveryTrackingModel,
  type OrderAction,
  type OrderDetailModel,
} from '@paakd/design'
import {
  decimalToMinor,
  toOrderDetail,
  type WireFulfillment,
  type WireOrder,
} from '../account/order-adapters'

/**
 * guest-order.ts — the order `/track-order` found, as the guest view draws it
 * (SF 3 task 7). Pure.
 *
 * The order is the account's mapping (`toOrderDetail`, DS 18) with two
 * differences a guest needs:
 *
 * - The deliveries come out of the order and go to the page, which mounts
 *   `DeliveryTracking` (status bar, scans, window) itself: `OrderDetail` draws
 *   its deliveries without a way to pass their labels, so on a Dutch or German
 *   store they would read in English (DEVIATIONS DA3).
 * - The only action is the cancellation request, and only while nothing has
 *   left. Return and reorder need an account; the server still decides the
 *   request and says why when it refuses.
 */
export interface GuestOrderView {
  order: OrderDetailModel
  deliveries: DeliveryTrackingModel[]
  /**
   * Integrate-tax-providers task 30: the order's frozen, accepted tax, as
   * the guest's lookup answers it. Absent when the order carries none.
   */
  taxBreakdown?: TaxBreakdownView
}

function guestActions(order: OrderDetailModel): OrderAction[] {
  return order.status === 'open' &&
    order.fulfillmentStatus === 'unfulfilled' &&
    order.paymentStatus !== 'refunded'
    ? ['cancel']
    : []
}

export function toGuestOrderView(
  order: WireOrder,
  fulfillments: WireFulfillment[],
  lang?: string
): GuestOrderView {
  const {
    deliveries = [],
    taxBreakdown,
    ...detail
  } = toOrderDetail(order, fulfillments, lang)
  const model: OrderDetailModel = { ...detail, shipments: [], actions: [] }
  return {
    order: { ...model, actions: guestActions(model) },
    deliveries,
    ...(taxBreakdown ? { taxBreakdown } : {}),
  }
}

/**
 * The order as a guest's return or claim form needs it (SF 8 task 6): its
 * lines by their line-item id, priced in minor units. A line the wire sends
 * without that id cannot be named in a case, so it is left out.
 */
export function toGuestCaseOrder(order: WireOrder): CaseOrder {
  const currency = (order.currencyCode || 'GBP').toUpperCase()
  const digits = currencyDigits(currency)
  return {
    id: order.id ?? '',
    orderNumber: order.orderNumber ?? '',
    currency,
    createdAt: order.createdAt ?? '',
    lines: (order.items ?? []).flatMap(item =>
      item.lineItemId
        ? [
            {
              lineItemId: item.lineItemId,
              title: item.title ?? '',
              productId: item.productId ?? '',
              ...(item.variantId ? { variantId: item.variantId } : {}),
              quantity: Math.max(1, item.quantity ?? 1),
              unitPriceMinor: decimalToMinor(item.unitPriceDecimal, digits),
              ...(item.data?.image ? { imageUrl: item.data.image } : {}),
            },
          ]
        : []
    ),
  }
}

/** Whether a guest may raise a problem: once something has been sent. */
export function guestMayRaiseProblem(order: OrderDetailModel): boolean {
  return (
    order.status !== 'cancelled' &&
    order.status !== 'archived' &&
    order.fulfillmentStatus !== 'unfulfilled'
  )
}
