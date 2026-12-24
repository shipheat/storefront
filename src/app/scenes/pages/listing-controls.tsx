'use client'

import {
  ProductListing,
  serializeListingQuery,
  type ListingModel,
  type ListingQuery,
} from '@paakd/design'
import type { Route } from 'next'
import { usePathname, useRouter } from 'next/navigation'
import { useTransition, type ReactNode } from 'react'
import { ClientLink } from '../../../lib/client-link'
import { useCompare, useCompareLabels } from '../compare/use-compare'
import { useListingLabels } from '../product/use-listing-labels'
import { useRankingGridEvents } from '../ranking/ranking-grid-events'
import { DEFAULT_SORT } from './listing-sort'

/**
 * listing-controls.tsx — `ProductListing` with its URL wired (SF Phase 1,
 * task 4). The client half of `listing-slot.tsx`: the server loads the
 * listing for the URL, and every change the shopper makes leaves here as a
 * new URL (DS 4's `listing-query` contract) for the server to load again.
 *
 * Baymard L6 — back-button safe: filters, sort and the loaded page count
 * live in the URL. A filter or sort change is a new history entry (back
 * undoes it); "See more" replaces the entry with `?page=n+1`, so opening a
 * product and pressing back returns to a URL that renders every page that
 * was loaded. Neither navigation scrolls. The scroll position itself is left
 * to the browser (the App Router does not set `history.scrollRestoration`),
 * restoring over the entry the router re-renders from its cache — relied on,
 * not proven by a unit spec; the e2e is where it is (DEVIATIONS D63).
 */

/** `/en-GB/c/gravel` + a query → the canonical URL, or the bare path for none. */
export function listingHref(pathname: string, query: ListingQuery): string {
  const search = serializeListingQuery(query)
  return search ? `${pathname}?${search}` : pathname
}

/**
 * The URL's next query after the listing emitted `emitted` (a filter or sort
 * change). `ProductListing` rebuilds filters only for the groups its model
 * draws (`drawn`): a filter in the URL that the listing draws no group for —
 * one the index does not apply, or none at all while nothing has facets
 * (DEVIATIONS D61) — is carried from the URL rather than dropped by a sort
 * change. With no group drawn the price band rides along too. The free-text
 * query rides along; a change always starts again at page one.
 */
export function nextQuery(
  emitted: ListingQuery,
  current: ListingQuery,
  drawn: readonly string[]
): ListingQuery {
  const carried = Object.fromEntries(
    Object.entries(current.filters).filter(([group]) => !drawn.includes(group))
  )
  const next: ListingQuery =
    drawn.length > 0
      ? { ...emitted, filters: { ...carried, ...emitted.filters } }
      : {
          ...emitted,
          filters: current.filters,
          ...(current.price ? { price: current.price } : {}),
        }
  if (current.q) next.q = current.q
  delete next.page
  return next
}

export interface ListingControlsProps {
  model: ListingModel
  /** What the URL asked for — carried into every URL written from here. */
  query: ListingQuery
  /** The pages the server rendered (the URL's `page`, held to the last one). */
  page: number
  locale: string
  /** What an empty grid says instead of "no products match these filters". */
  emptyState?: ReactNode
  /** Drawn under the listing's heading, above its products (SF 24: a shelf). */
  header?: ReactNode
  rankingRevisionId?: string
  rankingProductIds?: string[]
}

export function ListingControls({
  model,
  query,
  page,
  locale,
  emptyState,
  header,
  rankingRevisionId,
  rankingProductIds,
}: ListingControlsProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [pending, startTransition] = useTransition()
  // SF 9: the comparison list is the store's, never the URL's or the server's.
  const compare = useCompare(locale)
  const compareLabels = useCompareLabels()
  // B231: the tiles' words, from `common.json` (`listingTile`).
  const listingLabels = useListingLabels()
  const ranking =
    rankingRevisionId &&
    rankingProductIds?.length &&
    model.sort.value === DEFAULT_SORT.id
      ? {
          surface: 'category' as const,
          revisionId: rankingRevisionId,
          productIds: rankingProductIds,
        }
      : undefined
  const productClicked = useRankingGridEvents(ranking)

  const navigate = (next: ListingQuery, history: 'push' | 'replace') => {
    const href = listingHref(pathname, next) as Route
    startTransition(() => {
      router[history](href, { scroll: false })
    })
  }

  return (
    <ProductListing
      model={{
        ...model,
        ...(pending ? { loading: true } : {}),
        compare: compare.compare,
      }}
      locale={locale}
      linkComponent={ClientLink}
      onCompareChange={ids => compare.change(ids, model.products)}
      onProductClick={
        ranking
          ? id => {
              if (ranking.productIds.includes(id)) productClicked(id)
            }
          : undefined
      }
      compareSelected={compare.selected}
      onCompareOpen={compare.open}
      compareLabels={compareLabels}
      labels={listingLabels}
      emptyState={emptyState}
      {...(header ? { header } : {})}
      onQueryChange={emitted =>
        navigate(
          nextQuery(
            emitted,
            query,
            model.filters.map(group => group.id)
          ),
          'push'
        )
      }
      onLoadMore={() => navigate({ ...query, page: page + 1 }, 'replace')}
    />
  )
}
