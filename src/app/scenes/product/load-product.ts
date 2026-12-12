import {
  getProductsByIds,
  resolveCartContext,
  recommendSize,
  type RecommendSizeResult,
  type CartContextResult,
} from '@paakd/actions'
import type { GetProductResponse } from '@paakd/api'
import type { ProductDetailModel } from '@paakd/design'
import { cache } from 'react'
import { Code } from '@connectrpc/connect'
import { toProductDetailModel } from './adapters'

/**
 * load-product.ts — the product page's read of `products/v1` (SF Phase 2).
 *
 * `getProductsByIds` is one `GetProducts` call (per fifty ids, B230) with the
 * shopper's currency and region, each product answered as `GetProduct`
 * answers it, so each variant comes back priced the way the cart will price it.
 * The context is resolved once by the caller (`resolveCartContext`, cached per
 * request) and passed in, so a page that reads several products asks for the
 * region once. B732: the product itself is read for the shopper's own cart,
 * so its stock and "Only N left" count the units their cart holds as theirs;
 * the rails and titles show no count and read no cart.
 *
 * A definitive absence is null; a primary product read that fails throws a
 * retryable error so the route does not label an outage as a missing product.
 * Optional batches (recently viewed and titles) still degrade independently.
 */

export class ProductReadUnavailable extends Error {
  constructor() {
    super('This product could not be loaded. Please try again.')
    this.name = 'ProductReadUnavailable'
  }
}

function readOptions(context: CartContextResult) {
  return context.ok
    ? {
        currencyCode: context.value.currencyCode,
        regionId: context.value.regionId,
      }
    : undefined
}

/**
 * One `GetProducts` read per request per (product, currency, region). B521:
 * the product route's metadata and its page both read the product, in the
 * same request, and the catalogue is asked once. Keyed by strings, not by the
 * context object, so two callers with equal contexts share the read.
 */
const readProduct = cache(
  async (
    productId: string,
    currencyCode: string,
    regionId: string
  ): Promise<GetProductResponse | null> => {
    // B732: the cart is the cookie's, read by the action in this request,
    // so the metadata and the page still share one read.
    const batch = await getProductsByIds([productId], {
      currencyCode,
      regionId,
      shopperCart: true,
    })
    const failure = batch.errors?.[productId]
    if (failure && failure.code !== Code.NotFound)
      throw new ProductReadUnavailable()
    return batch.values[productId] ?? null
  }
)

/** One product, or `null` only when the product itself is absent. */
export async function loadProduct(
  productId: string,
  context: CartContextResult
): Promise<GetProductResponse | null> {
  if (!productId) return null
  if (!context.ok) {
    if (context.failure === 'not_configured') return null
    throw new ProductReadUnavailable()
  }
  try {
    return await readProduct(
      productId,
      context.value.currencyCode,
      context.value.regionId
    )
  } catch {
    throw new ProductReadUnavailable()
  }
}

/**
 * Several products in one batch, in the order asked for; the ones that cannot
 * be read are left out (the recently viewed rail, at most twelve).
 */
export async function loadProducts(
  productIds: string[],
  context: CartContextResult
): Promise<GetProductResponse[]> {
  const options = readOptions(context)
  if (productIds.length === 0 || !options) return []
  try {
    const batch = await getProductsByIds(productIds, options)
    return productIds
      .map(id => batch.values[id])
      .filter((response): response is GetProductResponse => Boolean(response))
  } catch {
    return []
  }
}

/**
 * The titles of several products, keyed by the id asked for, in one batch
 * read (SF 9 task 02: `account/reviews` names what each review is about). A
 * product that cannot be read has no entry.
 */
export async function loadProductTitles(
  productIds: string[],
  context: CartContextResult
): Promise<Record<string, string>> {
  const summaries = await loadProductSummaries(productIds, context)
  return Object.fromEntries(
    Object.entries(summaries).map(([id, product]) => [id, product.title])
  )
}

/** Titles and current handles from the same bounded batch read. */
export async function loadProductSummaries(
  productIds: string[],
  context: CartContextResult
): Promise<Record<string, { title: string; slug: string }>> {
  const options = readOptions(context)
  const ids = Array.from(new Set(productIds.filter(Boolean)))
  if (ids.length === 0 || !options) return {}
  try {
    const batch = await getProductsByIds(ids, options)
    return Object.fromEntries(
      ids.flatMap(id => {
        const product = batch.values[id]?.product
        return product?.title
          ? [[id, { title: product.title, slug: product.slug }]]
          : []
      })
    )
  } catch {
    return {}
  }
}

/**
 * The product page's model for a route that only has the product id — the
 * size sheet and the write-review dialog — read in the shopper's context.
 * `null` when there is no product to show. Read once per request per
 * (product, locale) — the route and its slots ask together (Phase 79).
 */
export const loadProductModel = cache(
  async (
    productId: string,
    locale: string
  ): Promise<ProductDetailModel | null> => {
    let context: CartContextResult
    try {
      context = await resolveCartContext()
    } catch {
      throw new ProductReadUnavailable()
    }
    try {
      const response = await loadProduct(productId, context)
      if (!response) return null
      return toProductDetailModel(
        response,
        locale,
        context.ok ? { currency: context.value.currencyCode } : {}
      )
    } catch (error) {
      if (error instanceof ProductReadUnavailable) throw error
      return null
    }
  }
)

/** A product without size choices never calls the recommender. */
export const loadSizeAdvice = cache(
  async (
    productId: string,
    product: ProductDetailModel
  ): Promise<RecommendSizeResult> => {
    if (product.sizes.length === 0) return { ok: false }
    try {
      return await recommendSize({ productId })
    } catch {
      return { ok: false }
    }
  }
)
