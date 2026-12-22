'use client'

import {
  SearchResults,
  type ListingModel,
  type ListingQuery,
  type RecommendationShelfModel,
  type SearchContentHit,
} from '@paakd/design'
import type { Route } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useTransition } from 'react'
import { ClientLink } from '../../../lib/client-link'
import { useCompare, useCompareLabels } from '../compare/use-compare'
import { useListingLabels } from '../product/use-listing-labels'
import { listingHref, nextQuery } from '../pages/listing-controls'
import { DEFAULT_SORT } from '../pages/listing-sort'
import { useRankingGridEvents } from '../ranking/ranking-grid-events'
import { recommendationTelemetry } from '../recommendations/telemetry'
import { emitStorefrontEvent } from '../extensions/events'

export interface SearchSceneProps {
  q: string
  query: ListingQuery
  page: number
  model: ListingModel
  rankingRevisionId?: string
  content: SearchContentHit[]
  contentTotal: number
  didYouMean?: string
  popular: string[]
  locale: string
  /** SF 24 (W41): the `search_empty` shelf, drawn in the empty state. */
  shelf?: RecommendationShelfModel
}

/**
 * search-scene.tsx — `/search` on DS 16's `SearchResults` (SF Phase 3, task
 * 8). The client half: the server loaded the results for the URL, and every
 * change leaves here as a new URL (DS 4 `listing-query`) for the server to
 * load again — a sort is a new history entry, "See more" replaces it with
 * `?page=n+1` (L6), a suggested or popular search is a new `?q=`.
 */
export function SearchScene({
  q,
  query,
  page,
  model,
  rankingRevisionId,
  content,
  contentTotal,
  didYouMean,
  popular,
  locale,
  shelf,
}: SearchSceneProps) {
  const { t } = createTranslation('search')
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
    model.products.length > 0 &&
    model.sort.value === DEFAULT_SORT.id
      ? {
          surface: 'search' as const,
          revisionId: rankingRevisionId,
          productIds: model.products.map(product => product.id),
        }
      : undefined
  const productClicked = useRankingGridEvents(ranking)

  useEffect(() => {
    if (q) emitStorefrontEvent('search_submitted', { search: { query: q } })
  }, [q])

  const go = (next: ListingQuery, history: 'push' | 'replace') => {
    const href = listingHref(pathname, next) as Route
    startTransition(() => {
      router[history](href, { scroll: false })
    })
  }
  const searchFor = (term: string) => go({ filters: {}, q: term }, 'push')

  return (
    <div data-testid="search-scene">
      <SearchResults
        model={{
          ...model,
          ...(pending ? { loading: true } : {}),
          compare: compare.compare,
        }}
        onCompareChange={ids => compare.change(ids, model.products)}
        onProductClick={ranking ? productClicked : undefined}
        compareSelected={compare.selected}
        onCompareOpen={compare.open}
        compareLabels={compareLabels}
        query={q}
        locale={locale}
        content={content}
        contentTotal={contentTotal}
        popular={popular}
        onPopular={searchFor}
        onDidYouMean={searchFor}
        onQueryChange={emitted =>
          go(
            nextQuery(
              emitted,
              query,
              model.filters.map(group => group.id)
            ),
            'push'
          )
        }
        onLoadMore={() => go({ ...query, page: page + 1 }, 'replace')}
        linkComponent={ClientLink}
        {...(didYouMean ? { didYouMean } : {})}
        {...(shelf ? { shelf, telemetry: recommendationTelemetry } : {})}
        labels={{
          heading: q ? t('heading') : t('headingEmpty'),
          didYouMean: t('didYouMean'),
          empty: q ? t('empty') : t('emptyNoQuery'),
          emptyHint: q ? t('emptyHint') : t('emptyHintNoQuery'),
          popular: t('popular'),
          recommended: t('recommended'),
          content: {
            heading: t('content.heading'),
            seeAll: t('content.seeAll'),
            kinds: {
              help: t('content.kinds.help'),
              legal: t('content.kinds.legal'),
              blog: t('content.kinds.blog'),
            },
          },
          listing: listingLabels,
        }}
      />
    </div>
  )
}
