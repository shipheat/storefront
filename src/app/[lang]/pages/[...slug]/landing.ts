import type { PageType } from '@paakd/design'

/**
 * What `/[lang]/pages/[...slug]` serves, kept beside the route (a `page.tsx`
 * may export only what Next expects of a page).
 *
 * A meta-page's `url` is its storefront path under the locale — the seed
 * stores `/c/featured`, `/collections/new-in` and `/blog`, and the preview
 * route (`preview/route.ts`) sends an editor to `/<lang><url>`. So the page
 * this route serves at `/en-GB/pages/summer` is the one stored with url
 * `/pages/summer`, and its preview link lands here unchanged.
 */

/** The page types served here. Category, collection, help and blog pages
 * have routes of their own (`c/`, `collections/`, `help`, `blog`); served here
 * too they would be a second URL for one page. */
export const LANDING_PAGE_TYPES: readonly PageType[] = ['landing', 'custom']

export const servesPageType = (type: PageType): boolean =>
  LANDING_PAGE_TYPES.includes(type)

/** `['gravel', 'summer-sale']` → `/pages/gravel/summer-sale`, the stored url. */
export const landingUrl = (slug: readonly string[]): string =>
  `/pages/${slug.join('/')}`
