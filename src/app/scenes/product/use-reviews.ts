'use client'

/**
 * use-reviews.ts — the product page's review list, one server page at a time
 * (SF Phase 2, Baymard P8, P9).
 *
 * A filter or a sort asks `reviews/v1` again from the first page and replaces
 * the list; "load more" asks for the next page and appends it. Only the
 * newest request may change the list: a "load more" that a filter change
 * overtook is answered for a list the shopper is no longer looking at, so its
 * answer is dropped. A failed page leaves the list as it was — the filters
 * and sort shown are always the ones the list was read with — and is reported
 * through `onError`.
 */

import type { ReviewCounts, ReviewFilters, ReviewModel } from '@paakd/design'
import * as React from 'react'
import { DEFAULT_REVIEW_SORT } from './review-options'
import { loadReviewPage } from './reviews'

export interface ReviewList {
  items: ReviewModel[]
  total?: number
  counts?: ReviewCounts
  hasMore: boolean
}

export interface UseReviewsOptions {
  productId: string
  /** The first page, read by the route. */
  initial: ReviewList
  onError?: (_message: string) => void
}

export interface UseReviews extends ReviewList {
  filters: ReviewFilters
  sort: string
  loading: boolean
  setFilters: (_next: ReviewFilters) => void
  setSort: (_id: string) => void
  loadMore: () => void
}

export function useReviews({
  productId,
  initial,
  onError,
}: UseReviewsOptions): UseReviews {
  const [list, setList] = React.useState<ReviewList>(initial)
  const [filters, setAppliedFilters] = React.useState<ReviewFilters>({})
  const [sort, setAppliedSort] = React.useState(DEFAULT_REVIEW_SORT)
  const [loading, setLoading] = React.useState(false)
  // Every request takes the next number; only the newest may answer.
  const latest = React.useRef(0)
  const report = React.useRef(onError)
  report.current = onError

  const read = React.useCallback(
    (
      next: { filters: ReviewFilters; sort: string },
      offset: number,
      apply: (_current: ReviewList, _page: ReviewList) => ReviewList
    ) => {
      const request = ++latest.current
      setLoading(true)
      void loadReviewPage({
        productId,
        filters: next.filters,
        sort: next.sort,
        offset,
      })
        .then(answer => {
          if (request !== latest.current) return
          if (!answer.ok) {
            report.current?.(answer.message)
            return
          }
          setList(current =>
            apply(current, {
              items: answer.page.items,
              total: answer.page.total,
              counts: answer.page.counts,
              hasMore: answer.page.hasMore,
            })
          )
          setAppliedFilters(next.filters)
          setAppliedSort(next.sort)
        })
        .catch(() => {
          if (request === latest.current) {
            report.current?.('Reviews could not be loaded.')
          }
        })
        .finally(() => {
          if (request === latest.current) setLoading(false)
        })
    },
    [productId]
  )

  const replace = (_current: ReviewList, page: ReviewList) => page
  const append = (current: ReviewList, page: ReviewList) => ({
    ...page,
    items: [...current.items, ...page.items],
  })

  return {
    ...list,
    filters,
    sort,
    loading,
    setFilters: next => read({ filters: next, sort }, 0, replace),
    setSort: id => read({ filters, sort: id }, 0, replace),
    loadMore: () => {
      if (loading || !list.hasMore) return
      read({ filters, sort }, list.items.length, append)
    },
  }
}
