import type {
  AppliedPromoCode,
  CartLineKind,
  CartLineModel,
  CartModel,
  FreeShippingModel,
  PriceModel,
  PromoNotice,
  ShippingOptionModel,
  VoucherNote,
} from '@paakd/design'

import {
  toTaxBreakdownView,
  type TaxBreakdownView,
  type WireTaxBreakdown,
} from '@paakd/actions/tax'

import { productHref } from '../../lib/product-href'

/**
 * adapters.ts — the wire cart as the cart page renders it
 * (DS Phase 10, task 04).
 *
 * Two things this has to supply:
 *
 *  - **an image and a link per line.** `LineItem` carries a thumbnail path and
 *    the ids, not a URL or dimensions.
 *  - **the totals, when the server does not send them.** `Cart.totals` is new:
 *    the message had existed since the cart phases and nothing ever returned
 *    it, so every caller summed the lines instead — which silently drops
 *    discounts, tax, shipping and gift-card credit, because none of those live
 *    on a line. This phase added the field and populated it. The sum survives
 *    as a fallback for a response without totals, and only that path carries
 *    the note saying the number is provisional.
 */

/** A 1:1 grey square, so a line with no thumbnail still lays out. */
const PLACEHOLDER = '/images/placeholder.svg'

interface WireTimestamp {
  seconds?: bigint | number
  nanos?: number
}

interface WireLineItem extends WireGiftMarks {
  id?: string
  variantId?: string
  productId?: string
  title?: string
  sku?: string
  thumbnail?: string
  quantity?: number
  unitPrice?: bigint | number
  /** B669: the compare-at ("was") unit price; 0 is none. Display only. */
  compareAtUnitPrice?: bigint | number
  subtotal?: bigint | number
  total?: bigint | number
  requiresShipping?: boolean
  isGiftCard?: boolean
  kind?: string
  hypeEventId?: string
  hypeClaimExpiresAt?: WireTimestamp
  // SF 6 task 4 — who a gift-card line's card goes to (Phase 43).
  giftRecipient?: WireGiftRecipient
  // SF 6 task 6 — the slot a service line holds (Phase 44).
  booking?: WireBookingSummary
  /**
   * B728: `CartItemStatus` on a cart with a stock hold — 1 AVAILABLE,
   * 2 OUT_OF_STOCK; 0 (or absent) says nothing.
   */
  status?: number
  /** B728: on an OUT_OF_STOCK line, how many the shopper could have. */
  availableQuantity?: number
  /** B731: on an AVAILABLE line, how many are left when that is low. */
  lowStockRemaining?: number
}

/** `cart/v1` `BookingSummary`: a display snapshot of the held slot. */
interface WireBookingSummary {
  id?: string
  offeringId?: string
  resourceName?: string
  serviceTitle?: string
  startsAt?: WireTimestamp
  endsAt?: WireTimestamp
  timezone?: string
  holdExpiresAt?: WireTimestamp
  /** false = "any professional": the shop chose who. */
  resourceWasRequested?: boolean
}

interface WireGiftRecipient {
  email?: string
  name?: string
  message?: string
  deliverAt?: WireTimestamp
}

/** A line's gift marks (`LineItem` 25–30, Phase 93). */
interface WireGiftMarks {
  isGift?: boolean
  giftMessage?: string
  giftWrapRequested?: boolean
  isGiftWrap?: boolean
  giftWrapParentId?: string
  giftWrapExcluded?: boolean
}

interface WireTotals {
  subtotal?: bigint | number
  discountTotal?: bigint | number
  taxTotal?: bigint | number
  shippingTotal?: bigint | number
  shippingSubtotal?: bigint | number
  shippingDiscountTotal?: bigint | number
  giftCardTotal?: bigint | number
  total?: bigint | number
  originalTotal?: bigint | number
  /** Phase 121: the tax is inside the prices, not added on top. */
  taxInclusive?: boolean
}

/** One line's answer in a promotion's coverage (`LineCoverage`, Phase 118). */
interface WireLineCoverage {
  lineItemId?: string
  covered?: boolean
  reason?: string
}

/** A promotion on the cart (`Cart.cart_promotions`); automatic ones have no code. */
interface WirePromotion {
  id?: string
  code?: string
  type?: string
  // Phase 118.
  amount?: bigint | number
  coverage?: WireLineCoverage[]
  appliesTo?: string
  shippingAmount?: bigint | number
  shippingPending?: boolean
}

/** A code the cart's last change removed (`DroppedPromotion`, Phase 118). */
interface WireDroppedPromotion {
  code?: string
  reason?: string
}

/** A gift card or store credit on the cart (`Cart.credit_lines`, SF 7). */
interface WireCreditLine {
  code?: string
  kind?: string
  amount?: bigint | number
  currencyCode?: string
  /** Task 39: minor units kept on the card or account for the card minimum. */
  keptBack?: bigint | number
  /** Task 39: the provider minimum that was kept back for, minor units. */
  minimumCharge?: bigint | number
}

export interface WireCart {
  id?: string
  currencyCode?: string
  /**
   * B692: the delivery chosen for the cart (`Cart.shipping_methods`). Once
   * there is one, the summary has a delivery line, "Free" at zero.
   */
  shippingMethods?: readonly { id?: string }[]
  items?: WireLineItem[]
  totals?: WireTotals
  cartPromotions?: WirePromotion[]
  creditLines?: WireCreditLine[]
  /** `Cart.points_preview`: what the cart would earn, for a signed-in shopper. */
  pointsPreview?: bigint | number
  // Phase 118.
  /** 0 means the response did not read the limit, never "none allowed". */
  voucherLimit?: number
  droppedPromotions?: WireDroppedPromotion[]
  /** B730: the cart's stock hold session; absent before the cart page. */
  stockHold?: { heldUntil?: WireTimestamp; lapsed?: boolean }
  /** Attributes written by checkout UI extensions, grouped by handle. */
  extensionAttributes?: Record<string, { values?: Record<string, string> }>
  /** Tax task 26: the accepted snapshot's customer-safe breakdown (`GetCart`). */
  taxBreakdown?: WireTaxBreakdown
}

const minor = (value: bigint | number | undefined): number =>
  value === undefined ? 0 : Number(value)

/** Protobuf timestamps arrive as `{ seconds, nanos }`; the design package takes
 * an ISO instant. */
const instant = (value: WireTimestamp | undefined): string | undefined => {
  // `seconds` is an `int64`, so it decodes to a bigint. Tested for null-ness
  // rather than truthiness — a hold expiring at the epoch is still a value —
  // and without a `0n` literal, which this app's target cannot parse.
  if (value?.seconds === undefined || value.seconds === null) {
    return undefined
  }
  const millis =
    Number(value.seconds) * 1000 + Math.floor((value.nanos ?? 0) / 1e6)
  return new Date(millis).toISOString()
}

const KINDS = new Set<CartLineKind>([
  'physical',
  'digital',
  'gift_card',
  'service',
])

/** `is_gift_card` wins over `kind`, and an unrecognised kind is physical: a new
 * server enum should not blank the cart. */
const lineKind = (item: WireLineItem): CartLineKind => {
  if (item.isGiftCard) return 'gift_card'
  const kind = (item.kind ?? '') as CartLineKind
  return KINDS.has(kind) ? kind : 'physical'
}

/**
 * SF 6 task 4 — a gift-card line's recipient, as the cart line and its
 * `GiftRecipientField` read it. The day is read back as its UTC date: the
 * storefront sends a chosen day as noon UTC (`@paakd/actions`
 * `gift-card-recipient.ts`, which has no read of the shop's timezone), so
 * this is the day the shopper chose. No email is no recipient — the line the
 * checkout sends the shopper back to.
 */
const giftRecipientOf = (
  item: WireLineItem
): CartLineModel['giftRecipient'] => {
  const recipient = item.giftRecipient
  if (lineKind(item) !== 'gift_card' || !recipient?.email) return undefined
  const deliverAt = instant(recipient.deliverAt)?.slice(0, 10)
  return {
    email: recipient.email,
    ...(recipient.name ? { name: recipient.name } : {}),
    ...(recipient.message ? { message: recipient.message } : {}),
    ...(deliverAt ? { deliverAt } : {}),
  }
}

/**
 * SF 6 task 6 — a service line's slot, as `CartLine` and its `HoldCountdown`
 * read it. The times stay instants read in the venue's zone (the cart never
 * converts); a line with no zone is read in UTC, never the browser's. The
 * professional is named only when the shopper chose them — for "any" the
 * shop picked, and `CartLineBooking` leaves the name out.
 */
const bookingOf = (item: WireLineItem): CartLineModel['booking'] => {
  const booking = item.booking
  const startsAt = instant(booking?.startsAt)
  if (!booking || !startsAt) return undefined
  const holdExpiresAt = instant(booking.holdExpiresAt)
  return {
    startsAt,
    endsAt: instant(booking.endsAt) ?? startsAt,
    timezone: booking.timezone || 'UTC',
    ...(booking.resourceWasRequested && booking.resourceName
      ? { resourceName: booking.resourceName }
      : {}),
    ...(holdExpiresAt ? { holdExpiresAt } : {}),
  }
}

/** Where a booked line came from: its product and the option booked. */
export interface BookedLineRef {
  productId: string
  /** Empty when the line carries no booking (it should not happen). */
  offeringId: string
}

/**
 * SF 6 task 6 — which product and option each booked line was booked from,
 * by line id: a line whose hold lapsed is rebooked from that product's slot
 * picker, and the option names the payment policy the cart states.
 */
export function bookedLineRefs(cart: WireCart): Record<string, BookedLineRef> {
  const refs: Record<string, BookedLineRef> = {}
  for (const item of cart.items ?? []) {
    if (lineKind(item) === 'service' && item.id && item.productId) {
      refs[item.id] = {
        productId: item.productId,
        offeringId: item.booking?.offeringId ?? '',
      }
    }
  }
  return refs
}

/** `cart/v1` `CartItemStatus.OUT_OF_STOCK` (B728). */
const OUT_OF_STOCK = 2

const toLine = (
  item: WireLineItem,
  currency: string,
  lang: string | undefined
): StorefrontCartLine => {
  const title = item.title ?? ''
  const claimExpiresAt = instant(item.hypeClaimExpiresAt)
  const giftRecipient = giftRecipientOf(item)
  const booking = bookingOf(item)
  const quantity = item.quantity ?? 1
  const unitMinor = minor(item.unitPrice)
  // B669: the compare-at ("was") price, struck through on the cart page, the
  // mini cart and the checkout summary (each draws the line total). Only when
  // it is above the price; the line is charged the price.
  const wasUnit = minor(item.compareAtUnitPrice)
  const compareAt = wasUnit > unitMinor ? wasUnit : undefined

  return {
    id: item.id ?? '',
    variantId: item.variantId ?? '',
    // SF 24 (W44): what the mini-cart's cross-sell is served for.
    ...(item.productId ? { productId: item.productId } : {}),
    title,
    image: {
      src: item.thumbnail || PLACEHOLDER,
      alt: title,
      width: 96,
      height: 96,
    },
    // SF 16 task 8: the product page, on this line's variant.
    href: productHref(lang, item.productId, item.variantId),
    quantity,
    unitPrice: {
      amountMinor: unitMinor,
      currency,
      ...(compareAt ? { compareAtMinor: compareAt } : {}),
    },
    lineTotal: {
      amountMinor: minor(item.total ?? item.subtotal),
      currency,
      ...(compareAt ? { compareAtMinor: compareAt * quantity } : {}),
    },
    kind: lineKind(item),
    // SF 7 task 6: the gift marks (Phase 93). A wrap line is a charge the
    // shopper neither removes nor re-counts; its parent's options do.
    ...(item.isGift ? { isGift: true } : {}),
    ...(item.giftMessage ? { giftMessage: item.giftMessage } : {}),
    ...(item.giftWrapRequested ? { giftWrapRequested: true } : {}),
    ...(item.isGiftWrap ? { isGiftWrap: true } : {}),
    ...(item.giftWrapParentId
      ? { giftWrapParentId: item.giftWrapParentId }
      : {}),
    ...(item.giftWrapExcluded ? { giftWrapExcluded: true } : {}),
    removable: !item.isGiftWrap,
    // A booking's party is its quantity, fixed when the slot was taken.
    editableQuantity:
      !item.isGiftCard && !item.isGiftWrap && lineKind(item) !== 'service',
    // DS 17: "Change option" (Baymard C23) — only a line whose product the
    // cart names, and never a gift card (its variant is its amount), a
    // booking (its slot) or a line a hype claim holds for this one variant.
    editableVariant:
      Boolean(item.productId) &&
      (lineKind(item) === 'physical' || lineKind(item) === 'digital') &&
      !item.hypeEventId &&
      !claimExpiresAt,
    ...(item.sku ? { subtitle: item.sku } : {}),
    ...(claimExpiresAt ? { claimExpiresAt } : {}),
    ...(giftRecipient ? { giftRecipient } : {}),
    ...(booking ? { booking } : {}),
    // B728: a line whose stock ran out stays, marked, and blocks the checkout.
    ...(item.status === OUT_OF_STOCK
      ? {
          checkoutBlocked: {
            available: Math.max(0, Number(item.availableQuantity ?? 0)),
          },
        }
      : Number(item.lowStockRemaining ?? 0) > 0
        ? // B731: "Only 3 left", counting what the shopper holds.
          {
            availability: {
              status: 'low_stock' as const,
              count: Number(item.lowStockRemaining),
            },
          }
        : {}),
  }
}

/**
 * SF 7 task 4: the design model plus what the storefront alone shows — the
 * store credit applied to the cart, read from its `store_credit` credit line.
 * A `CartModel` everywhere a `CartModel` is wanted; the extra row rides along.
 */
/** SF 7 task 6: a line plus what only the storefront reads from the wire. */
export type StorefrontCartLine = CartLineModel & {
  /** `gift_wrap_requested`: what this line asked for. */
  giftWrapRequested?: boolean
  /** SF 24: the line's product (`prd_…`), which the design's line omits. */
  productId?: string
}

/** SF 15: the design's totals, plus what vouchers took off the delivery fee. */
export type StorefrontCartTotals = CartModel['totals'] & {
  deliveryDiscount?: { amountMinor: number; currency: string }
}

export type StorefrontCartModel = Omit<CartModel, 'totals'> & {
  totals: StorefrontCartTotals
  storeCredit?: { amountMinor: number; currency: string }
  /**
   * Integrate-tax-providers task 39 (PRD-Q38): the credit kept on the gift
   * card or account so the card pays nothing or at least `minimum`. Absent
   * when nothing was kept back.
   */
  creditKeptBack?: {
    kept: { amountMinor: number; currency: string }
    minimum: { amountMinor: number; currency: string }
  }
  /** SF 7 task 5: the points this cart would earn; absent for a guest. */
  pointsPreview?: number
  // SF 15.
  /**
   * What the limit on vouchers did to the cart's last change, for the code
   * field. It rides the model so that the next cart — the answer to the
   * shopper's next edit — replaces it.
   */
  promoNotice?: PromoNotice
  /** The codes the last change took off, each with the server's reason. */
  droppedVouchers?: { code: string; reason: string }[]
  /**
   * B728: the cart's stock hold had run out before this answer — the shopper
   * was away for 30 minutes — and the cart was checked again.
   */
  stockLapsed?: boolean
  extensionAttributes?: Record<string, Record<string, string>>
  /**
   * Tax task 27: the accepted snapshot's breakdown, as the shared view —
   * decimal text, the server's labels, and `pending`/`unavailable` kept apart
   * from a known zero. Absent without an accepted snapshot; the totals above
   * stay what the summary shows until the breakdown block reads this.
   */
  taxBreakdown?: TaxBreakdownView
}

// SF 15 / Phase 118 — vouchers.

/**
 * An id without its prefix, in lower case: `lit_01HZ…` and `01hz…` are one
 * line. A coverage entry and a cart line are written by different code on
 * the server, and nothing promises they spell an id the same way.
 */
const bareId = (id: string | undefined): string =>
  (id ?? '').replace(/^[a-z]{2,4}_/i, '').toLowerCase()

const SCOPES = new Set(['items', 'items_and_shipping', 'shipping'])

/** The promotions the shopper entered: an automatic one has no code. */
const codePromotions = (cart: WireCart): WirePromotion[] =>
  (cart.cartPromotions ?? []).filter(promotion => Boolean(promotion?.code))

/**
 * By line id (bare): the vouchers on the cart that do not cover the line,
 * each with the server's reason. A reason this storefront does not know is
 * passed through; the design package says the generic sentence for it.
 */
export function toVoucherNotes(cart: WireCart): Map<string, VoucherNote[]> {
  const notes = new Map<string, VoucherNote[]>()
  for (const promotion of codePromotions(cart)) {
    for (const entry of promotion.coverage ?? []) {
      if (entry?.covered !== false || !entry.reason) continue
      const line = bareId(entry.lineItemId)
      if (!line) continue
      const list = notes.get(line) ?? []
      list.push({ code: promotion.code!, reason: entry.reason })
      notes.set(line, list)
    }
  }
  return notes
}

/**
 * The codes on the cart as the summary and the field show them. A field the
 * server did not send is left out, so a cart from before Phase 118 maps to
 * `{ code }` and nothing else.
 */
export function toAppliedCodes(
  cart: WireCart,
  currency: string
): AppliedPromoCode[] {
  const lines = new Set((cart.items ?? []).map(item => bareId(item.id)))
  return codePromotions(cart).map(promotion => {
    const coverage = (promotion.coverage ?? []).filter(entry =>
      lines.has(bareId(entry?.lineItemId))
    )
    const scope = promotion.appliesTo ?? ''
    return {
      code: promotion.code!,
      ...(minor(promotion.amount) > 0
        ? { amount: { amountMinor: minor(promotion.amount), currency } }
        : {}),
      ...(minor(promotion.shippingAmount) > 0
        ? {
            shippingAmount: {
              amountMinor: minor(promotion.shippingAmount),
              currency,
            },
          }
        : {}),
      ...(promotion.shippingPending ? { shippingPending: true } : {}),
      ...(SCOPES.has(scope)
        ? { appliesTo: scope as NonNullable<AppliedPromoCode['appliesTo']> }
        : {}),
      ...(coverage.length > 0
        ? {
            coveredCount: coverage.filter(entry => entry.covered === true)
              .length,
            lineCount: lines.size,
          }
        : {}),
    }
  })
}

/** The codes the cart's last change removed, and the notice that says so. */
function toDropped(cart: WireCart): {
  droppedVouchers?: { code: string; reason: string }[]
  promoNotice?: PromoNotice
} {
  const dropped = (cart.droppedPromotions ?? [])
    .filter(entry => Boolean(entry?.code))
    .map(entry => ({ code: entry.code!, reason: entry.reason ?? '' }))
  if (dropped.length === 0) return {}
  const limit = cart.voucherLimit ?? 0
  const byLimit =
    limit > 0 &&
    dropped.every(entry => entry.reason === 'voucher_limit_reached')
  return {
    droppedVouchers: dropped,
    promoNotice: {
      kind: 'dropped',
      codes: dropped.map(entry => entry.code),
      ...(byLimit ? { limit } : {}),
    },
  }
}

/**
 * `lang` prefixes each line's product link (SF 16 task 8); the routes and the
 * server actions pass the shopper's (`requestLang()` for an action).
 */
export function toCartModel(
  cart: WireCart,
  lang?: string
): StorefrontCartModel {
  const currency = (cart.currencyCode || 'GBP').toUpperCase()
  const items = cart.items ?? []
  const notes = toVoucherNotes(cart)
  const lines = items.map(item => {
    const line = toLine(item, currency, lang)
    const voucherNotes = notes.get(bareId(item.id))
    return voucherNotes ? { ...line, voucherNotes } : line
  })
  const summed = lines.reduce(
    (running, line) => running + line.lineTotal.amountMinor,
    0
  )

  const wire = cart.totals
  const price = (value: bigint | number | undefined) => ({
    amountMinor: minor(value),
    currency,
  })

  // SF 7 task 4: the store credit on the cart, as one row (a customer has
  // one account per currency, so at most one line).
  const creditLine = (cart.creditLines ?? []).find(
    line => line?.kind === 'store_credit' && minor(line.amount) > 0
  )
  const storeCredit = creditLine ? price(creditLine.amount) : undefined
  // B623: the server's `gift_card_total` counts every credit line, store
  // credit included, so the summary's "Gift card" row is that total less the
  // store credit, and the store credit gets its own row.
  const storeCreditMinor = (cart.creditLines ?? [])
    .filter(line => line?.kind === 'store_credit')
    .reduce((sum, line) => sum + Math.abs(minor(line?.amount)), 0)
  const giftCardMinor = Math.max(
    0,
    minor(wire?.giftCardTotal) - storeCreditMinor
  )
  // Task 39: everything kept back across the lines, and the minimum it was
  // kept for (one provider minimum per cart currency).
  const keptBackMinor = (cart.creditLines ?? []).reduce(
    (sum, line) => sum + Math.max(0, minor(line?.keptBack)),
    0
  )
  const minimumMinor = (cart.creditLines ?? []).reduce(
    (most, line) => Math.max(most, minor(line?.minimumCharge)),
    0
  )

  // Presence, not truthiness: a cart of free items legitimately totals zero,
  // and `!total` would send it down the fallback path.
  const served = wire?.total !== undefined
  const deliveryDiscount = Math.min(
    minor(wire?.shippingDiscountTotal),
    minor(wire?.shippingSubtotal)
  )

  const taxBreakdown = toTaxBreakdownView(cart.taxBreakdown)

  return {
    id: cart.id ?? '',
    lines,
    totals: served
      ? {
          subtotal: price(wire?.subtotal),
          // Each row appears only when there is one: an empty "Discount £0.00"
          // line reads as a failed promotion rather than as no promotion.
          ...(minor(wire?.discountTotal) > 0
            ? { discount: price(wire?.discountTotal) }
            : {}),
          ...(minor(wire?.taxTotal) > 0 ? { tax: price(wire?.taxTotal) } : {}),
          // SF 21 (W27): tax the prices already include is said, not added.
          ...(minor(wire?.taxTotal) > 0 && wire?.taxInclusive === true
            ? { taxIncluded: true }
            : {}),
          // A voucher can take a delivery fee to zero; that still says Free.
          // B692: so does a free option the shopper chose.
          ...(minor(wire?.shippingTotal) > 0 ||
          minor(wire?.shippingSubtotal) > 0 ||
          (cart.shippingMethods ?? []).length > 0
            ? { shipping: price(wire?.shippingTotal) }
            : {}),
          ...(deliveryDiscount > 0
            ? { deliveryDiscount: price(deliveryDiscount) }
            : {}),
          ...(giftCardMinor > 0 ? { giftCard: price(giftCardMinor) } : {}),
          ...(storeCreditMinor > 0
            ? { storeCredit: price(storeCreditMinor) }
            : {}),
          total: price(wire?.total),
          currency,
          notes: [],
        }
      : {
          subtotal: { amountMinor: summed, currency },
          total: { amountMinor: summed, currency },
          currency,
          notes: ['Discounts, tax and delivery are calculated at checkout.'],
        },
    // SF 2: the codes the shopper applied, so each can be seen and removed
    // (C1). An automatic promotion has no code to show or take off.
    // SF 15: each with what it took off and how many lines it covers.
    promoCodes: toAppliedCodes(cart, currency),
    // SF 7: the gift cards the shopper applied, each with what it covers,
    // so a reloaded cart shows them and any one can be taken off by its
    // code. Store credit is its own row on the totals, not a card.
    giftCards: (cart.creditLines ?? [])
      .filter(line => line?.kind === 'gift_card' && Boolean(line.code))
      .map(line => ({ code: line.code!, amount: price(line.amount) })),
    // Only lines that ship make the cart need a delivery step; an empty cart
    // needs none either.
    requiresShipping: items.some(item => item.requiresShipping === true),
    ...(storeCredit ? { storeCredit } : {}),
    ...(keptBackMinor > 0 && minimumMinor > 0
      ? {
          creditKeptBack: {
            kept: price(keptBackMinor),
            minimum: price(minimumMinor),
          },
        }
      : {}),
    ...(minor(cart.pointsPreview) > 0
      ? { pointsPreview: minor(cart.pointsPreview) }
      : {}),
    // SF 15: 0 is "not read".
    ...((cart.voucherLimit ?? 0) > 0
      ? { voucherLimit: cart.voucherLimit }
      : {}),
    ...toDropped(cart),
    ...(cart.stockHold?.lapsed ? { stockLapsed: true } : {}),
    ...(cart.extensionAttributes
      ? {
          extensionAttributes: Object.fromEntries(
            Object.entries(cart.extensionAttributes).map(([handle, group]) => [
              handle,
              { ...group?.values },
            ])
          ),
        }
      : {}),
    ...(taxBreakdown ? { taxBreakdown } : {}),
  }
}

/**
 * What the cart page knows about delivery before checkout (DS Phase 13): the
 * countries the estimator offers, and — once the shopper has estimated — the
 * destination the cart remembers and the options it gets. Options are only
 * carried with a destination: priced for no destination, they are an estimate
 * for nowhere.
 */
export interface CartDelivery {
  countries: { code: string; name: string }[]
  destination?: { countryCode: string; postalCode?: string }
  options?: ShippingOptionModel[]
  freeShipping?: FreeShippingModel
}

/**
 * The estimated delivery row of the cart summary: the cheapest option for the
 * destination (Baymard C5). Nothing without a destination or without options —
 * the summary then keeps its own figures.
 */
export function toShippingEstimate(
  options: ShippingOptionModel[] | undefined,
  countryCode: string | undefined
): { price: PriceModel; countryCode: string } | undefined {
  // SF 5: a collection is a shipping option and a free one, so the cheapest
  // option is not what delivery costs — the row would read "free delivery" for
  // a shop that charges £4.95 to send anything.
  const delivered = (options ?? []).filter(
    option => (option.kind ?? 'delivery') === 'delivery'
  )
  if (!countryCode || delivered.length === 0) return undefined
  const cheapest = delivered.reduce((best, option) =>
    option.price.amountMinor < best.price.amountMinor ? option : best
  )
  return { price: cheapest.price, countryCode }
}

/**
 * SF 5 — the cart's "or collect in store" line: the store that could have this
 * cart ready first, and when.
 *
 * A store that cannot serve the cart is not an offer; one that has to have the
 * goods sent to it is (Phase 86 — a longer wait, and `readyFrom` already counts
 * the days on the van). The sort is the caller's everywhere else, but here the
 * cart is naming one store out of several, so the earliest is the honest one.
 */
export function collectionOffer(
  options: ShippingOptionModel[] | undefined
): { storeName: string; readyFrom: string; timezone: string } | undefined {
  let best:
    | { storeName: string; readyFrom: string; timezone: string }
    | undefined
  for (const option of options ?? []) {
    if (option.kind !== 'pickup') continue
    if (option.availability?.state === 'unavailable') continue
    const store = option.pickupLocation
    if (!store || !option.readyFrom) continue
    if (!best || option.readyFrom < best.readyFrom) {
      best = {
        storeName: store.name,
        readyFrom: option.readyFrom,
        timezone: store.timezone,
      }
    }
  }
  return best
}
