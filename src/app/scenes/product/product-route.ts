import { productPath } from '@paakd/url-rules'
import { Code } from '@connectrpc/connect'
import { resolveProductURL } from '@paakd/actions'
import { jsonId } from '@paakd/actions/schema-id'
import type { Route } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { cache } from 'react'

import { isStorefrontLang } from '@app/lib/request-lang'
import {
  PRODUCT_CHECK_HEADER,
  PRODUCT_URL_ID_HEADER,
  PRODUCT_URL_SLUG_HEADER,
  PRODUCT_URL_KEY_HEADER,
  productRouteKey,
  readableProductId,
  validProductURLIdentity,
} from './product-check'

export interface ProductRoute {
  productId: string
  canonicalSlug: string
  redirectNeeded: boolean
}

export type ProductRouteQuery = Record<string, string | string[] | undefined>

/** Headers and authoritative retries share one request-local result. */
const readRoute = cache(
  async (
    lang: string,
    segment: string,
    kind: 'slug' | 'legacy'
  ): Promise<ProductRoute> => {
    if (!isStorefrontLang(lang) || !segment) notFound()
    let requestHeaders: Headers | undefined
    try {
      requestHeaders = await headers()
    } catch {
      /* A script has no request handoff. */
    }
    if (requestHeaders?.get(PRODUCT_CHECK_HEADER) === 'missing') notFound()
    const handedId = requestHeaders?.get(PRODUCT_URL_ID_HEADER) ?? ''
    const handedSlug = requestHeaders?.get(PRODUCT_URL_SLUG_HEADER) ?? ''
    if (
      requestHeaders?.get(PRODUCT_CHECK_HEADER) === 'showable' &&
      requestHeaders.get(PRODUCT_URL_KEY_HEADER) ===
        productRouteKey(lang, kind, segment) &&
      validProductURLIdentity(handedId, handedSlug)
    ) {
      return {
        productId: handedId,
        canonicalSlug: handedSlug,
        redirectNeeded: kind === 'legacy' || segment !== handedSlug,
      }
    }
    const productId =
      kind === 'legacy' && readableProductId(segment)
        ? jsonId('product', segment)
        : undefined
    const result = await resolveProductURL(
      productId ? { productId } : { slug: segment }
    )
    if (result.status === 'failed') {
      if (result.code === Code.NotFound) notFound()
      throw new Error('This product could not be loaded. Please try again.')
    }
    const { productId: id, canonicalSlug } = result.value
    if (!validProductURLIdentity(id, canonicalSlug))
      throw new Error('This product could not be loaded. Please try again.')
    return {
      productId: id,
      canonicalSlug,
      redirectNeeded: kind === 'legacy' || segment !== canonicalSlug,
    }
  }
)

export async function resolveProductRoute(
  lang: string,
  segment: string,
  kind: 'slug' | 'legacy' = 'slug'
): Promise<ProductRoute> {
  return await readRoute(lang, segment, kind)
}

/** Query values survive redirects; an absent fragment lets browsers inherit it. */
export function canonicalProductHref(
  lang: string,
  slug: string,
  query: ProductRouteQuery = {},
  suffix = ''
): Route {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    for (const entry of Array.isArray(value) ? value : [value])
      if (entry !== undefined) search.append(key, entry)
  }
  return `${productPath(lang, slug, { suffix })}${search.size ? `?${search}` : ''}` as Route
}
