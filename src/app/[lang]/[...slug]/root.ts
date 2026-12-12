import type { Route } from 'next'

/**
 * What `/[lang]/[...slug]` serves, kept beside the route (a `page.tsx` may
 * export only what Next expects of a page) — the pattern of
 * `pages/[...slug]/landing.ts`.
 *
 * A meta-page's `url` is its storefront path under the locale, so the page
 * served at `/en-GB/holiday-specials` is the one stored with url
 * `/holiday-specials`. Which page types may live at a root path is the
 * `/pages/` route's `LANDING_PAGE_TYPES`: the same two, at a second address.
 */

/** `['holiday', 'specials']` → `/holiday/specials`, the stored url. */
export const rootUrl = (slug: readonly string[]): string => `/${slug.join('/')}`

/**
 * A stored path, under the locale: `/en-GB/holiday-specials`. `typedRoutes` is
 * on (`next.config.js`), and a CMS path is not a route the build knows, so it
 * is asserted here once rather than at each call — the convention of
 * `scenes/booking/claim-actions.ts`.
 */
export const localeHref = (locale: string, to: string): Route =>
  `/${locale}${to}` as Route
