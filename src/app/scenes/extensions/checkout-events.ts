import type { CartLineModel, CartTotalsModel } from '@paakd/design'

import {
  buildCheckoutEvent,
  emitCheckoutEvent,
  emitOncePerPage,
  emitPurchaseOnce,
  type EventContext,
} from './events'

/**
 * checkout-events.ts — the scenes' side of the bus (Phase 131, design §4):
 * what a checkout or an order holds, as an event's context, and the emit
 * calls the scenes make after a server answer. Each emit is queued after the
 * state update and never awaited.
 */

type Line = CartLineModel & { productId?: string }

export interface CartLike {
  lines: Line[]
  totals: CartTotalsModel
  promoCodes?: { code: string; automatic?: boolean }[]
}

export type DeliveryKind = 'delivery' | 'pickup' | 'pickup_point' | 'none'

export function contextOf(
  cart: CartLike,
  extra: Pick<EventContext, 'delivery' | 'provider' | 'orderId'> = {}
): EventContext {
  const { totals } = cart
  return {
    lines: cart.lines.map(line => ({
      ...(line.productId ? { productId: line.productId } : {}),
      ...(line.variantId ? { variantId: line.variantId } : {}),
      title: line.title,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
    })),
    totals: {
      total: totals.total,
      ...(totals.tax ? { tax: totals.tax } : {}),
      ...(totals.shipping ? { shipping: totals.shipping } : {}),
      ...(totals.discount ? { discount: totals.discount } : {}),
      currency: totals.currency,
    },
    coupons: (cart.promoCodes ?? [])
      .filter(promo => !promo.automatic)
      .map(promo => promo.code),
    ...extra,
  }
}

const later = (fn: () => void) =>
  queueMicrotask(() => {
    try {
      fn()
    } catch {
      // The checkout carries on.
    }
  })

/**
 * `CheckoutScene` mount with a non-empty cart: `checkout_started`, then the
 * steps the page opened past (B722). Since B704 a page opens at the cart's
 * step, so a signed-in shopper whose cart holds their email lands past
 * Contact and never continues it here; the cart's Contact (and Delivery, on a
 * page opened at Payment) was still accepted, and a pixel still gets it,
 * after `checkout_started` and once per page.
 */
export function checkoutStarted(
  cart: CartLike,
  opened: {
    /** The steps confirmed when the page opened: 0 Contact, 1, 2. */
    confirmed: number
    delivery?: { kind: DeliveryKind; option?: string }
  } = { confirmed: 0 }
): void {
  if (cart.lines.length === 0) return
  later(() => {
    emitOncePerPage('checkout_started', () =>
      buildCheckoutEvent('checkout_started', contextOf(cart))
    )
    if (opened.confirmed >= 1) {
      emitOncePerPage('contact_submitted', () =>
        buildCheckoutEvent('contact_submitted', contextOf(cart))
      )
    }
    if (opened.confirmed >= 2) {
      emitOncePerPage('delivery_selected', () =>
        buildCheckoutEvent(
          'delivery_selected',
          contextOf(cart, opened.delivery ? { delivery: opened.delivery } : {})
        )
      )
    }
  })
}

/** An accepted Contact or Delivery step. */
export function stepAccepted(
  step: 'contact' | 'delivery',
  cart: CartLike,
  delivery?: { kind: DeliveryKind; option?: string }
): void {
  later(() =>
    emitCheckoutEvent(
      buildCheckoutEvent(
        step === 'contact' ? 'contact_submitted' : 'delivery_selected',
        contextOf(cart, step === 'delivery' && delivery ? { delivery } : {})
      )
    )
  )
}

/** Placement starts. */
export function paymentSubmitted(
  cart: CartLike,
  provider: string | undefined,
  delivery?: { kind: DeliveryKind; option?: string }
): void {
  later(() =>
    emitCheckoutEvent(
      buildCheckoutEvent(
        'payment_info_submitted',
        contextOf(cart, {
          ...(provider ? { provider } : {}),
          ...(delivery ? { delivery } : {}),
        })
      )
    )
  )
}

/** The confirmation of the order this browser placed: once per order. */
export function purchased(
  order: { id: string; lines: Line[] },
  totals: CartTotalsModel
): void {
  later(() => {
    let storage: Storage | undefined
    try {
      storage = window.sessionStorage
    } catch {
      storage = undefined
    }
    emitPurchaseOnce(
      { ...contextOf({ lines: order.lines, totals }), orderId: order.id },
      storage
    )
  })
}
