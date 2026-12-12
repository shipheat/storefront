import 'server-only'

import {
  currentTraceId,
  finderStep,
  getCollectionsByIds,
  getProductCategoriesByIds,
  getProductHype,
  getProductsByIds,
  listCategoryProducts,
  mapWithConcurrency,
  serveShelf,
  shopRegions,
  type VariantHypeView,
} from '@paakd/actions'
import type { GetProductResponse } from '@paakd/api'
import type {
  CategoryTileModel,
  FinderTurnModel,
  PostSummary,
  ProductTileModel,
  RecommendationShelfModel,
  ResolvedCollection,
  ResolvedData,
  VariantHype,
} from '@paakd/design'
import {
  planNeeds,
  postQueryKey,
  resolvePlan,
  RESOLVER_CONCURRENCY,
  unique,
  type CategoryListing,
  type ResolverNeeds,
  type ResolverSources,
  type SourceBatch,
} from '@paakd/design/cms-page'
import { cache } from 'react'
import { hypeEnabled } from '@app/lib/flags'
import { toProductDetailModel, toRecentlyViewedTile } from '../product/adapters'
import { collectionHref } from './collection-href'
import { finderTurnOf } from './finder-state'
import { loadPostsBySlugs, loadPostsForQuery } from './post-source'

/**
 * resolver.ts — a composed page's needs → `ResolvedData` (SF Phase 1, task 2).
 *
 * `collectNeeds` (DS 9) says which products, categories, collections, posts,
 * shelves and launch states a page's sections need; this reads them, once per
 * request:
 *
 * - **Batched.** Each kind is one call to its source with every id at once,
 *   and the kinds run side by side. Where `products/v1` has no batch RPC the
 *   source fans out one read per id, at most `RESOLVER_CONCURRENCY` (6) in
 *   flight — the same cap `@paakd/actions`' catalogue reads use.
 * - **Deduplicated.** An id is asked for once however many sections name it,
 *   and a second identical ask in the same request is answered from React
 *   `cache()` — `generateMetadata` and the page body can both resolve.
 * - **Partial.** A failure is logged with `{ kind, id, traceId }` and leaves
 *   that one key absent: the section that needed it renders its skeleton or
 *   its empty state, and every other id still resolves. Nothing here throws.
 *
 * The reads are behind an injectable `ResolverSources`, so the rules above are
 * specified against fakes; `createCatalogueSources` wires the real ones.
 *
 * Collecting, planning and batching live in `@paakd/design/cms-page`
 * (`resolve.ts`), shared with the merchant's page preview (MA Phase 7b); this
 * file adds the per-request memo, the trace-id log and the storefront's
 * sources, and re-exports the shared names its callers already import.
 */

export {
  collectResolverNeeds,
  DEFAULT_LISTING_LIMIT,
  postQueryKey,
  RESOLVER_CONCURRENCY,
} from '@paakd/design/cms-page'
export type {
  CategoryListing,
  Placement,
  PostQuery,
  ResolverNeeds,
  ResolverSources,
  SourceBatch,
  SourceContext,
} from '@paakd/design/cms-page'

const reasonOf = (error: unknown): string => {
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  const reason = (error as { reason?: unknown } | undefined)?.reason
  return typeof reason === 'string' ? reason : 'unknown'
}

function logUnresolved(kind: string, id: string, error: unknown): void {
  // eslint-disable-next-line no-console
  console.warn('[resolveNeeds] unresolved; its section renders without it', {
    kind,
    id,
    traceId: currentTraceId(),
    reason: reasonOf(error),
  })
}

/**
 * One store per server request (React `cache()`): per sources object, the
 * pending resolve for each distinct ask. Outside a Server Components render
 * `cache()` memoises nothing, so nothing is shared between requests.
 */
const requestScope = cache(
  () => new WeakMap<ResolverSources, Map<string, Promise<ResolvedData>>>()
)

/**
 * Resolves what a page needs. Never rejects: whatever could not be read is
 * absent from the result, and logged.
 */
export function resolveNeeds(
  needs: ResolverNeeds,
  locale: string,
  sources: ResolverSources = defaultSources
): Promise<ResolvedData> {
  const p = planNeeds(needs)
  const key = JSON.stringify([locale, p])
  const scope = requestScope()
  let memo = scope.get(sources)
  if (!memo) {
    memo = new Map()
    scope.set(sources, memo)
  }
  const known = memo.get(key)
  if (known) return known
  const pending = resolvePlan(p, locale, sources, logUnresolved)
  memo.set(key, pending)
  return pending
}

// ---- the real sources -------------------------------------------------------

/** `products/v1` reports no image size; the product adapter's aspect. */
const THUMBNAIL_WIDTH = 1200
const THUMBNAIL_HEIGHT = 1500

const warnedOnce = new Set<string>()
function devWarnOnce(key: string, message: string): void {
  if (process.env.NODE_ENV === 'production' || warnedOnce.has(key)) return
  warnedOnce.add(key)
  // eslint-disable-next-line no-console
  console.warn(`[resolveNeeds] ${message}`)
}

/**
 * A product page read → the tile a grid draws, through the product scene's own
 * adapter (the first variant stands in for price and image, as on the rail),
 * linked under the shopper's locale.
 */
function toProductTile(
  response: GetProductResponse,
  locale: string,
  unpricedCurrency?: string
): ProductTileModel | undefined {
  // B605: a product the shop set no price for is shown, as "Price not
  // available", in the shopper's currency.
  const model = toProductDetailModel(
    response,
    locale,
    unpricedCurrency ? { unpricedCurrency } : {}
  )
  const tile = model ? toRecentlyViewedTile(model, locale) : null
  // SF 9: a listed product may be compared; its id is the comparison's.
  return tile ? { ...tile, compareId: tile.id } : undefined
}

const failed = (result: PromiseSettledResult<unknown>) =>
  result.status === 'rejected' ? result.reason : undefined

/**
 * The shopper's currency: their region's, as the header's region switch
 * decides it (`shopRegions`: the region they chose, their cart's, their
 * country's, else the first — `resolveCartContext`'s order), or undefined when
 * the shop has no region to take one from.
 *
 * Not `resolveCartContext`: it reads the regions, their countries and the
 * sales channels afresh on every request, and since B605 asked it for every
 * page of product tiles, a category page and a search page each paid those
 * three reads (B712). The regions here are kept across requests and the header
 * reads them on every page, so a warm page pays nothing, as
 * `servePlacement` already does.
 */
async function shopperCurrency(): Promise<string | undefined> {
  try {
    const regions = await shopRegions()
    if (!regions.ok) return undefined
    const current = regions.regions.find(
      region => region.id === regions.currentId
    )
    return current?.currencyCode || undefined
  } catch {
    return undefined
  }
}

/**
 * The sources a storefront page resolves from: `products/v1` through
 * `@paakd/actions`' catalogue reads, `recommendations/v1` through
 * `serveShelf`, `hype/v1` through `getProductHype` (behind `hype.enabled`),
 * and posts through `post-source.ts`.
 */
export function createCatalogueSources(
  options: { currencyCode?: string } = {}
): ResolverSources {
  const readOptions = options.currencyCode
    ? { currencyCode: options.currencyCode }
    : {}

  async function tiles(
    ids: string[],
    locale: string
  ): Promise<SourceBatch<ProductTileModel>> {
    const [batch, unpricedCurrency] = await Promise.all([
      getProductsByIds(ids, readOptions),
      options.currencyCode ?? shopperCurrency(),
    ])
    const values: Record<string, ProductTileModel> = {}
    const errors: Record<string, unknown> = { ...batch.errors }
    for (const [id, response] of Object.entries(batch.values)) {
      try {
        const tile = toProductTile(response, locale, unpricedCurrency)
        if (tile) values[id] = tile
        else errors[id] = 'the product has no variant to show'
      } catch (error) {
        errors[id] = error
      }
    }
    return { values, errors }
  }

  return {
    products: (ids, ctx) => tiles(ids, ctx.locale),

    async categories(ids, ctx) {
      const batch = await getProductCategoriesByIds(ids, {
        withThumbnail: true,
      })
      const values: Record<string, CategoryTileModel> = {}
      const errors: Record<string, unknown> = { ...batch.errors }
      for (const [id, { category, thumbnail }] of Object.entries(
        batch.values
      )) {
        if (category.isInternal || !category.isActive) {
          errors[id] = 'the category is not live'
          continue
        }
        if (!thumbnail) {
          // Baymard L15: a category tile without an image is text-only
          // navigation. `products/v1` categories carry no image, and this one
          // has no published product to borrow one from.
          // eslint-disable-next-line no-console
          console.warn('[resolveNeeds] content: category has no image', {
            kind: 'category',
            id,
            traceId: currentTraceId(),
          })
          errors[id] = 'no image'
          continue
        }
        values[id] = {
          title: category.name,
          href: `/${ctx.locale}/c/${category.slug || id}`,
          ...(category.description ? { subtitle: category.description } : {}),
          image: {
            src: thumbnail,
            alt: category.name,
            width: THUMBNAIL_WIDTH,
            height: THUMBNAIL_HEIGHT,
          },
        }
      }
      return { values, errors }
    },

    async categoryProducts(requests, ctx) {
      // List every category first, then read all their products as one batch:
      // two categories sharing a product read it once, and the product reads
      // stay under one concurrency cap instead of one per category.
      const pages = await mapWithConcurrency(
        requests,
        RESOLVER_CONCURRENCY,
        ({ categoryId, limit }) => listCategoryProducts({ categoryId, limit })
      )
      const ids = unique(
        pages.flatMap(page =>
          page.status === 'fulfilled' && page.value.status === 'success'
            ? page.value.value.items.map(item => item.id)
            : []
        )
      )
      const products =
        ids.length > 0 ? await tiles(ids, ctx.locale) : { values: {} }

      const values: Record<string, CategoryListing> = {}
      const errors: Record<string, unknown> = {}
      requests.forEach(({ categoryId }, index) => {
        const page = pages[index]!
        if (page.status === 'rejected') {
          errors[categoryId] = failed(page)
          return
        }
        if (page.value.status !== 'success') {
          errors[categoryId] = page.value.reason
          return
        }
        const listed = page.value.value.items
          .map(item => products.values[item.id])
          .filter((tile): tile is ProductTileModel => tile !== undefined)
        // `ListCategoryProducts` reports no total; what was listed is the
        // honest lower bound.
        values[categoryId] = { products: listed, total: listed.length }
      })
      return { values, errors }
    },

    async collections(requests, ctx) {
      // No products/v1 RPC lists a collection's products (see
      // evidence/02-rpc-availability.txt), so a collection resolves to its
      // heading and link with no products until the API gains one.
      devWarnOnce(
        'collection-products',
        'collections resolve without products: products/v1 cannot list a ' +
          "collection's products yet"
      )
      const batch = await getCollectionsByIds(
        requests.map(request => request.collectionId)
      )
      const values: Record<string, ResolvedCollection> = {}
      for (const [id, collection] of Object.entries(batch.values)) {
        values[id] = {
          id,
          title: collection.title,
          href: `/${ctx.locale}${collectionHref(collection.slug || id)}`,
          products: [],
          total: 0,
        }
      }
      return { values, errors: batch.errors }
    },

    async posts(slugs, ctx) {
      return { values: await loadPostsBySlugs(slugs, ctx.locale) }
    },

    async postQueries(queries, ctx) {
      const results = await mapWithConcurrency(
        queries,
        RESOLVER_CONCURRENCY,
        query => loadPostsForQuery(query, ctx.locale)
      )
      const values: Record<string, PostSummary[]> = {}
      const errors: Record<string, unknown> = {}
      queries.forEach((query, index) => {
        const result = results[index]!
        if (result.status === 'fulfilled')
          values[postQueryKey(query)] = result.value
        else errors[postQueryKey(query)] = result.reason
      })
      return { values, errors }
    },

    async shelves(placements, ctx) {
      // SF 2: a page that names no currency serves its shelves in the
      // shopper's — their region's, kept across requests (B712) — rather than
      // the product scene's old "USD". With none to name, no shelf is served.
      const currencyCode = options.currencyCode ?? (await shopperCurrency())
      if (!currencyCode) {
        return {
          values: {},
          errors: Object.fromEntries(
            placements.map(({ code }) => [code, 'no currency to price in'])
          ),
        }
      }
      const results = await mapWithConcurrency(
        placements,
        RESOLVER_CONCURRENCY,
        placement =>
          serveShelf({
            placement: placement.code,
            ...(placement.anchorProductId
              ? { productId: placement.anchorProductId }
              : {}),
            ...(placement.n !== undefined ? { n: placement.n } : {}),
            locale: ctx.locale,
            currencyCode,
          })
      )
      const values: Record<string, RecommendationShelfModel> = {}
      const errors: Record<string, unknown> = {}
      placements.forEach(({ code }, index) => {
        const result = results[index]!
        if (result.status === 'rejected') errors[code] = result.reason
        else if (result.value.status !== 'success') {
          errors[code] = result.value.reason
        } else if (!result.value.value) {
          // No subject to recommend for, or the recommender degraded.
          errors[code] = 'no shelf served'
        } else values[code] = result.value.value
      })
      return { values, errors }
    },

    async hype(productIds) {
      // `hype.enabled` ships dark: with it off nothing is read, and every
      // spotlight renders as the plain product spotlight.
      if (!(await hypeEnabled())) return { values: {} }
      const results = await mapWithConcurrency(
        productIds,
        RESOLVER_CONCURRENCY,
        productId => getProductHype({ productId })
      )
      const values: Record<string, VariantHype[]> = {}
      const errors: Record<string, unknown> = {}
      productIds.forEach((id, index) => {
        const result = results[index]!
        if (result.status === 'rejected') errors[id] = result.reason
        else if (result.value.status !== 'success') {
          errors[id] = result.value.reason
        } else {
          // The action restates the design's `VariantHype` rather than
          // importing it (see `scenes/product/hype.ts`); the shapes match.
          values[id] = result.value.value.map(
            (variant: VariantHypeView) => variant as VariantHype
          )
        }
      })
      return { values, errors }
    },

    async finders(finderIds) {
      // DS 27: each `guided-finder` section's opening question, by finder id.
      // A finder that is not there (`null`) or cannot be read is left out,
      // and its section draws nothing.
      const results = await mapWithConcurrency(
        finderIds,
        RESOLVER_CONCURRENCY,
        // The opening shows a question, not matches: count them only.
        finderId => finderStep({ finderId, answers: [], size: 1 })
      )
      const values: Record<string, FinderTurnModel> = {}
      const errors: Record<string, unknown> = {}
      for (let index = 0; index < finderIds.length; index++) {
        const id = finderIds[index]!
        const result = results[index]!
        if (result.status === 'rejected') errors[id] = result.reason
        else if (result.value.status !== 'success') {
          errors[id] = result.value.reason
        } else if (!result.value.value) errors[id] = 'no finder'
        else {
          // An opening that is already over has nothing to ask, and the
          // section draws nothing for it, so no matches are read here.
          values[id] = finderTurnOf(result.value.value)
        }
      }
      return { values, errors }
    },
  }
}

/** The storefront's sources, for pages that resolve without injecting any. */
export const defaultSources: ResolverSources = createCatalogueSources()
