'use server'

/**
 * reviews.ts — the product page's review pages (SF Phase 2, Baymard P8, P9).
 *
 * The route reads the first page itself, in its parallel load. Every page
 * after that — a filter, a sort, "load more" — comes through here, one
 * `listProductReviews` call per request, so what the shopper sees is always
 * what `reviews/v1` answered and never a list filtered in the browser.
 *
 * Never throws: a failed read is `{ ok: false, message }`, and the scene keeps
 * the list it has.
 */

import {
  listProductReviews,
  type ListProductReviewsResult,
} from '@paakd/actions'
import type { ReviewFilters } from '@paakd/design'
import { REVIEW_PAGE_SIZE } from './review-options'

export interface LoadReviewPageInput {
  productId: string
  filters: ReviewFilters
  /** A `REVIEW_SORTS` id; absent is the most recent first. */
  sort?: string
  offset: number
}

export async function loadReviewPage({
  productId,
  filters,
  sort,
  offset,
}: LoadReviewPageInput): Promise<ListProductReviewsResult> {
  try {
    return await listProductReviews({
      productId,
      limit: REVIEW_PAGE_SIZE,
      offset,
      ...(sort ? { sort } : {}),
      ...(filters.rating !== undefined ? { rating: filters.rating } : {}),
      ...(filters.withImages ? { withImages: true } : {}),
      ...(filters.verifiedOnly ? { verifiedOnly: true } : {}),
    })
  } catch {
    return { ok: false, message: 'Reviews could not be loaded.' }
  }
}
