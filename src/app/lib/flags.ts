import { flag } from 'flags/next'
import type { Adapter } from 'flags'
import { enterpriseFlagValue } from './enterprise-flags'

/**
 * flags.ts — the flags this storefront reads (Phase 52).
 *
 * Every key here is also declared in `domain/flag/catalog.go`, and the
 * defaults must match: a flag that answers `true` in Go and `false` here
 * behaves one way while Enterprise is reachable and another way during an
 * outage, which is the moment nobody is watching. `flags.spec.ts` asserts the
 * two agree, against `domain/flag/catalog.json`.
 */

/** MaintenanceBanner is what `storefront.maintenance_banner` carries. */
export interface MaintenanceBanner {
  message?: string
  level?: string
  until?: string
}

/** One Enterprise read is shared across all flag calls in a request. */
const adapterFor = <T>(): Adapter<T, Record<string, never>> => ({
  decide: ({ key, defaultValue, headers, cookies }) =>
    enterpriseFlagValue(key, defaultValue as T, headers, cookies),
})

export const checkoutEnabled = flag<boolean>({
  key: 'checkout.enabled',
  defaultValue: true,
  adapter: adapterFor<boolean>(),
})

/** Merchant-owned storefront hand-offs are available only when enabled. */
export const merchantStorefronts = flag<boolean>({
  key: 'storefront.merchant_storefronts',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

/** Phase 171: the shop's own words. Off, every word is paakd's default. */
export const storefrontWording = flag<boolean>({
  key: 'storefront.wording',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

export const guestCheckoutEnabled = flag<boolean>({
  key: 'checkout.guest_enabled',
  defaultValue: true,
  adapter: adapterFor<boolean>(),
})

export const giftCardPurchase = flag<boolean>({
  key: 'catalog.gift_card_purchase',
  defaultValue: true,
  adapter: adapterFor<boolean>(),
})

export const catalogueRankingRules = flag<boolean>({
  key: 'catalogue.ranking_rules',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

export const recommendationsServing = flag<boolean>({
  key: 'catalog.recommendations_serving',
  defaultValue: true,
  adapter: adapterFor<boolean>(),
})

/**
 * B210 (SF 3) — which of the account menu's optional sections this shop shows.
 * Read once by the account layout; `nav.ts` drops a section whose flag is off.
 * Storefront-only switches, on purpose: a shop hides a section from shoppers
 * without touching the backend's own `catalog.digital_delivery`.
 */
export const accountDownloads = flag<boolean>({
  key: 'storefront.module.downloads',
  defaultValue: true,
  adapter: adapterFor<boolean>(),
})

export const accountLoyalty = flag<boolean>({
  key: 'storefront.module.loyalty',
  defaultValue: true,
  adapter: adapterFor<boolean>(),
})

/** The full storefront bookings module: navigation, pages, picker and actions. */
export const accountBookings = flag<boolean>({
  key: 'storefront.module.bookings',
  defaultValue: true,
  adapter: adapterFor<boolean>(),
})

/**
 * SF 45 — the one-page, two-column checkout. Off, `/checkout` is today's
 * compact checkout, and the new checkout's sections read nothing.
 */
export const checkoutOnePage = flag<boolean>({
  key: 'checkout.one_page',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

/**
 * SF 5 — whether the shop offers its own stores as collection points (Phase
 * 85). Off, the product page asks for no store list at all and the checkout
 * sees only delivery options, because the backend leaves the collection fields
 * off the response.
 */
export const collectInStore = flag<boolean>({
  key: 'checkout.pickup',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

/**
 * SF 10 task 6 — the providers' pay-later messaging on the product page and
 * the cart, one flag each (Phase 90's). Off, the pages ask for no key and load
 * no provider script.
 */
export const payLaterKlarna = flag<boolean>({
  key: 'checkout.pay_later.klarna',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

export const payLaterPaypal = flag<boolean>({
  key: 'checkout.pay_later.paypal',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

export const maintenanceBanner = flag<MaintenanceBanner>({
  key: 'storefront.maintenance_banner',
  defaultValue: {},
  adapter: adapterFor<MaintenanceBanner>(),
})

export const hypeEnabled = flag<boolean>({
  key: 'hype.enabled',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

export const hypeRaffles = flag<boolean>({
  key: 'hype.raffles',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

export const hypePreorders = flag<boolean>({
  key: 'hype.preorders',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

/**
 * `checkout.pixels` runs the shop's checkout pixels in the extension sandbox
 * (Phase 131), after the shopper's consent and with the shop's `extensions`
 * entitlement. Off by default, like the server's.
 */
export const checkoutPixels = flag<boolean>({
  key: 'checkout.pixels',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

export const storefrontPixels = flag<boolean>({
  key: 'storefront.pixels',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

export const storefrontExtensions = flag<boolean>({
  key: 'storefront.extensions',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

export const checkoutUIExtensions = flag<boolean>({
  key: 'checkout.extensions',
  defaultValue: false,
  adapter: adapterFor<boolean>(),
})

/** storefrontFlags is the set `precompute` and the tests walk. */
export const storefrontFlags = [
  checkoutEnabled,
  merchantStorefronts,
  storefrontWording,
  guestCheckoutEnabled,
  checkoutOnePage,
  giftCardPurchase,
  recommendationsServing,
  catalogueRankingRules,
  accountDownloads,
  accountLoyalty,
  accountBookings,
  collectInStore,
  payLaterKlarna,
  payLaterPaypal,
  maintenanceBanner,
  hypeEnabled,
  hypeRaffles,
  hypePreorders,
  checkoutPixels,
  storefrontPixels,
  storefrontExtensions,
  checkoutUIExtensions,
] as const

/**
 * storefrontFlagDefaults is what this app falls back to, keyed the way
 * `catalog.json` is, so the agreement test can compare them directly.
 */
export const storefrontFlagDefaults: Record<string, unknown> = {
  'checkout.enabled': true,
  'storefront.merchant_storefronts': false,
  // Phase 171: merchant wording ships dark.
  'storefront.wording': false,
  'checkout.guest_enabled': true,
  'catalog.gift_card_purchase': true,
  'catalog.recommendations_serving': true,
  'catalogue.ranking_rules': false,
  // B210: the account menu's optional sections, on unless a shop turns one off.
  'storefront.module.downloads': true,
  'storefront.module.loyalty': true,
  'storefront.module.bookings': true,
  // SF 45: the one-page checkout ships dark.
  'checkout.one_page': false,
  // Phase 85: collection ships dark, like hype did.
  'checkout.pickup': false,
  // Phase 90 / SF 10: pay-later messaging ships dark.
  'checkout.pay_later.klarna': false,
  'checkout.pay_later.paypal': false,
  'storefront.maintenance_banner': {},
  // Phase 65: hype ships dark. The three the storefront can see; the fourth,
  // `hype.gate_add_to_cart`, is a backend-only operational switch.
  'hype.enabled': false,
  'hype.raffles': false,
  'hype.preorders': false,
  // Phase 131: the checkout's pixels ship dark.
  'checkout.pixels': false,
  'storefront.pixels': false,
  'storefront.extensions': false,
  'checkout.extensions': false,
}
