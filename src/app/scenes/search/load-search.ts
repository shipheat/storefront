import { productHref } from '../../lib/product-href'
import type { Route } from 'next'
import 'server-only'

import {
  listPopularSearches,
  searchCatalogue,
  searchContent,
  type ActionResult,
  type CatalogueRankingContext,
  type CatalogueSearch,
  type ContentSearchPage,
  type SearchLanding,
} from '@paakd/actions'
import type {
  ListingModel,
  ListingQuery,
  ProductTileModel,
  RecommendationShelfModel,
  SearchContentHit,
} from '@paakd/design'
import type { SourceBatch } from '@paakd/design/cms-page'
import { catalogueRankingContext } from '@app/lib/catalogue-ranking-context'
import { defaultSources } from '../pages/resolver'
import {
  servePlacement,
  type PlacementRequest,
} from '../recommendations/serve-placement'
import {
  DEFAULT_SORT,
  LISTING_SORTS,
  findSort,
  sortOptions,
} from '../pages/listing-sort'
import {
  RATING_FACET,
  drawnFilters,
  listingFilterWords,
  indexNarrowing,
  listingQueryFrom,
  type IndexNarrowing,
  type ListingSearchParams,
} from '../pages/listing-slot'

/**
 * load-search.ts — `/search` on the server (SF Phase 3, task 8). The URL is
 * the state (DS 4 `listing-query`: `?q=&sort=&page=`); this reads it once:
 *
 * 1. products and content in parallel (L13) — Phase 70's `SearchProducts`
 *    answers the redirect for the query in the same call, so asking for it
 *    first would be a second round trip for the same answer;
 * 2. a redirect (L14) wins over the results: the page sends the shopper on;
 * 3. no products → the shop's popular searches for the empty state, and its
 *    `search_empty` shelf beside them (SF 24, W41).
 *
 * Synonym tolerance (L12) is the backend's: a query that finds products only
 * through a synonym comes back with hits and `expandedWith`.
 *
 * SF Phase 9 (L1, L2): the listing's one sort table — top rated and best
 * selling included — and its rating filter (`?f[rating]=4`), counted and
 * applied by the same call; the rating group is drawn from its facet, like a
 * category's.
 */

/** Products per "See more" — the listing's own page (L6). */
export const SEARCH_PAGE_SIZE = 24
/** `SearchProducts` answers at most 100 hits, so at most four pages. */
export const SEARCH_MAX_PAGES = 4
/** Content hits asked for; the block shows three above the grid, five when empty. */
const CONTENT_SIZE = 5
const POPULAR_LIMIT = 8

export interface SearchSources {
  products: typeof searchCatalogue
  rankingContext?: (
    _locale: string
  ) => Promise<CatalogueRankingContext | undefined>
  content: typeof searchContent
  popular: typeof listPopularSearches
  tiles: (
    _ids: string[],
    _ctx: { locale: string }
  ) => Promise<SourceBatch<ProductTileModel>>
  /** SF 24: one recommendation placement, or nothing to show. */
  shelf: (
    _request: PlacementRequest
  ) => Promise<RecommendationShelfModel | undefined>
}

export const defaultSearchSources: SearchSources = {
  products: searchCatalogue,
  rankingContext: catalogueRankingContext,
  content: searchContent,
  popular: listPopularSearches,
  tiles: (ids, ctx) => defaultSources.products(ids, ctx),
  shelf: servePlacement,
}

export type SearchData =
  | { kind: 'redirect'; href: Route }
  | {
      kind: 'results'
      q: string
      query: ListingQuery
      page: number
      model: ListingModel
      content: SearchContentHit[]
      contentTotal: number
      didYouMean?: string
      expandedWith: string[]
      rankingRevisionId?: string
      popular: string[]
      /** SF 24 (W41): the `search_empty` shelf, for a query that found nothing. */
      shelf?: RecommendationShelfModel
      failed: boolean
    }

/**
 * Where a redirect lands, or undefined when it cannot be followed: a category
 * the storefront serves by slug only (`/c/[handle]`), a product by id, a url
 * that is a path or an http(s) address. A content redirect names a document
 * by id and no route serves that yet, so the results render instead
 * (DEVIATIONS DC9).
 */
export function landingHref(
  landing: SearchLanding,
  lang: string
): string | undefined {
  switch (landing.kind) {
    case 'category':
      return landing.slug
        ? `/${lang}/c/${encodeURIComponent(landing.slug)}`
        : undefined
    case 'product':
      return productHref(lang, landing.id, undefined, landing.slug)
    case 'url':
      if (/^\/(?!\/)/.test(landing.url)) return landing.url
      return /^https?:\/\//i.test(landing.url) ? landing.url : undefined
    case 'content':
      return undefined
  }
}

const settled = <T>(work: Promise<ActionResult<T>>): Promise<ActionResult<T>> =>
  work.catch((error: unknown): ActionResult<T> => ({
    status: 'failed',
    reason: error instanceof Error ? error.message : 'unknown',
  }))

function model(
  q: string,
  sort: string,
  products: ProductTileModel[],
  total: number,
  drawn: Pick<ListingModel, 'filters' | 'active'> = {
    filters: [],
    active: [],
  }
): ListingModel {
  return {
    title: q,
    breadcrumbs: [],
    subcategories: [],
    ...drawn,
    // SF 1's one sort table (L2); on a search its first row is relevance.
    sort: { options: sortOptions(LISTING_SORTS), value: sort },
    products,
    total,
    pageSize: SEARCH_PAGE_SIZE,
    compare: { ids: [], max: 4 },
  }
}

export async function loadSearch(
  searchParams: ListingSearchParams,
  options: { lang: string; sources?: SearchSources }
): Promise<SearchData> {
  const { lang } = options
  const sources = options.sources ?? defaultSearchSources
  const query = listingQueryFrom(searchParams)
  const q = (query.q ?? '').trim()
  const sort = findSort(query.sort)
  const page = Math.min(Math.max(1, query.page ?? 1), SEARCH_MAX_PAGES)
  // A search applies the rating alone of the listing's filters (L1).
  const { ratingMin } = indexNarrowing(query).narrowing
  const rated: IndexNarrowing = ratingMin === undefined ? {} : { ratingMin }

  const base = {
    kind: 'results' as const,
    q,
    query,
    page,
    expandedWith: [] as string[],
  }

  if (!q) {
    const popular = await settled(sources.popular({ limit: POPULAR_LIMIT }))
    return {
      ...base,
      model: model(q, DEFAULT_SORT.id, [], 0),
      content: [],
      contentTotal: 0,
      popular: popular.status === 'success' ? popular.value : [],
      failed: false,
    }
  }

  const productInput = {
    query: q,
    locale: lang,
    sort: sort.id,
    size: page * SEARCH_PAGE_SIZE,
    // A later page, a new order or a filter is the same submitted search.
    record:
      page === 1 && !query.sort && Object.keys(query.filters).length === 0,
    ...rated,
    facets: [RATING_FACET],
  }
  const ranking =
    sort.id === DEFAULT_SORT.id ? sources.rankingContext?.(lang) : undefined
  const [products, content] = await Promise.all([
    settled<CatalogueSearch>(
      ranking
        ? ranking
            .catch(() => undefined)
            .then(rankingContext =>
              sources.products({
                ...productInput,
                ...(rankingContext ? { rankingContext } : {}),
              })
            )
        : sources.products(productInput)
    ),
    settled<ContentSearchPage>(
      sources.content({ query: q, locale: lang, size: CONTENT_SIZE })
    ),
  ])

  if (products.status === 'success' && products.value.redirect) {
    const href = landingHref(products.value.redirect, lang)
    // `typedRoutes` wants a `Route` at `redirect()` (B212); `landingHref` has
    // already turned the merchant's target into a storefront path.
    if (href) return { kind: 'redirect', href: href as Route }
  }

  const found = products.status === 'success' ? products.value : undefined
  const ids = (found?.hits ?? []).map(hit => hit.id)
  let tiles: ProductTileModel[] = []
  if (ids.length > 0) {
    const batch = await sources
      .tiles(ids, { locale: lang })
      .catch((): SourceBatch<ProductTileModel> => ({ values: {} }))
    tiles = ids.flatMap(id => {
      const tile = batch.values[id]
      return tile ? [tile] : []
    })
  }

  const contentHits: SearchContentHit[] =
    content.status === 'success'
      ? content.value.hits.map(hit => ({
          id: hit.id,
          kind: hit.kind,
          title: hit.title,
          href: hit.url,
          // The engine marks the match in HTML; the block wants plain text
          // and bolds the query itself.
          ...(hit.snippet
            ? { excerpt: hit.snippet.replace(/<[^>]*>/g, '') }
            : {}),
        }))
      : []

  // Nothing found: the popular searches and the shop's `search_empty` shelf,
  // read together — the shelf never fails (no shelf is its only bad answer).
  const [popular, shelf] =
    tiles.length === 0
      ? await Promise.all([
          settled(sources.popular({ limit: POPULAR_LIMIT })),
          sources
            .shelf({ placement: 'search_empty', locale: lang })
            .catch(() => undefined),
        ])
      : [undefined, undefined]

  return {
    ...base,
    // The search's own total (a true total, L6); never fewer than shown.
    model: model(
      q,
      sort.id,
      tiles,
      Math.max(found?.total ?? 0, tiles.length),
      drawnFilters(found?.facets, rated, {}, listingFilterWords())
    ),
    content: contentHits,
    contentTotal: content.status === 'success' ? content.value.total : 0,
    ...(found?.didYouMean ? { didYouMean: found.didYouMean } : {}),
    expandedWith: found?.expandedWith ?? [],
    ...(found?.rankingRevisionId
      ? { rankingRevisionId: found.rankingRevisionId }
      : {}),
    popular: popular?.status === 'success' ? popular.value : [],
    ...(shelf ? { shelf } : {}),
    failed: products.status !== 'success',
  }
}
