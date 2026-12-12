import type { SortOption } from '@paakd/design'

/**
 * review-options.ts — what the product page's reviews are read with (SF
 * Phase 2). Here rather than in `./reviews`, a `'use server'` module that may
 * export only async functions; the route, the server action and the hook all
 * read it.
 */

/** Reviews per page, the route's first page included. */
export const REVIEW_PAGE_SIZE = 10

/** The sorts `reviews/v1` offers (`@paakd/actions`' `REVIEW_SORTS` ids). */
export const REVIEW_SORT_OPTIONS: SortOption[] = [
  { id: 'recent', label: 'Most recent' },
  { id: 'helpful', label: 'Most helpful' },
  { id: 'rating_desc', label: 'Highest rated' },
  { id: 'rating_asc', label: 'Lowest rated' },
]

export const DEFAULT_REVIEW_SORT = 'recent'
