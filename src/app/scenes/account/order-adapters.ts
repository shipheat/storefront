import { toOrderPickup, type WireOrderPickup } from '@paakd/actions'
import {
  toTaxBreakdownView,
  type TaxBreakdownView,
  type WireTaxBreakdown,
} from '@paakd/actions/tax'
import {
  currencyDigits,
  formatEventPlace,
  type AddressValue,
  type BookingModel,
  type CartLineModel,
  type CartTotalsModel,
  type DeliveryTrackingModel,
  type OrderDetailModel,
  type OrderRowModel,
  type PriceModel,
  type ShipmentEventModel,
  type TrackingStatus,
} from '@paakd/design'
import { shopperVariantTitle } from '@paakd/entities'
import { productHref } from '../../lib/product-href'
import { carrierName } from './carrier-names'
import { visitIcsHref } from '../checkout/confirmation-scene-visit'

/**
 * order-adapters.ts — every storefront view of a placed order
 * (`orders.v1.entities.Order`), in one place. Pure.
 *
 * SF 3 unified the two adapters SF 2 left (its task 08 note: "SF 3 unifies"):
 * the confirmation (`GetPlacedOrder`) and the account (`GetMyOrder`,
 * `ListMyOrders`) read the same wire order, so they share one mapping of its
 * lines, money, status, window and cancellation request.
 *
 * - `toOrderConfirmation` — the order and its totals, for the confirmation.
 * - `toOrderDetail` — that, plus what Phase 72 projects for a shopper: each
 *   delivery's tracking status, window, parcels, scans and contents (DS 18).
 * - `toOrderRow` — one row of the account's order list.
 *
 * Money arrives as the server's exact decimals in major units (`*_decimal`,
 * Phase 75); the float fields beside them are lossy and are not read. The wire
 * types are restated structurally: `@paakd/api` does not export the order and
 * fulfilment entities, and the adapter must not care which fields are unset.
 */

interface WireOrderAddress {
  firstName?: string
  lastName?: string
  company?: string
  address1?: string
  address2?: string
  city?: string
  province?: string
  zip?: string
  countryCode?: string
  phone?: string
}

interface WireOrderItem {
  id?: string
  /** The line's own id — what a return or a claim names (SF 8). */
  lineItemId?: string
  title?: string
  quantity?: number
  unitPriceDecimal?: string
  /**
   * B682: the compare-at ("was") unit price the line was sold with, copied
   * from the cart line when the order was placed; empty when none or not
   * above the price. Display only.
   */
  compareAtUnitPriceDecimal?: string
  discountTotalDecimal?: string
  requiresShipping?: boolean
  /** The purchased line's snapshotted product kind (B265). */
  kind?: string
  productId?: string
  variantId?: string
  data?: Record<string, string>
  // SF 7 task 6: the gift marks (`OrderItem` 22–25, Phase 93).
  isGift?: boolean
  giftMessage?: string
  isGiftWrap?: boolean
  giftWrapParentId?: string
}

/**
 * A visit's status as the order read sends it (the `bookings` table's own
 * values, Phase 49) to the card's. An expired hold is a visit that did not
 * happen, which the card calls cancelled (SF 20, W18).
 */
const VISIT_STATUS: Record<string, BookingModel['status']> = {
  held: 'held',
  confirmed: 'confirmed',
  completed: 'completed',
  cancelled: 'cancelled',
  no_show: 'no_show',
  expired: 'cancelled',
}

/**
 * B1043: what became of an order whose every line is an appointment. The most
 * pressing visit wins: a held one is still to be paid for, a confirmed one is
 * still to come; failing both, how the visits ended. Undefined when no visit
 * was read with the order. A visit moved to another time is not counted: the
 * visit it was moved to is.
 */
const VISIT_PRECEDENCE: NonNullable<
  NonNullable<OrderRowModel['appointments']>['status']
>[] = ['held', 'confirmed', 'completed', 'no_show', 'cancelled']

function appointmentStatus(
  bookings: readonly { status: BookingModel['status'] }[]
): NonNullable<OrderRowModel['appointments']>['status'] {
  return VISIT_PRECEDENCE.find(status =>
    bookings.some(booking => booking.status === status)
  )
}

/** Whether nothing in the order is a thing: every line is an appointment. */
function appointmentsOnly(lines: readonly { kind?: string }[]): boolean {
  return lines.length > 0 && lines.every(line => line.kind === 'service')
}

interface WireOrderBooking {
  id?: string
  serviceTitle?: string
  resourceName?: string
  startsAt?: string
  endsAt?: string
  timezone?: string
  status?: string
  unitPriceDecimal?: string
}

export interface WireOrder {
  id?: string
  orderNumber?: string
  email?: string
  status?: string
  paymentStatus?: string
  fulfillmentStatus?: string
  currencyCode?: string
  createdAt?: string
  subtotalDecimal?: string
  discountTotalDecimal?: string
  shippingTotalDecimal?: string
  taxTotalDecimal?: string
  grandTotalDecimal?: string
  shippingMethodName?: string
  shippingAddress?: WireOrderAddress
  billingAddress?: WireOrderAddress
  items?: WireOrderItem[]
  bookings?: WireOrderBooking[]
  // DS 18 — Phase 72's window and cancellation request.
  estimatedDeliveryFrom?: string
  estimatedDeliveryTo?: string
  cancellationRequest?: WireCancellationRequest
  // SF 5 / Phase 85 — the collection, when this order is collected at one of
  // the shop's own stores. Absent on a delivery.
  pickup?: WireOrderPickup
  // SF 10 task 2 / Phase 112 — an order awaiting a bank transfer: its date,
  // its reference, and the pay token only the shopper's own reads carry.
  paymentDueAt?: unknown
  paymentReference?: string
  payToken?: string
  /** Phase 114: held, releasing or failed refunds awaiting staff action. */
  refundsDue?: {
    count?: number
    amountMinor?: bigint | number
    currency?: string
  }
  /** Tax task 26: the accepted snapshot's breakdown, on the shopper's own
   * read (`GetMyOrder`). */
  taxBreakdown?: WireTaxBreakdown
}

interface WireCancellationRequest {
  id?: string
  source?: string
  state?: string
  reason?: string
  declineReason?: string
  requestedAt?: string
  decidedAt?: string
}

const PLACEHOLDER = '/images/placeholder.svg'

/** Extra digits a line's total is worked out in before it is rounded. */
const EXTRA = 6

/**
 * "94.93" → 9493 in a two-digit currency, from the digits themselves rather
 * than through a float; a further digit rounds half up. 0 for a value that is
 * not a decimal.
 */
export function decimalToMinor(
  value: string | undefined,
  digits: number
): number {
  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec((value ?? '').trim())
  if (!match || (!match[2] && !match[3])) return 0
  const [, sign, whole = '', fraction = ''] = match
  const kept = (fraction + '0'.repeat(digits)).slice(0, digits)
  const next = Number(fraction[digits] ?? '0')
  const minor = Number(`${whole || '0'}${kept}`) + (next >= 5 ? 1 : 0)
  return sign ? -minor : minor
}

const STATUS: Record<string, OrderDetailModel['status']> = {
  completed: 'completed',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  failed: 'cancelled',
  refunded: 'cancelled',
  archived: 'archived',
}
const PAYMENT: Record<string, OrderDetailModel['paymentStatus']> = {
  awaiting: 'awaiting',
  authorized: 'authorized',
  partially_captured: 'authorized',
  captured: 'paid',
  partially_refunded: 'partially_refunded',
  refunded: 'refunded',
  cancelled: 'failed',
  canceled: 'failed',
}
const FULFILMENT: Record<string, OrderDetailModel['fulfillmentStatus']> = {
  partially_fulfilled: 'partially_fulfilled',
  partially_shipped: 'partially_fulfilled',
  fulfilled: 'fulfilled',
  shipped: 'fulfilled',
  partially_returned: 'returned',
  returned: 'returned',
}

/** A calendar date the way the wire sends one (`YYYY-MM-DD`). */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** The order's delivery window, only when both ends are calendar dates. */
function toDelivery(order: WireOrder): OrderDetailModel['delivery'] {
  const from = order.estimatedDeliveryFrom ?? ''
  const to = order.estimatedDeliveryTo ?? ''
  return ISO_DATE.test(from) && ISO_DATE.test(to) ? { from, to } : undefined
}

const REQUEST_STATES = new Set(['open', 'approved', 'declined', 'failed'])

/** A cancellation request in a state the storefront knows how to show. */
function toCancellationRequest(
  request: WireCancellationRequest | undefined
): OrderDetailModel['cancellationRequest'] {
  if (!request?.requestedAt || !REQUEST_STATES.has(request.state ?? '')) {
    return undefined
  }
  return {
    state: request.state as 'open' | 'approved' | 'declined' | 'failed',
    requestedAt: request.requestedAt,
    ...(request.decidedAt ? { decidedAt: request.decidedAt } : {}),
    ...(request.declineReason ? { declineReason: request.declineReason } : {}),
  }
}

function toAddress(
  address: WireOrderAddress | undefined
): AddressValue | undefined {
  if (!address?.address1 || !address.countryCode) return undefined
  return {
    firstName: address.firstName ?? '',
    lastName: address.lastName ?? '',
    ...(address.company ? { company: address.company } : {}),
    address1: address.address1,
    ...(address.address2 ? { address2: address.address2 } : {}),
    city: address.city ?? '',
    ...(address.province ? { province: address.province } : {}),
    ...(address.zip ? { postalCode: address.zip } : {}),
    countryCode: address.countryCode.toUpperCase(),
    ...(address.phone ? { phone: address.phone } : {}),
  }
}

/** `lang` prefixes each line's product link (SF 16 task 8). */
export function toOrderConfirmation(
  order: WireOrder,
  lang?: string
): {
  order: OrderDetailModel
  totals: CartTotalsModel
} & WithTaxBreakdown {
  const currency = (order.currencyCode || '').toUpperCase().slice(0, 3)
  const digits = currencyDigits(currency || 'GBP')
  const price = (value: string | undefined): PriceModel => ({
    amountMinor: decimalToMinor(value, digits),
    currency,
  })
  const some = (value: string | undefined) => {
    const money = price(value)
    return money.amountMinor > 0 ? money : undefined
  }

  const lines: CartLineModel[] = (order.items ?? []).map(item => {
    const quantity = Math.max(1, item.quantity ?? 1)
    const unit = price(item.unitPriceDecimal)
    const title = item.title ?? ''
    // B1042: the placeholder of a product with no options says nothing.
    const variantTitle = shopperVariantTitle(item.data?.variant_title)
    // B682: the compare-at the line was sold with, struck through beside the
    // line total (CartLine) when above the price. Never the variant's current
    // one: the order kept its own copy, and an older order has none.
    const wasUnit = decimalToMinor(item.compareAtUnitPriceDecimal, digits)
    const compareAt =
      wasUnit > unit.amountMinor
        ? {
            unit: wasUnit,
            total: Math.round(
              (decimalToMinor(item.compareAtUnitPriceDecimal, digits + EXTRA) *
                quantity) /
                10 ** EXTRA
            ),
          }
        : undefined
    return {
      id: item.id ?? '',
      variantId: item.variantId ?? '',
      // Phase 131: the line's product, for the purchase event's lines.
      ...(item.productId ? { productId: item.productId } : {}),
      title,
      ...(variantTitle ? { subtitle: variantTitle } : {}),
      image: {
        src: item.data?.thumbnail || PLACEHOLDER,
        alt: title,
        width: 96,
        height: 96,
      },
      // SF 16 task 8: the product page, on the variant that was bought.
      href: productHref(lang, item.productId, item.variantId),
      quantity,
      unitPrice: compareAt ? { ...unit, compareAtMinor: compareAt.unit } : unit,
      // From the exact unit price, not the rounded one: 4.995 × 2 is 9.99.
      lineTotal: {
        ...unit,
        amountMinor: Math.round(
          (decimalToMinor(item.unitPriceDecimal, digits + EXTRA) * quantity) /
            10 ** EXTRA
        ),
        ...(compareAt ? { compareAtMinor: compareAt.total } : {}),
      },
      kind:
        item.kind === 'physical' ||
        item.kind === 'digital' ||
        item.kind === 'gift_card' ||
        item.kind === 'service'
          ? item.kind
          : item.requiresShipping === false
            ? 'digital'
            : 'physical',
      removable: false,
      editableQuantity: false,
      // SF 7 task 6: the note travels onto the confirmation and the detail.
      ...(item.isGift ? { isGift: true } : {}),
      ...(item.giftMessage ? { giftMessage: item.giftMessage } : {}),
      ...(item.isGiftWrap ? { isGiftWrap: true } : {}),
      ...(item.giftWrapParentId
        ? { giftWrapParentId: item.giftWrapParentId }
        : {}),
    }
  })

  const total = price(order.grandTotalDecimal)
  const shipping = toAddress(order.shippingAddress)
  const billing = toAddress(order.billingAddress)
  const discount = some(order.discountTotalDecimal)
  const delivery = some(order.shippingTotalDecimal)
  const tax = some(order.taxTotalDecimal)
  // DS 18
  const window = toDelivery(order)
  const cancellationRequest = toCancellationRequest(order.cancellationRequest)
  // SF 5: the code comes through only when the server sent one — it answers
  // one on a customer's own read of a `ready` collection and nowhere else.
  const pickup = toOrderPickup(order.pickup)
  const taxBreakdown = toTaxBreakdownView(order.taxBreakdown)
  const bookings = (order.bookings ?? []).flatMap(booking => {
    const { id, startsAt, endsAt } = booking
    // SF 20 (W18): each visit shows its own status. One the storefront does
    // not know is left off rather than shown as something it is not.
    const status = VISIT_STATUS[booking.status ?? '']
    if (
      !id ||
      !status ||
      !startsAt ||
      !endsAt ||
      Number.isNaN(Date.parse(startsAt)) ||
      Number.isNaN(Date.parse(endsAt))
    )
      return []
    const priceValue = price(booking.unitPriceDecimal)
    const visit = {
      bookingId: id,
      variantId: '',
      serviceTitle: booking.serviceTitle ?? '',
      resourceName: booking.resourceName ?? '',
      startsAt,
      endsAt,
      timezone: booking.timezone || 'UTC',
      priceMinor: priceValue.amountMinor,
      currency: priceValue.currency,
    }
    return [
      {
        id: visit.bookingId,
        serviceTitle: visit.serviceTitle,
        resourceName: visit.resourceName,
        startsAt: visit.startsAt,
        endsAt: visit.endsAt,
        timezone: visit.timezone,
        status,
        price: priceValue,
        canReschedule: false,
        canCancel: false,
        // A calendar file only for a visit that is still going to happen.
        ...(status === 'held' || status === 'confirmed'
          ? { icsHref: visitIcsHref(visit, order.createdAt || visit.startsAt) }
          : {}),
      },
    ]
  })

  return {
    order: {
      id: order.id ?? '',
      number: order.orderNumber || order.id || '',
      date: order.createdAt ?? '',
      status: STATUS[order.status ?? ''] ?? 'open',
      paymentStatus: PAYMENT[order.paymentStatus ?? ''] ?? 'awaiting',
      fulfillmentStatus:
        FULFILMENT[order.fulfillmentStatus ?? ''] ?? 'unfulfilled',
      total,
      thumbnails: lines.slice(0, 4).map(line => line.image),
      lines,
      ...(bookings.length > 0 ? { bookings } : {}),
      ...(appointmentsOnly(lines)
        ? {
            appointments: (() => {
              const status = appointmentStatus(bookings)
              return status ? { status } : {}
            })(),
          }
        : {}),
      ...(order.refundsDue &&
      order.refundsDue.count &&
      order.refundsDue.count > 0
        ? { refundPending: true }
        : {}),
      timeline: [],
      ...(shipping ? { shipping } : {}),
      ...(billing ? { billing } : {}),
      shipments: [],
      actions: [],
      ...(window ? { delivery: window } : {}),
      ...(cancellationRequest ? { cancellationRequest } : {}),
      ...(pickup ? { pickup } : {}),
    },
    totals: {
      subtotal: price(order.subtotalDecimal),
      ...(discount ? { discount } : {}),
      ...(delivery ? { shipping: delivery } : {}),
      ...(tax ? { tax } : {}),
      total,
      currency,
      notes: [],
    },
    ...(taxBreakdown ? { taxBreakdown } : {}),
  }
}

interface WireFulfillmentItem {
  orderItemId?: string
  quantity?: number
  /** B424: what an item is, so one that holds no order line is named. */
  title?: string
  sku?: string
  productVariantId?: string
}

interface WireFulfillmentLabel {
  id?: string
  trackingNumber?: string
  trackingUrl?: string
  carrierCode?: string
  trackingStatus?: string
}

interface WireShipmentEvent {
  id?: string
  occurredAt?: string
  status?: string
  message?: string
  city?: string
  region?: string
  country?: string
  source?: string
  /** B480: the IANA zone the scan happened in. */
  zone?: string
}

export interface WireFulfillment {
  id?: string
  status?: string
  estimatedDeliveryFrom?: string
  estimatedDeliveryTo?: string
  estimateSource?: string
  trackingStatus?: string
  deliveredAt?: string
  items?: WireFulfillmentItem[]
  labels?: WireFulfillmentLabel[]
  events?: WireShipmentEvent[]
  /** B434: "exchange" or "claim" when it is sent for that case. */
  origin?: string
}

export interface WireOrderEditChange {
  id?: string
  type?: string
  lineTitle?: string
  quantityBefore?: number
  quantityAfter?: number
  unitPriceBeforeDecimal?: string
  unitPriceAfterDecimal?: string
}

export interface WireOrderEditDecision {
  id?: string
  orderId?: string
  status?: string
  currencyCode?: string
  subtotalDecimal?: string
  discountTotalDecimal?: string
  shippingTotalDecimal?: string
  taxTotalDecimal?: string
  totalDecimal?: string
  differenceDueDecimal?: string
  failureCode?: string
  failureMessage?: string
  changes?: WireOrderEditChange[]
  /** Tax task 26: on the shopper's own edit read (`GetMyOrderEdit`). */
  taxBreakdown?: WireTaxBreakdown
}

export interface OrderEditDecisionModel {
  id: string
  orderId: string
  status: string
  currency: string
  preview: {
    subtotal: string
    discountTotal: string
    shippingTotal: string
    taxTotal: string
    total: string
    differenceDue: string
  }
  changes: {
    id: string
    kind: string
    title: string
    quantityBefore: number
    quantityAfter: number
    unitPriceBefore?: string
    unitPriceAfter?: string
  }[]
  failureCode?: string
  failureMessage?: string
  /** Tax task 27: the shared breakdown view; absent without a snapshot. */
  taxBreakdown?: TaxBreakdownView
}

/** Tax task 27: an order view plus the accepted snapshot's breakdown, as the
 * shared view. Absent without an accepted snapshot. */
export interface WithTaxBreakdown {
  taxBreakdown?: TaxBreakdownView
}

const TRACKING = new Set<TrackingStatus>([
  'unknown',
  'pre_transit',
  'in_transit',
  'out_for_delivery',
  'available_for_pickup',
  'delivered',
  'return_to_sender',
  'failure',
  'cancelled',
])

const SOURCES = new Set(['promise', 'merchant', 'carrier'])

function toTracking(status: string | undefined): TrackingStatus {
  return TRACKING.has(status as TrackingStatus)
    ? (status as TrackingStatus)
    : 'unknown'
}

/** A link a shopper is sent to only when it is `https:`. */
const HTTPS_URL = /^https:\/\/[^\s/?#]+[^\s]*$/i

function secureUrl(url: string | undefined): string | undefined {
  return url && HTTPS_URL.test(url) ? url : undefined
}

const instant = (value: string | undefined) =>
  value && !Number.isNaN(Date.parse(value)) ? value : undefined

function toEvents(events: WireShipmentEvent[] = []): ShipmentEventModel[] {
  return events
    .flatMap((event): ShipmentEventModel[] => {
      const at = instant(event.occurredAt)
      if (!at) return []
      const place = formatEventPlace(event)
      return [
        {
          id: event.id ?? at,
          at,
          status: toTracking(event.status),
          ...(event.message ? { message: event.message } : {}),
          ...(place ? { place } : {}),
          source: event.source === 'merchant' ? 'merchant' : 'carrier',
          // B480: shown on the clock where it happened.
          ...(event.zone ? { zone: event.zone } : {}),
        },
      ]
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

function toDeliveryTracking(
  fulfillment: WireFulfillment
): DeliveryTrackingModel {
  const from = fulfillment.estimatedDeliveryFrom ?? ''
  const to = fulfillment.estimatedDeliveryTo ?? ''
  const source = fulfillment.estimateSource ?? ''
  const deliveredAt = instant(fulfillment.deliveredAt)
  return {
    id: fulfillment.id ?? '',
    status: toTracking(fulfillment.trackingStatus),
    ...(ISO_DATE.test(from) && ISO_DATE.test(to)
      ? { estimate: { from, to } }
      : {}),
    ...(SOURCES.has(source)
      ? {
          estimateSource: source as DeliveryTrackingModel['estimateSource'],
        }
      : {}),
    ...(deliveredAt ? { deliveredAt } : {}),
    parcels: (fulfillment.labels ?? []).map(label => {
      const carrier = carrierName(label.carrierCode)
      const trackingUrl = secureUrl(label.trackingUrl)
      return {
        id: label.id ?? '',
        ...(carrier ? { carrier } : {}),
        ...(label.trackingNumber
          ? { trackingNumber: label.trackingNumber }
          : {}),
        ...(trackingUrl ? { trackingUrl } : {}),
        status: toTracking(label.trackingStatus),
      }
    }),
    events: toEvents(fulfillment.events),
    // B434: an exchange's replacement holds no order line; the server names it
    // (B424), and it is kept by that name rather than dropped.
    items: (fulfillment.items ?? []).flatMap(item => {
      if ((item.quantity ?? 0) < 1) return []
      if (item.orderItemId) {
        return [{ lineId: item.orderItemId, quantity: item.quantity! }]
      }
      const title = item.title?.trim()
      return title
        ? [
            {
              lineId: item.productVariantId ?? '',
              quantity: item.quantity!,
              title,
            },
          ]
        : []
    }),
    ...(fulfillment.origin === 'exchange' || fulfillment.origin === 'claim'
      ? { forCase: fulfillment.origin }
      : {}),
  }
}

export function toOrderDetail(
  order: WireOrder,
  fulfillments: WireFulfillment[],
  lang?: string
): OrderDetailModel & WithTaxBreakdown {
  const { order: model, taxBreakdown } = toOrderConfirmation(order, lang)
  // B1043: an appointment is not delivered, so there is nothing to follow.
  const deliveries = model.appointments
    ? []
    : fulfillments.map(toDeliveryTracking)

  // The order is delivered when every delivery is; the day is the last one's.
  const days = deliveries.map(delivery => delivery.deliveredAt)
  const allDelivered =
    deliveries.length > 0 &&
    deliveries.every(delivery => delivery.status === 'delivered') &&
    days.every(Boolean)
  const lastDay = allDelivered
    ? (days as string[]).sort((a, b) => Date.parse(b) - Date.parse(a))[0]
    : undefined

  return {
    ...model,
    ...(model.delivery && lastDay
      ? { delivery: { ...model.delivery, deliveredAt: lastDay } }
      : {}),
    deliveries,
    ...(taxBreakdown ? { taxBreakdown } : {}),
  }
}

/** Keep the server's exact decimal strings; this adapter performs no pricing. */
export function toOrderEditDecision(
  edit: WireOrderEditDecision
): OrderEditDecisionModel {
  const taxBreakdown = toTaxBreakdownView(edit.taxBreakdown)
  return {
    id: edit.id ?? '',
    orderId: edit.orderId ?? '',
    status: edit.status ?? '',
    currency: (edit.currencyCode || 'EUR').toUpperCase(),
    preview: {
      subtotal: edit.subtotalDecimal ?? '0',
      discountTotal: edit.discountTotalDecimal ?? '0',
      shippingTotal: edit.shippingTotalDecimal ?? '0',
      taxTotal: edit.taxTotalDecimal ?? '0',
      total: edit.totalDecimal ?? '0',
      differenceDue: edit.differenceDueDecimal ?? '0',
    },
    changes: (edit.changes ?? []).map(change => ({
      id: change.id ?? '',
      kind: change.type ?? '',
      title: change.lineTitle ?? '',
      quantityBefore: change.quantityBefore ?? 0,
      quantityAfter: change.quantityAfter ?? 0,
      ...(change.unitPriceBeforeDecimal
        ? { unitPriceBefore: change.unitPriceBeforeDecimal }
        : {}),
      ...(change.unitPriceAfterDecimal
        ? { unitPriceAfter: change.unitPriceAfterDecimal }
        : {}),
    })),
    ...(edit.failureCode ? { failureCode: edit.failureCode } : {}),
    ...(edit.failureMessage ? { failureMessage: edit.failureMessage } : {}),
    ...(taxBreakdown ? { taxBreakdown } : {}),
  }
}

/**
 * One order in the account list (`customers/v1 ListMyOrders`). The same
 * mapping as the detail, less what a row does not show; a listed order carries
 * no fulfilments, so the delivery line is the order's own window.
 */
export function toOrderRow(order: WireOrder): OrderRowModel {
  const { order: model } = toOrderConfirmation(order)
  return {
    id: model.id,
    number: model.number,
    date: model.date,
    status: model.status,
    paymentStatus: model.paymentStatus,
    fulfillmentStatus: model.fulfillmentStatus,
    total: model.total,
    thumbnails: model.thumbnails,
    ...(model.delivery ? { delivery: model.delivery } : {}),
    ...(model.cancellationRequest
      ? { cancellationRequest: model.cancellationRequest }
      : {}),
    ...(model.pickup ? { pickup: model.pickup } : {}),
    ...(model.appointments ? { appointments: model.appointments } : {}),
  }
}

/**
 * What the customer may still do with their order (the page renders, the app
 * decides — `OrderDetailModel.actions`).
 *
 * - `cancel` is a request to the shop (Phase 72), offered while the order is
 *   open, nothing has left, and no request is open or already approved. After
 *   a decline they may ask again; the server has the last word either way.
 * - `return` is never offered: `orders/v1 CreateReturn` needs `order:write`,
 *   which the storefront's key does not hold, and `customers/v1` has no
 *   customer-scoped return (SF 3 open question 1). Claims and exchanges have
 *   their own routes; see `afterSale`.
 * - `reorder` ("order these again", `cart/v1 ReorderToCart`, task 10) is
 *   offered on any order with lines, whatever became of it: the RPC reads only
 *   the customer's own order and answers line by line — a gift card, a booking
 *   or a raffle win comes back `not_reorderable`, which the page then names.
 *   The order model only tells physical from digital, so deciding per line
 *   here would be a guess the backend already makes properly. An order of
 *   appointments only is the one case the model does know (B1043): there is
 *   nothing in it to put in a cart, so it is not offered.
 */
export function customerOrderActions(
  order: OrderDetailModel
): OrderDetailModel['actions'] {
  const asked = order.cancellationRequest?.state
  const cancellable =
    order.status === 'open' &&
    order.fulfillmentStatus === 'unfulfilled' &&
    asked !== 'open' &&
    asked !== 'approved'
  return [
    ...(cancellable ? (['cancel'] as const) : []),
    ...(order.lines.length > 0 && !appointmentsOnly(order.lines)
      ? (['reorder'] as const)
      : []),
  ]
}

/**
 * Whether the order's claim and exchange routes are offered: once something
 * has been sent, and never on a cancelled or archived order.
 */
export function afterSale(order: OrderDetailModel): boolean {
  return (
    order.status !== 'cancelled' &&
    order.status !== 'archived' &&
    order.fulfillmentStatus !== 'unfulfilled'
  )
}
