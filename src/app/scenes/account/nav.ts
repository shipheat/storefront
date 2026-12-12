import type { AccountNavItem } from '@paakd/design'

/**
 * nav.ts — the account menu, as one table (SF 3 task 3, Baymard A1).
 *
 * Not a `'use server'` module: it is a constant and two sync helpers, which a
 * server-actions module may not export (`apps/checkout/AGENTS.md`).
 *
 * Baymard A1's seven paths — orders, addresses, wishlist, downloads, loyalty,
 * bookings, "profile & security" — plus Agreements (DS 12). The seventh is two
 * links, because they are two pages: the profile at `/account` and security at
 * `/account/security`. The gift-card balance check (SF 3 task 11) is linked
 * here and lives at `/gift-card-balance`, outside the account guard. The DS
 * `accountNavItems` helper names the same sections but builds hrefs this app
 * does not serve (`/addresses`, `/points`, `/profile`), so the hrefs are this
 * table's, and the item shape is the DS's.
 */

export const ACCOUNT_NAV_SECTIONS = [
  'orders',
  'cases',
  'reviews',
  'addresses',
  // SF 10 task 3: the cards saved at checkout (Phase 90).
  'paymentMethods',
  'wishlist',
  'downloads',
  'giftCardBalance',
  'loyalty',
  'bookings',
  'questions',
  'profile',
  'security',
  // SF 11: the one privacy place — marketing, my data, deleting the account.
  'privacy',
  'agreements',
] as const

export type AccountNavSection = (typeof ACCOUNT_NAV_SECTIONS)[number]

export type AccountNavLabels = Record<AccountNavSection, string>

/** Sections a shop can switch off; every other one is always there. */
export type AccountModule = 'downloads' | 'loyalty' | 'bookings'

const paths: Record<AccountNavSection, (_lang: string) => string> = {
  orders: lang => `/${lang}/account/orders`,
  // SF 8: "Returns & problems" — every return, exchange and claim.
  cases: lang => `/${lang}/account/cases`,
  reviews: lang => `/${lang}/account/reviews`, // SF 9: every review they wrote.
  addresses: lang => `/${lang}/account/address`,
  paymentMethods: lang => `/${lang}/account/payment-methods`,
  wishlist: lang => `/${lang}/wishlist`,
  downloads: lang => `/${lang}/account/downloads`,
  // SF 3 task 11: beside the account, like the wishlist — a gift card's
  // recipient may have no account, so the check works signed out.
  giftCardBalance: lang => `/${lang}/gift-card-balance`,
  loyalty: lang => `/${lang}/account/loyalty`,
  bookings: lang => `/${lang}/account/bookings`,
  // SF 9 task 7: the questions the customer asked about products.
  questions: lang => `/${lang}/account/questions`,
  profile: lang => `/${lang}/account`,
  security: lang => `/${lang}/account/security`,
  privacy: lang => `/${lang}/account/preferences`,
  agreements: lang => `/${lang}/account/agreements`,
}

const isModule = (section: AccountNavSection): section is AccountModule =>
  section === 'downloads' || section === 'loyalty' || section === 'bookings'

export interface AccountNavOptions {
  lang: string
  labels: AccountNavLabels
  /**
   * `false` hides a section. Decided from data the locale layout already
   * holds, never from a request of its own; absent means on.
   */
  modules?: Partial<Record<AccountModule, boolean>>
}

export function accountNav({
  lang,
  labels,
  modules = {},
}: AccountNavOptions): AccountNavItem[] {
  return ACCOUNT_NAV_SECTIONS.filter(
    section => !isModule(section) || modules[section] !== false
  ).map(section => ({
    id: section,
    label: labels[section],
    href: paths[section](lang),
  }))
}

/** The segment under `/[lang]/account/` that belongs to each section. */
const sectionOfSegment: Record<string, AccountNavSection> = {
  orders: 'orders',
  // SF 8: a case's own page belongs to the hub that lists it.
  cases: 'cases',
  returns: 'cases',
  claims: 'cases',
  exchanges: 'cases',
  reviews: 'reviews',
  address: 'addresses',
  'payment-methods': 'paymentMethods',
  downloads: 'downloads',
  loyalty: 'loyalty',
  bookings: 'bookings',
  questions: 'questions',
  security: 'security',
  preferences: 'privacy',
  agreements: 'agreements',
}

/**
 * The section to mark current, from `useSelectedLayoutSegment()` in the
 * account layout: `null` is `/account` itself, the profile. An unknown segment
 * marks nothing rather than the wrong thing.
 */
export function activeAccountSection(
  segment: string | null
): AccountNavSection | '' {
  if (segment === null) return 'profile'
  return sectionOfSegment[segment] ?? ''
}
