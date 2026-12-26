import {
  MAX_EVENT_LINES,
  CHECKOUT_EVENT_NAMES,
  STOREFRONT_EVENT_NAMES,
  parseCheckoutEvent,
  type CheckoutEventName,
  type CheckoutEventV1,
  type StorefrontEventName,
} from '@paakd/checkout-extension'
import { cachedNumberFormat } from '@paakd/design/intl-cache'

/**
 * events.ts — the checkout's event bus (Phase 131, design §4).
 *
 * The scenes emit after a step's server answer, never on the click's path:
 * `emitCheckoutEvent` validates (no personal field can pass), keeps the event
 * for pixels that start later, and hands it to listeners in a microtask, so
 * nothing a pixel does is awaited. `checkout_started` fires once per page
 * load; `purchase` once per order, marked in sessionStorage.
 */

type Listener = (event: CheckoutEventV1) => void

/**
 * The events kept for a later pixel, with the page they fired on. The bus
 * outlives a client-side navigation (the checkout's router push to its
 * confirmation), and the confirmation's pixels must not get the checkout's
 * events a second time (task 19): only the current page's are replayed.
 */
let buffer: { event: CheckoutEventV1; page: string }[] = []
const listeners = new Set<Listener>()
const firedOnce = new Set<CheckoutEventName>()

const currentPage = (): string => {
  try {
    return globalThis.location?.pathname ?? ''
  } catch {
    return ''
  }
}

export function emitCheckoutEvent(candidate: unknown): boolean {
  const event = parseCheckoutEvent(candidate)
  if (!event) return false
  const page = currentPage()
  buffer = buffer.filter(kept => kept.page === page)
  buffer.push({ event, page })
  // The listeners of this moment: one that comes later gets the event from
  // the replay, not twice.
  const targets = Array.from(listeners)
  queueMicrotask(() => {
    for (const listener of targets) {
      if (!listeners.has(listener)) continue
      try {
        listener(event)
      } catch {
        // A pixel's failure is its own.
      }
    }
  })
  return true
}

/** Listens; the events fired so far on this page come first, once each, in
 * order. */
export function onCheckoutEvent(listener: Listener): () => void {
  return onPixelEvent(listener, new Set<string>(CHECKOUT_EVENT_NAMES))
}

export function onStorefrontEvent(listener: Listener): () => void {
  return onPixelEvent(listener, new Set<string>(STOREFRONT_EVENT_NAMES))
}

function onPixelEvent(
  listener: Listener,
  names: ReadonlySet<string>
): () => void {
  const filtered: Listener = event => {
    if (names.has(event.name)) listener(event)
  }
  const page = currentPage()
  for (const kept of buffer) {
    if (kept.page !== page) continue
    try {
      filtered(kept.event)
    } catch {
      // As above.
    }
  }
  listeners.add(filtered)
  return () => {
    listeners.delete(filtered)
  }
}

/** Emits a page-level event the first time only. */
export function emitOncePerPage(
  name: CheckoutEventName,
  build: () => unknown
): boolean {
  if (firedOnce.has(name)) return false
  firedOnce.add(name)
  return emitCheckoutEvent(build())
}

/** For specs. */
export function resetCheckoutEvents(): void {
  buffer = []
  listeners.clear()
  firedOnce.clear()
}

/** The currency's minor-unit exponent: 2 for EUR, 0 for JPY, 3 for KWD. */
export function currencyExponent(currency: string): number {
  try {
    return (
      cachedNumberFormat('en', {
        style: 'currency',
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2
    )
  } catch {
    return 2
  }
}

/** Minor units to the payload's decimal string, once, with the currency's
 * exponent: 4950 EUR → "49.50". */
export function toMajor(amountMinor: number, currency: string): string {
  const exponent = currencyExponent(currency)
  const negative = amountMinor < 0
  const digits = Math.abs(Math.round(amountMinor))
    .toString()
    .padStart(exponent + 1, '0')
  const whole = exponent ? digits.slice(0, -exponent) : digits
  const fraction = exponent ? `.${digits.slice(-exponent)}` : ''
  return `${negative ? '-' : ''}${whole}${fraction}`
}

const PRODUCT = /^prd_[0-9a-hjkmnp-tv-z]{26}$/
const VARIANT = /^pvr_[0-9a-hjkmnp-tv-z]{26}$/
const ORDER = /^ord_[0-9a-hjkmnp-tv-z]{26}$/

interface Money {
  amountMinor: number
  currency: string
}

export interface EventLine {
  productId?: string
  variantId?: string
  title: string
  quantity: number
  unitPrice: Money
  lineTotal: Money
  kind?: 'booking'
}

export interface EventTotals {
  total: Money
  tax?: Money
  shipping?: Money
  discount?: Money
  currency: string
}

export interface EventContext {
  lines: EventLine[]
  totals: EventTotals
  /** Codes the shopper typed (an automatic promotion is not one). */
  coupons?: string[]
  delivery?: {
    kind: 'delivery' | 'pickup' | 'pickup_point' | 'none'
    option?: string
  }
  /** A payment provider's code. */
  provider?: string
  orderId?: string
}

const PROVIDERS = [
  'stripe',
  'paypal',
  'bank_transfer',
  'manual',
  'pay_in_store',
] as const

const providerOf = (code: string) =>
  (PROVIDERS as readonly string[]).includes(code)
    ? (code as (typeof PROVIDERS)[number])
    : ('other' as const)

const newId = (): string =>
  `evt_${(globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/-/g, '')}`

/** One event from what a checkout scene holds. Lines without a product id
 * are left out; personal data has nowhere to go. */
export function buildCheckoutEvent(
  name: CheckoutEventName,
  context: EventContext,
  now = new Date()
): CheckoutEventV1 {
  const { totals } = context
  const currency = totals.currency
  const money = (value: Money) => toMajor(value.amountMinor, currency)
  return {
    v: 1,
    name,
    id:
      name === 'purchase' && context.orderId
        ? `purchase_${context.orderId}`
        : newId(),
    occurredAt: now.toISOString(),
    currency,
    value: money(totals.total),
    ...(totals.tax ? { tax: money(totals.tax) } : {}),
    ...(totals.shipping ? { shipping: money(totals.shipping) } : {}),
    ...(totals.discount ? { discount: money(totals.discount) } : {}),
    coupons: (context.coupons ?? []).slice(0, 20),
    lines: context.lines
      .filter(line => line.productId && PRODUCT.test(line.productId))
      .slice(0, MAX_EVENT_LINES)
      .map(line => ({
        productId: line.productId!,
        ...(line.variantId && VARIANT.test(line.variantId)
          ? { variantId: line.variantId }
          : {}),
        title: line.title.slice(0, 200),
        quantity: line.quantity,
        unitPrice: money(line.unitPrice),
        total: money(line.lineTotal),
        ...(line.kind ? { kind: line.kind } : {}),
      })),
    ...(context.delivery ? { delivery: context.delivery } : {}),
    ...(context.provider
      ? { payment: { provider: providerOf(context.provider) } }
      : {}),
    ...(context.orderId && ORDER.test(context.orderId)
      ? { order: { id: context.orderId } }
      : {}),
  }
}

export interface StorefrontEventContext {
  route?: string
  product?: { id: string; variantId?: string; title?: string }
  collection?: { id: string; title: string }
  search?: { query: string }
  alert?: CheckoutEventV1['alert']
  lines?: EventLine[]
  totals?: EventTotals
}

/** The stable route shape pixels may receive. It deliberately accepts only a
 * pathname; callers may pass a URL, but its query and fragment are discarded. */
export function routeTemplate(value: string): string {
  const pathname = value.split(/[?#]/, 1)[0] ?? '/'
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 0) return '/'
  const rest = parts.slice(1)
  const dynamic: Record<string, string> = {
    products: '/[lang]/products/[slug]',
    p: '/[lang]/p/[productId]',
    c: '/[lang]/c/[handle]',
    co: '/[lang]/collections/[handle]',
    collections: '/[lang]/collections/[handle]',
  }
  if (rest[0] === 'account' && rest[1] === 'orders' && rest[2]) {
    return '/[lang]/account/orders/[orderId]'
  }
  if (rest[0] && dynamic[rest[0]] && rest[1]) return dynamic[rest[0]]!
  return `/${['[lang]', ...rest].join('/')}`
}

export function buildStorefrontEvent(
  name: StorefrontEventName,
  context: StorefrontEventContext,
  now = new Date()
): CheckoutEventV1 {
  const totals = context.totals ?? {
    total: { amountMinor: 0, currency: 'EUR' },
    currency: 'EUR',
  }
  const base = buildCheckoutEvent(
    'checkout_started',
    {
      lines: context.lines ?? [],
      totals,
    },
    now
  )
  return {
    ...base,
    name,
    ...(context.route ? { route: context.route.slice(0, 200) } : {}),
    ...(context.product ? { product: context.product } : {}),
    ...(context.collection ? { collection: context.collection } : {}),
    ...(context.search
      ? { search: { query: context.search.query.slice(0, 100) } }
      : {}),
    ...(context.alert ? { alert: context.alert } : {}),
  }
}

export function emitStorefrontEvent(
  name: StorefrontEventName,
  context: StorefrontEventContext
): boolean {
  return emitCheckoutEvent(buildStorefrontEvent(name, context))
}

const PURCHASE_MARK = 'paakd_px_purchase:'

/** The purchase, once per order in this browser tab's session. */
export function emitPurchaseOnce(
  context: EventContext & { orderId: string },
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined
): boolean {
  const key = `${PURCHASE_MARK}${context.orderId}`
  try {
    if (storage?.getItem(key)) return false
    storage?.setItem(key, '1')
  } catch {
    // Storage refused: the page-level once still holds.
  }
  return emitOncePerPage('purchase', () =>
    buildCheckoutEvent('purchase', context)
  )
}
