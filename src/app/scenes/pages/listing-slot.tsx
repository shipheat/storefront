import 'server-only'
import createTranslation from 'next-translate/createTranslation'

import {
  browseCatalogue,
  browseFeaturedCategory,
  currentTraceId,
  getCategoryTree,
  listAllCategoryProducts,
  type ActionResult,
  type CatalogueBrowseInput,
  type CatalogueRankingContext,
  type FeaturedCategoryInput,
  type CatalogueSearch,
  type CategoryNode,
  type CategoryProductList,
} from '@paakd/actions'
import {
  BreadcrumbBar,
  Container,
  Empty,
  EmptyDescription,
  EmptyTitle,
  H1,
  Lead,
  parseListingQuery,
  ratingFilterOptions,
  type ActiveFilter,
  type CategoryTileModel,
  type FilterGroupModel,
  type ListingModel,
  type ListingQuery,
  type MediaImage,
  type NavLink,
  type ProductTileModel,
  type RecommendationShelfModel,
} from '@paakd/design'
import { catalogueRankingContext } from '@app/lib/catalogue-ranking-context'
import { ClientLink } from '../../../lib/client-link'
import {
  servePlacement,
  type PlacementRequest,
} from '../recommendations/serve-placement'
import { ShelfRail } from '../recommendations/shelf-rail'
import { ListingControls } from './listing-controls'
import {
  DEFAULT_SORT,
  INDEX_ORDERS,
  findSort,
  indexOnly,
  orderListing,
  sortOptions,
  sortsFor,
  ulidOf,
  type ListingSort,
  type OrderableItem,
} from './listing-sort'
import {
  defaultSources,
  type SourceBatch,
  type SourceContext,
} from './resolver'

/**
 * listing-slot.tsx — the product listing of a category or collection landing
 * (SF Phase 1, task 4): the `slots.listing` a `PageScene` draws between a CMS
 * page's `above` and `below`, or alone when there is no page.
 *
 * The listing owns the URL's query (`?f[…]=…&price=…&sort=…&page=…`, DS 4's
 * `listing-query`); the route hands it `searchParams` and hands the CMS page
 * nothing, so a filter, sort or page change re-renders only this.
 *
 * What `products/v1` allows (`evidence/02-rpc-availability.txt`, DEVIATIONS
 * D60–D63):
 *
 * - **Pages** are real. The category is listed once, summaries only, up to
 *   `LISTING_MAX_ROWS` rows (`listAllCategoryProducts`), which gives the
 *   total `ListCategoryProducts` does not report; tiles (price, images) are
 *   read for the products shown. `?page=n` means "n pages loaded" (Baymard
 *   L6): the server renders all n, so back from a product restores them.
 * - **Sort** applies only to the whole category (`listing-sort.ts`): the
 *   category's own order always; newest (the time in each ULID id) and price
 *   once the list is the whole category — price up to `PRICE_SORT_MAX`
 *   products, every one of which is read to be priced. A sort that cannot be
 *   applied is not offered, and the select shows the order the grid is in.
 * - **Filters** reach this listing and stay in the URL. `products/v1` applies
 *   none; the search index applies the rating (Baymard L1), tags, a
 *   sub-category and the price band (SF Phase 9, below). Any other group is
 *   carried, unapplied.
 * - **The search index** (SF Phase 9, task 05): `SearchProducts` with no text
 *   is a browse. A category sorted top rated or best selling (the index holds
 *   Phase 70's `rating_avg` and `sales_30d`, nothing else does) or narrowed by
 *   a filter the index applies is listed from it, whole, in its order — the
 *   same query a guided finder's end state asks (`browseInput`, Phase 96).
 *   Otherwise the catalogue path above lists it, and a one-hit browse beside
 *   it counts the rating facet and tells whether the index can answer: the
 *   index's rows are offered only then. An index that cannot answer falls
 *   back to the catalogue path; nothing claims an order it did not apply.
 * - **Collections** are listed from the index, filtered on their
 *   `collection_id`; with no index to ask, a collection's listing is its
 *   header.
 * - **Subcategories** are the category's children in the shop's category
 *   tree (SF 23, W37: `getCategoryTree`, the header menu's read), each
 *   tiled the way a composed page tiles a category — its first product's
 *   thumbnail, since a category has no image.
 */

/** Products per "See more". */
export const LISTING_PAGE_SIZE = 24

/**
 * The most rows of one category the listing reads (100 per RPC). Past this a
 * category lists its first `LISTING_MAX_ROWS` rows, and sorts by its own
 * order only.
 */
export const LISTING_MAX_ROWS = 500

/** The largest category the listing reads every price of, to sort by price. */
export const PRICE_SORT_MAX = 100

/** Next's page `searchParams`, awaited. */
export type ListingSearchParams = Record<string, string | string[] | undefined>

/** The entity a listing lists, as the route resolved it. */
export interface ListingSubject {
  kind: 'category' | 'collection'
  /** `pct_…` / `pcl_…`. */
  id: string
  /** Where the listing is served: `/en-GB/c/gravel`. */
  href: string
  title: string
  description?: string
  /** Home › … › this one, the last being the page itself. */
  breadcrumbs: NavLink[]
}

/** A child category as a source reports it; the rail needs its image. */
export type SubcategoryInput = Omit<CategoryTileModel, 'image'> & {
  id: string
  image?: MediaImage
}

/** Where a listing reads from — injectable, so the rules are specified against fakes. */
export interface ListingSources {
  /** The category's published products in its own order, up to `maxRows` rows. */
  categoryProducts: (
    _categoryId: string,
    _maxRows: number
  ) => Promise<ActionResult<CategoryProductList>>
  /** Tiles by product id. */
  tiles: (
    _ids: string[],
    _ctx: SourceContext
  ) => Promise<SourceBatch<ProductTileModel>>
  /** The category's children. */
  subcategories: (
    _categoryId: string,
    _ctx: SourceContext
  ) => Promise<SubcategoryInput[]>
  /** SF 9: the listing as the search index narrows and orders it. */
  browse: (
    _input: CatalogueBrowseInput
  ) => Promise<ActionResult<CatalogueSearch>>
  rankingContext?: (
    _locale: string
  ) => Promise<CatalogueRankingContext | undefined>
  featuredCategory?: (
    _input: FeaturedCategoryInput
  ) => Promise<ActionResult<CatalogueSearch | null>>
  /** SF 23: the shop's live categories — names for the category facet. */
  categoryTree: () => Promise<CategoryNode[]>
  /**
   * SF 23 (W36): the cheapest and dearest `price_min` of a browse's scope,
   * minor units; `null` when the index cannot tell.
   */
  priceBounds: (
    _input: CatalogueBrowseInput
  ) => Promise<[number, number] | null>
  /** SF 24 (W42): one recommendation placement, or nothing to show. */
  shelf: (
    _request: PlacementRequest
  ) => Promise<RecommendationShelfModel | undefined>
}

const warnedOnce = new Set<string>()
function devWarnOnce(key: string, message: string): void {
  if (process.env.NODE_ENV === 'production' || warnedOnce.has(key)) return
  warnedOnce.add(key)
  // eslint-disable-next-line no-console
  console.warn(`[listing] ${message}`)
}

/** The node of `id` anywhere in the tree. */
function findCategory(
  tree: readonly CategoryNode[],
  id: string
): CategoryNode | undefined {
  for (const node of tree) {
    if (node.id === id) return node
    const found = findCategory(node.children, id)
    if (found) return found
  }
  return undefined
}

/**
 * The children of a category, in the shop's order, tiled by the resolver's
 * category source. A child it cannot tile (no published product to borrow
 * an image from) is left out — the resolver has already said why.
 */
async function categoryChildren(
  categoryId: string,
  ctx: SourceContext
): Promise<SubcategoryInput[]> {
  const tree = await getCategoryTree()
  if (tree.status !== 'success') return []
  const children = findCategory(tree.value, categoryId)?.children ?? []
  if (children.length === 0) return []
  const tiles = await defaultSources.categories(
    children.map(child => child.id),
    ctx
  )
  return children.flatMap(child => {
    const tile = tiles.values[child.id]
    return tile ? [{ id: child.id, ...tile }] : []
  })
}

/**
 * The price band a listing's range group spans (SF 23, W36): the scope's
 * cheapest and dearest product by `price_min`, which is what the band
 * filters. The index counts no price facet, so it is asked twice, one hit
 * each, in the two price orders. Minor units, widened to whole cents.
 */
async function readPriceBounds(
  input: CatalogueBrowseInput
): Promise<[number, number] | null> {
  const one = { ...input, size: 1, facets: [] }
  const [cheapest, dearest] = await Promise.all([
    browseCatalogue({ ...one, sort: 'price_asc' }),
    browseCatalogue({ ...one, sort: 'price_desc' }),
  ])
  if (cheapest.status !== 'success' || dearest.status !== 'success') {
    return null
  }
  const low = cheapest.value.hits[0]?.priceMin
  const high = dearest.value.hits[0]?.priceMin
  if (low === undefined || high === undefined) return null
  return [Math.floor(low * 100), Math.ceil(high * 100)]
}

/** The storefront's reads: `products/v1` through `@paakd/actions`. */
export const defaultListingSources: ListingSources = {
  categoryProducts: (categoryId, maxRows) =>
    listAllCategoryProducts({ categoryId, maxRows }),
  // The resolver's product source: one `GetProducts` for the page's ids
  // (B230), through the product scene's adapter, so a listing tile is the
  // tile a composed grid draws.
  tiles: (ids, ctx) => defaultSources.products(ids, ctx),
  subcategories: categoryChildren,
  browse: input => browseCatalogue(input),
  rankingContext: catalogueRankingContext,
  featuredCategory: input => browseFeaturedCategory(input),
  categoryTree: async () => {
    const tree = await getCategoryTree()
    return tree.status === 'success' ? tree.value : []
  },
  priceBounds: readPriceBounds,
  shelf: servePlacement,
}

/** What a listing renders, and what the URL asked of it. */
export interface ListingData {
  subject: ListingSubject
  /** The URL's query as asked — the controls carry it into every next URL. */
  query: ListingQuery
  /** The listing as it can be drawn; `null` for a collection (no products source). */
  model: ListingModel | null
  /** The order the grid is in, and how many pages it holds. */
  applied: { sort: string; page: number }
  /** Filters the URL carries that nothing applied to this listing. */
  unapplied: Pick<ListingQuery, 'filters' | 'price'>
  /** The products could not be listed; the grid says so. */
  failed: boolean
  rankingRevisionId?: string
  rankingProductIds?: string[]
  /** SF 24 (W42): a category's `category_top` shelf, when one was served. */
  shelf?: RecommendationShelfModel
}

/** Next's `searchParams` → the DS 4 query (repeated keys included). */
export function listingQueryFrom(
  searchParams: ListingSearchParams
): ListingQuery {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(searchParams)) {
    for (const one of Array.isArray(value) ? value : [value]) {
      if (one !== undefined) params.append(key, one)
    }
  }
  return parseListingQuery(params)
}

const reasonOf = (error: unknown): string => {
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  const reason = (error as { reason?: unknown } | undefined)?.reason
  return typeof reason === 'string' ? reason : 'unknown'
}

function logUnresolved(kind: string, id: string, error: unknown): void {
  // eslint-disable-next-line no-console
  console.warn('[listing] unresolved; the listing renders without it', {
    kind,
    id,
    traceId: currentTraceId(),
    reason: reasonOf(error),
  })
}

/** `products/v1` reports no image size; the product adapter's aspect. */
const IMAGE_WIDTH = 1200
const IMAGE_HEIGHT = 1500

/**
 * The subcategory rail (Baymard L15, L9): each child with its image, then
 * "View all {category}" linking to the category itself. A child without an
 * image is text-only navigation — a content warning, and left out (a tile
 * needs an image). No children, no rail: a lone "View all" would only link
 * the shopper to the page they are on.
 */
export function subcategoryTiles(
  children: readonly SubcategoryInput[],
  viewAll: CategoryTileModel | undefined
): CategoryTileModel[] {
  const tiles = children.flatMap(({ id, image, ...child }) => {
    if (image) return [{ ...child, image }]
    // eslint-disable-next-line no-console
    console.warn('[listing] content: category has no image', {
      kind: 'category',
      id,
      traceId: currentTraceId(),
    })
    return []
  })
  return tiles.length > 0 && viewAll ? [...tiles, viewAll] : tiles
}

function viewAllTile(
  subject: ListingSubject,
  thumbnail: string | undefined
): CategoryTileModel | undefined {
  if (!thumbnail) return undefined
  return {
    title: `View all ${subject.title}`,
    href: subject.href,
    image: {
      src: thumbnail,
      alt: subject.title,
      width: IMAGE_WIDTH,
      height: IMAGE_HEIGHT,
    },
  }
}

/** Tiles for `ids`; each one missing is logged with the trace id and left out. */
async function readTiles(
  sources: ListingSources,
  ids: string[],
  ctx: SourceContext
): Promise<Record<string, ProductTileModel>> {
  if (ids.length === 0) return {}
  let batch: SourceBatch<ProductTileModel>
  try {
    batch = await sources.tiles(ids, ctx)
  } catch (error) {
    for (const id of ids) logUnresolved('product', id, error)
    return {}
  }
  const out: Record<string, ProductTileModel> = {}
  for (const id of ids) {
    const tile = batch.values[id]
    if (tile) out[id] = tile
    else logUnresolved('product', id, batch.errors?.[id] ?? 'not returned')
  }
  return out
}

/** The rating facet the index counts (Phase 70: whole stars, "1"…"5"). */
export const RATING_FACET = 'rating_floor'
/** The URL group of the rating filter (`?f[rating]=4`: four stars and up). */
export const RATING_GROUP = 'rating'
/**
 * The facets a listing counts: the rating (L1), and the tags and categories
 * its products carry (SF 23, W36) — their facet fields are the URL groups.
 */
export const LISTING_FACETS = [RATING_FACET, 'tags', 'categories'] as const
/** The price band's filter group; its value is the URL's `price`. */
export const PRICE_GROUP = 'price'
/** A price band moves in whole units of the currency. */
const PRICE_STEP = 100

/**
 * What the search index narrows a listing by (SF 9) — the listing's URL
 * filters it can apply, in its units. The same fields Phase 96's finder
 * applies its answers as: categories, tags, a rating floor, a price range.
 */
export interface IndexNarrowing {
  /** Four stars and up is 4 (L1). */
  ratingMin?: number
  tags?: string[]
  /** Sub-categories, AND-ed with the listing's own scope. */
  categories?: string[]
  /** Major units, as the index holds `price_min`; the URL's are minor. */
  priceMin?: number
  priceMax?: number
}

const INDEX_GROUPS = [RATING_GROUP, 'tags', 'categories']

/** The URL's filters, split into what the index applies and the rest. */
export function indexNarrowing(query: ListingQuery): {
  narrowing: IndexNarrowing
  unapplied: Pick<ListingQuery, 'filters' | 'price'>
} {
  const narrowing: IndexNarrowing = {}
  const rest: Record<string, string[]> = {}
  for (const [group, values] of Object.entries(query.filters)) {
    if (!INDEX_GROUPS.includes(group)) {
      rest[group] = values
      continue
    }
    if (group === RATING_GROUP) {
      const stars = values
        .map(Number)
        .filter(n => Number.isInteger(n) && n >= 1 && n <= 5)
      if (stars.length > 0) narrowing.ratingMin = Math.min(...stars)
      else rest[group] = values
    } else if (group === 'tags') {
      narrowing.tags = values
    } else {
      narrowing.categories = values
    }
  }
  if (query.price) {
    narrowing.priceMin = query.price[0] / 100
    narrowing.priceMax = query.price[1] / 100
  }
  return { narrowing, unapplied: { filters: rest } }
}

const narrows = (narrowing: IndexNarrowing) => Object.keys(narrowing).length > 0

/**
 * The one query a listing asks the search index — and, for the same filters,
 * the one a guided finder's end state stands for (Phase 96 builds its step
 * from the listing's own builder, and its equality test holds the two to one
 * result): the listing's scope (a category, or a collection clause), then the
 * narrowing, a sub-category as a further clause AND-ed with the scope.
 */
export function browseInput(
  subject: Pick<ListingSubject, 'kind' | 'id'>,
  narrowing: IndexNarrowing,
  sort: ListingSort,
  size: number,
  locale: string
): CatalogueBrowseInput {
  const clauses: NonNullable<CatalogueBrowseInput['clauses']> = []
  if (subject.kind === 'collection') {
    clauses.push({ field: 'collection_id', values: [subject.id] })
  }
  if (narrowing.categories?.length) {
    clauses.push({ field: 'categories', values: narrowing.categories })
  }
  return {
    locale,
    ...(subject.kind === 'category' ? { categories: [subject.id] } : {}),
    ...(clauses.length > 0 ? { clauses } : {}),
    ...(narrowing.tags?.length ? { tags: narrowing.tags } : {}),
    ...(narrowing.ratingMin !== undefined
      ? { ratingMin: narrowing.ratingMin }
      : {}),
    ...(narrowing.priceMin !== undefined
      ? { priceMin: narrowing.priceMin }
      : {}),
    ...(narrowing.priceMax !== undefined
      ? { priceMax: narrowing.priceMax }
      : {}),
    sort: sort.id,
    size,
    facets: [...LISTING_FACETS],
  }
}

/** `SearchProducts` answers at most 100 hits a call. */
const INDEX_PAGE = 100
const RANKING_WINDOW_SIZE = 100

/**
 * The first `wanted` hits of a browse — 100 a call, the calls in parallel —
 * or null when the index could not answer any of them.
 */
async function readIndex(
  browse: (
    _input: CatalogueBrowseInput
  ) => Promise<ActionResult<CatalogueSearch | null>>,
  input: CatalogueBrowseInput,
  wanted: number
): Promise<CatalogueSearch | null> {
  const calls: Promise<ActionResult<CatalogueSearch | null>>[] = []
  for (let offset = 0; offset < wanted; offset += INDEX_PAGE) {
    calls.push(
      browse({
        ...input,
        size: Math.min(INDEX_PAGE, wanted - offset),
        ...(offset > 0 ? { offset } : {}),
      }).catch((error: unknown): ActionResult<CatalogueSearch> => ({
        status: 'failed',
        reason: reasonOf(error),
      }))
    )
  }
  const answers = await Promise.all(calls)
  const values: CatalogueSearch[] = []
  for (const answer of answers) {
    if (answer.status !== 'success' || !answer.value) return null
    values.push(answer.value)
  }
  const [first] = values
  if (
    !first ||
    values.some(value => value.rankingRevisionId !== first.rankingRevisionId)
  )
    return null
  return { ...first, hits: values.flatMap(value => value.hits) }
}

/** next-translate's `t`, as much of it as the listing's words use. */
type Translate = (_key: string, _query?: Record<string, unknown>) => string

/** The words a listing's filter groups are drawn with (SF 17), from `search`. */
export interface FilterWords {
  rating: string
  tags: string
  categories: string
  price: string
  /** `count` stars and up, in the plural the language uses. */
  stars: (_count: number) => string
}

export const filterWords = (t: Translate): FilterWords => ({
  rating: t('filters.rating'),
  tags: t('filters.tags'),
  categories: t('filters.categories'),
  price: t('filters.price'),
  stars: count => t('filters.stars', { count }),
})

/** The page's own words for its filters: the `search` bundle it loads. */
export const listingFilterWords = (): FilterWords =>
  filterWords(createTranslation('search').t)

/**
 * The filter groups a listing draws and the chips for what is applied: the
 * rating group from the index's facet (L1) — its applied threshold kept as
 * an option even when the facet, counted over the narrowed hits, no longer
 * lists it — and a group for each tag or sub-category the URL applies, so
 * its chip can be removed.
 */
export function drawnFilters(
  facets: CatalogueSearch['facets'],
  narrowing: IndexNarrowing,
  offer: FilterOffer,
  words: FilterWords
): { filters: FilterGroupModel[]; active: ActiveFilter[] } {
  const filters: FilterGroupModel[] = []
  const active: ActiveFilter[] = []

  const options = ratingFilterOptions(facets?.[RATING_FACET] ?? [], stars =>
    words.stars(stars)
  )
  const applied = narrowing.ratingMin
  if (
    applied !== undefined &&
    !options.some(option => option.id === String(applied))
  ) {
    options.push({ id: String(applied), label: words.stars(applied) })
    options.sort((a, b) => Number(b.id) - Number(a.id))
  }
  if (options.length > 0) {
    filters.push({
      id: RATING_GROUP,
      label: words.rating,
      kind: 'rating',
      options,
    })
  }
  if (applied !== undefined) {
    active.push({
      groupId: RATING_GROUP,
      optionId: String(applied),
      label: words.stars(applied),
    })
  }

  for (const [group, label] of [
    ['tags', words.tags],
    ['categories', words.categories],
  ] as const) {
    const values = narrowing[group] ?? []
    const name = (value: string) =>
      group === 'categories' ? (offer.categories?.get(value) ?? value) : value
    // SF 23 (W36): what the listing's products carry, as the facet counts
    // it — a category only when it is one the listing offers (its own
    // children), by name.
    const offered: NonNullable<FilterGroupModel['options']> = (
      offerFacet(offer, group) ? (facets?.[group] ?? []) : []
    )
      .filter(
        bucket => group !== 'categories' || offer.categories?.has(bucket.value)
      )
      .map(bucket => ({
        id: bucket.value,
        label: name(bucket.value),
        count: bucket.count,
      }))
    // An applied value stays an option, so its chip can be removed.
    for (const value of values) {
      if (!offered.some(option => option.id === value)) {
        offered.push({ id: value, label: name(value) })
      }
    }
    if (offered.length === 0) continue
    filters.push({ id: group, label, kind: 'checkbox', options: offered })
    for (const value of values) {
      active.push({ groupId: group, optionId: value, label: name(value) })
    }
  }

  // SF 23 (W36): the price band, over the scope's cheapest to dearest.
  const bounds = offer.priceBounds
  if (bounds && bounds[1] > bounds[0]) {
    filters.push({
      id: PRICE_GROUP,
      label: words.price,
      kind: 'range',
      range: { min: bounds[0], max: bounds[1], step: PRICE_STEP },
    })
  }
  return { filters, active }
}

/**
 * What a listing offers beyond the rating (SF 23, W36). Absent, a group is
 * drawn only for values the URL applies — `/search`'s filters.
 */
export interface FilterOffer {
  /** Offer the tags the facet counts. */
  tags?: boolean
  /** The categories the listing offers, by id, with their names. */
  categories?: ReadonlyMap<string, string>
  /** The scope's price bounds, minor units. */
  priceBounds?: [number, number] | null
}

const offerFacet = (offer: FilterOffer, group: 'tags' | 'categories') =>
  group === 'tags' ? offer.tags === true : offer.categories !== undefined

/**
 * The categories a listing offers as filters: a category's children, or —
 * for a collection — every live category, each by name.
 */
function categoryOffer(
  subject: Pick<ListingSubject, 'kind' | 'id'>,
  tree: readonly CategoryNode[]
): Map<string, string> {
  const named = (nodes: readonly CategoryNode[]) =>
    new Map(nodes.map(node => [node.id, node.name]))
  if (subject.kind === 'category') {
    return named(findCategory(tree, subject.id)?.children ?? [])
  }
  const all: CategoryNode[] = []
  const walk = (nodes: readonly CategoryNode[]) => {
    for (const node of nodes) {
      all.push(node)
      walk(node.children)
    }
  }
  walk(tree)
  return named(all)
}

/**
 * Everything a listing offers to filter by but the facets: the category
 * names and the price bounds. The bounds are the scope's under every filter
 * but the band itself, so moving the band never narrows its own slider.
 */
async function readOffer(
  subject: ListingSubject,
  narrowing: IndexNarrowing,
  sources: ListingSources,
  locale: string
): Promise<FilterOffer> {
  const { priceMin: _min, priceMax: _max, ...unpriced } = narrowing
  const [tree, priceBounds] = await Promise.all([
    sources.categoryTree().catch(() => []),
    sources
      .priceBounds(browseInput(subject, unpriced, DEFAULT_SORT, 1, locale))
      .catch(() => null),
  ])
  return {
    tags: true,
    categories: categoryOffer(subject, tree),
    priceBounds,
  }
}

function model(
  subject: ListingSubject,
  parts: {
    products: ProductTileModel[]
    total: number
    sort: ListingSort
    offered: ListingSort[]
    subcategories: CategoryTileModel[]
    filters?: FilterGroupModel[]
    active?: ActiveFilter[]
    priceRange?: [number, number]
  }
): ListingModel {
  return {
    title: subject.title,
    ...(subject.description ? { intro: subject.description } : {}),
    breadcrumbs: subject.breadcrumbs,
    subcategories: parts.subcategories,
    filters: parts.filters ?? [],
    active: parts.active ?? [],
    ...(parts.priceRange ? { priceRange: parts.priceRange } : {}),
    sort: { options: sortOptions(parts.offered), value: parts.sort.id },
    products: parts.products,
    total: parts.total,
    pageSize: LISTING_PAGE_SIZE,
    compare: { ids: [], max: 4 },
  }
}

const hasFilters = (query: Pick<ListingQuery, 'filters' | 'price'>) =>
  Object.keys(query.filters).length > 0 || query.price !== undefined

/**
 * The listing from the search index (SF 9): every page the URL asked for, in
 * the index's order, narrowed; `null` when the index could not answer.
 */
async function loadFromIndex(
  subject: ListingSubject,
  query: ListingQuery,
  narrowing: IndexNarrowing,
  sort: ListingSort,
  sources: ListingSources,
  ctx: SourceContext,
  ranked?: CatalogueSearch
): Promise<{
  model: ListingModel
  page: number
  rankingRevisionId?: string
  rankingProductIds?: string[]
} | null> {
  const asked = Math.max(1, query.page ?? 1)
  const [read, children, offer] = await Promise.all([
    ranked ??
      readIndex(
        sources.browse,
        browseInput(subject, narrowing, sort, INDEX_PAGE, ctx.locale),
        asked * LISTING_PAGE_SIZE
      ),
    subject.kind === 'category'
      ? sources.subcategories(subject.id, ctx).catch(() => [])
      : Promise.resolve([]),
    readOffer(subject, narrowing, sources, ctx.locale),
  ])
  if (!read) return null

  const lastPage = Math.max(1, Math.ceil(read.total / LISTING_PAGE_SIZE))
  const page = Math.min(asked, lastPage)
  const hits = read.hits.slice(0, page * LISTING_PAGE_SIZE)
  const tiles = await readTiles(
    sources,
    hits.map(hit => hit.id),
    ctx
  )
  const products = hits.flatMap(hit => {
    const tile = tiles[hit.id]
    return tile ? [tile] : []
  })
  return {
    page,
    ...(ranked?.rankingRevisionId
      ? {
          rankingRevisionId: ranked.rankingRevisionId,
          // Keep the original ranking boundary when an indexed hit has no tile.
          rankingProductIds: hits.slice(0, RANKING_WINDOW_SIZE).flatMap(hit => {
            const tile = tiles[hit.id]
            return tile ? [tile.id] : []
          }),
        }
      : {}),
    model: model(subject, {
      products,
      // A product that could not be drawn is not one the shopper can reach.
      total: Math.max(0, read.total - (hits.length - products.length)),
      sort,
      offered: sortsFor(INDEX_ORDERS),
      subcategories: subcategoryTiles(
        children,
        viewAllTile(subject, hits.find(hit => hit.thumbnail)?.thumbnail)
      ),
      ...drawnFilters(read.facets, narrowing, offer, listingFilterWords()),
      ...(query.price ? { priceRange: query.price } : {}),
    }),
  }
}

/**
 * A listing, and — for a category — its `category_top` shelf (SF 24, W42),
 * asked for beside the listing rather than after it. The shelf never costs
 * the listing anything: no shelf, a placement the shop has not configured or
 * a recommender outage all draw the listing alone. A collection serves none —
 * the placement recommends within a category.
 */
export async function loadListing(
  subject: ListingSubject,
  searchParams: ListingSearchParams,
  options: { locale: string; sources?: ListingSources }
): Promise<ListingData> {
  const sources = options.sources ?? defaultListingSources
  const [data, shelf] = await Promise.all([
    readListing(subject, searchParams, { locale: options.locale, sources }),
    subject.kind === 'category'
      ? sources
          .shelf({
            placement: 'category_top',
            locale: options.locale,
            categoryId: subject.id,
          })
          .catch(() => undefined)
      : undefined,
  ])
  return shelf ? { ...data, shelf } : data
}

/**
 * The listing for `subject` at the URL's query. Never throws: a listing that
 * cannot be read renders empty, with a message, and the page around it
 * renders as usual.
 */
async function readListing(
  subject: ListingSubject,
  searchParams: ListingSearchParams,
  options: { locale: string; sources: ListingSources }
): Promise<ListingData> {
  const query = listingQueryFrom(searchParams)
  const everything = {
    filters: query.filters,
    ...(query.price ? { price: query.price } : {}),
  }
  const { narrowing, unapplied: notIndexed } = indexNarrowing(query)
  const base = { subject, query }
  const sources = options.sources
  const ctx: SourceContext = { locale: options.locale }
  const wanted = findSort(query.sort)
  const featuredCategory = sources.featuredCategory
  const askedFor = query.page ?? 1
  const supportedFeaturedPage =
    Number.isSafeInteger(askedFor) &&
    askedFor <= Math.ceil(LISTING_MAX_ROWS / LISTING_PAGE_SIZE)
  let ranked: CatalogueSearch | null = null
  if (
    subject.kind === 'category' &&
    wanted.id === DEFAULT_SORT.id &&
    supportedFeaturedPage &&
    featuredCategory
  ) {
    const rankingContext = await sources
      .rankingContext?.(ctx.locale)
      .catch(() => undefined)
    if (rankingContext) {
      ranked = await readIndex(
        input =>
          featuredCategory({
            ...input,
            categoryId: subject.id,
            rankingContext,
          }),
        browseInput(subject, narrowing, wanted, INDEX_PAGE, ctx.locale),
        Math.min(LISTING_MAX_ROWS, askedFor * LISTING_PAGE_SIZE)
      )
    }
  }

  // SF 9: the index lists what only it can order or narrow — and a
  // collection, which nothing else lists.
  const byIndex =
    subject.kind === 'collection' || narrows(narrowing) || indexOnly(wanted)
  if (ranked || byIndex) {
    const indexed = await loadFromIndex(
      subject,
      query,
      narrowing,
      wanted,
      sources,
      ctx,
      ranked ?? undefined
    )
    if (indexed) {
      if (hasFilters(notIndexed)) {
        devWarnOnce(
          'facets',
          'filters in the URL the search index does not apply are carried, ' +
            'unapplied'
        )
      }
      return {
        ...base,
        model: indexed.model,
        applied: { sort: wanted.id, page: indexed.page },
        unapplied: notIndexed,
        ...(indexed.rankingRevisionId
          ? {
              rankingRevisionId: indexed.rankingRevisionId,
              rankingProductIds: indexed.rankingProductIds,
            }
          : {}),
        failed: false,
      }
    }
    logUnresolved(
      'listing-index',
      subject.id,
      'the search index did not answer'
    )
  }

  if (hasFilters(everything)) {
    devWarnOnce(
      'unapplied',
      'filters in the URL are not applied: the catalogue order has no facets'
    )
  }
  const catalogueBase = { ...base, unapplied: everything }

  if (subject.kind === 'collection') {
    devWarnOnce(
      'collection',
      'a collection lists no products without the search index: no ' +
        "products/v1 RPC lists a collection's products"
    )
    return {
      ...catalogueBase,
      model: null,
      applied: { sort: DEFAULT_SORT.id, page: 1 },
      failed: false,
    }
  }

  const [listed, children, probe, offer] = await Promise.all([
    sources
      .categoryProducts(subject.id, LISTING_MAX_ROWS)
      .catch((error: unknown): ActionResult<CategoryProductList> => ({
        status: 'failed',
        reason: reasonOf(error),
      })),
    sources.subcategories(subject.id, ctx).catch(() => []),
    // One hit, for the rating facet and to learn whether the index answers;
    // not asked again when it has just failed above.
    byIndex
      ? Promise.resolve(null)
      : readIndex(
          sources.browse,
          browseInput(subject, {}, DEFAULT_SORT, 1, ctx.locale),
          1
        ),
    byIndex
      ? Promise.resolve(null)
      : readOffer(subject, {}, sources, ctx.locale),
  ])

  if (listed.status !== 'success') {
    logUnresolved('category', subject.id, listed)
    return {
      ...catalogueBase,
      model: model(subject, {
        products: [],
        total: 0,
        sort: DEFAULT_SORT,
        offered: [DEFAULT_SORT],
        subcategories: [],
      }),
      applied: { sort: DEFAULT_SORT.id, page: 1 },
      failed: true,
    }
  }

  const { items, complete } = listed.value
  if (!complete) {
    devWarnOnce(
      'max-rows',
      `a category past ${LISTING_MAX_ROWS} rows lists its first ` +
        `${LISTING_MAX_ROWS} and sorts by its own order only`
    )
  }

  const offered = sortsFor({
    complete,
    priced: items.length <= PRICE_SORT_MAX,
    created: items.every(item => ulidOf(item.id) !== undefined),
    indexed: probe !== null,
  })
  // An index row reaches here only when the index could not answer, and a
  // catalogue list cannot be put in its order.
  const sort =
    offered.includes(wanted) && !indexOnly(wanted) ? wanted : DEFAULT_SORT
  const lastPage = Math.max(1, Math.ceil(items.length / LISTING_PAGE_SIZE))
  const page = Math.min(Math.max(1, query.page ?? 1), lastPage)
  const shown = page * LISTING_PAGE_SIZE
  const positioned: OrderableItem[] = items.map((item, position) => ({
    id: item.id,
    position,
  }))

  let products: ProductTileModel[]
  let total: number
  if (sort.key === 'price') {
    // Ordering by price needs every product's price, not only the shown ones'.
    const tiles = await readTiles(
      sources,
      positioned.map(item => item.id),
      ctx
    )
    const priced = positioned.flatMap(item => {
      const tile = tiles[item.id]
      return tile ? [{ ...item, priceMinor: tile.price.amountMinor }] : []
    })
    products = orderListing(priced, sort)
      .slice(0, shown)
      .map(item => tiles[item.id] as ProductTileModel)
    total = priced.length
  } else {
    const ordered = orderListing(positioned, sort).slice(0, shown)
    const tiles = await readTiles(
      sources,
      ordered.map(item => item.id),
      ctx
    )
    products = ordered.flatMap(item => {
      const tile = tiles[item.id]
      return tile ? [tile] : []
    })
    // A product that could not be drawn is not one the shopper can reach.
    total = items.length - (ordered.length - products.length)
  }

  return {
    ...catalogueBase,
    model: model(subject, {
      products,
      total,
      sort,
      offered,
      subcategories: subcategoryTiles(
        children,
        viewAllTile(subject, items.find(item => item.thumbnail)?.thumbnail)
      ),
      // Nothing is narrowed here, so the facet is the whole category's.
      ...(probe
        ? drawnFilters(probe.facets, {}, offer ?? {}, listingFilterWords())
        : {}),
    }),
    applied: { sort: sort.id, page },
    failed: false,
  }
}

/** A collection's listing: its breadcrumbs and heading, nothing claiming it is empty. */
function ListingHeader({ subject }: { subject: ListingSubject }) {
  return (
    <div
      data-slot="listing-header"
      data-testid="listing-header"
      data-kind={subject.kind}
      className="flex flex-col"
    >
      <BreadcrumbBar items={subject.breadcrumbs} linkComponent={ClientLink} />
      <Container className="py-8">
        <H1>{subject.title}</H1>
        {subject.description ? (
          <Lead className="mt-3 max-w-3xl">{subject.description}</Lead>
        ) : null}
      </Container>
    </div>
  )
}

export interface ListingSlotProps {
  data: ListingData
  locale: string
}

/**
 * The loaded listing: a category's `ProductListing` with its URL wired
 * (`ListingControls`), or a collection's header. Opens no dialog (Baymard M3):
 * the filter sheet and the compare drawer open only on the shopper's click.
 */
export function ListingSlot({ data, locale }: ListingSlotProps) {
  if (!data.model) return <ListingHeader subject={data.subject} />

  // SF 17: the page's `search` bundle.
  const { t } = createTranslation('search')
  const emptyState = data.failed ? (
    <Empty data-testid="listing-empty">
      <EmptyTitle>{t('listing.failedTitle')}</EmptyTitle>
      <EmptyDescription>{t('listing.failedHint')}</EmptyDescription>
    </Empty>
  ) : (
    <Empty data-testid="listing-empty">
      <EmptyTitle>
        {t('listing.emptyTitle', { title: data.subject.title })}
      </EmptyTitle>
      <EmptyDescription>{t('listing.emptyHint')}</EmptyDescription>
    </Empty>
  )

  return (
    <ListingControls
      model={data.model}
      query={data.query}
      page={data.applied.page}
      locale={locale}
      rankingRevisionId={data.rankingRevisionId}
      rankingProductIds={data.rankingProductIds}
      emptyState={emptyState}
      {...(data.shelf
        ? {
            // SF 24 (W42): under the category's heading, above its products.
            header: (
              <ShelfRail
                shelf={data.shelf}
                heading={
                  // B723: a shelf served for nobody is the category's best
                  // sellers.
                  data.shelf.personal === false
                    ? t('listing.popular')
                    : t('listing.recommended')
                }
                locale={locale}
              />
            ),
          }
        : {})}
    />
  )
}
