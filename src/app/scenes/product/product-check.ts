import { Code } from '@connectrpc/connect'
import { createProductsServiceAPIClient } from '@paakd/api'
import { configPropFromEnv, type GetConfigProp } from '@paakd/config'

/**
 * The proxy resolves permanent URL ownership before a document streams, so
 * aliases receive an HTTP redirect and missing products receive a real 404.
 * The authoritative read uses the shop's trusted sales channel, without
 * search or shopper pricing. Transient failures remain unknown.
 */

export type ProductCheck = 'showable' | 'missing' | 'unknown'

/**
 * B563: the request header the proxy hands the page its check's answer in, so
 * a page the proxy already answered 404 for reads nothing about the product.
 * The proxy sets it only for a product page load it checked, and removes it
 * from every incoming request; the page acts only on `missing`.
 */
export const PRODUCT_CHECK_HEADER = 'x-product-check'

/**
 * How long the check waits for the catalogue. The page's shell waits for the
 * proxy, so a slow catalogue delays every product page's first byte by at most
 * this much; past it, the request goes on to the page unchecked.
 */
export const PRODUCT_CHECK_TIMEOUT_MS = 1_500

/**
 * The ids the backend can read: `prd_` and a lowercase ULID, or a UUID, as
 * the compatibility selector spells them, and as
 * `schemaid.ParseIDStrict` then parses them (B550). A ULID holds 128 bits in
 * 26 characters of 5, so its first character is 0–7: one above overflows
 * (`ulid.ErrOverflow`). The backend refuses any other id (`InvalidArgument`),
 * and the page turns that into "can't find" too, so such an id is missing
 * without a read.
 */
const PRODUCT_ID =
  /^(prd_[0-7][0-9a-hjkmnp-tv-z]{25}|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/

/** The nil id, in both spellings: `ParseIDStrict` refuses it (B550). */
const NIL_ID = /^(prd_0{26}|0{8}-0{4}-0{4}-0{4}-0{12})$/

/**
 * Whether the backend can read `id` as a product id at all (B550). An id it
 * cannot is a product no read can find, so the page answers "can't find"
 * without one (B563).
 */
export const readableProductId = (id: string): boolean =>
  PRODUCT_ID.test(id) && !NIL_ID.test(id)

/**
 * Whether the backend refused the id itself (B550): `ResolveProductURL` answers
 * `InvalidArgument` `invalid product ID "<id>": bad record id` for an id that
 * passes the proto's pattern and that `ParseIDStrict` cannot read
 * (`interfaces/rpc/products/product.go`). `readableProductId` turns such ids away
 * already; this catches a rule it does not know of yet.
 *
 * Its other `InvalidArgument` answers are about the request, not the product
 * (the headers interceptor's `missing x-region header`), and stay `unknown`.
 */
const refusesTheId = (
  error: { code: Code; reason?: unknown },
  productId: string
): boolean =>
  error.code === Code.InvalidArgument &&
  typeof error.reason === 'string' &&
  error.reason.startsWith('invalid product ID') &&
  error.reason.includes(productId)

/** The request headers the page's reads send (`createHeadersInterceptor`). */
const PAGE_HEADERS = [
  'x-original-host',
  'x-sitepath',
  'x-locale',
  'x-region',
] as const

function configFromEnv(): GetConfigProp {
  return configPropFromEnv()
}
/** Compatibility status facade; ownership and visibility are resolved together. */
export async function checkProduct(
  productId: string,
  pageHeaders: Headers
): Promise<ProductCheck> {
  if (!readableProductId(productId)) return 'missing'
  return (await checkProductURL({ productId }, pageHeaders)).status
}

/** The proxy strips these from every incoming request before setting its own. */
export const PRODUCT_URL_ID_HEADER = 'x-product-url-id'
export const PRODUCT_URL_SLUG_HEADER = 'x-product-url-slug'
export const PRODUCT_URL_KEY_HEADER = 'x-product-url-key'

export type ProductURLSelector =
  | { slug: string; productId?: never }
  | { productId: string; slug?: never }

export type ProductURLCheck =
  | { status: 'showable'; productId: string; canonicalSlug: string }
  | { status: 'missing' | 'unknown' }

export function productRouteKey(
  lang: string,
  kind: 'slug' | 'legacy',
  segment: string
): string {
  return `${lang}:${kind}:${encodeURIComponent(segment)}`
}

export function validProductURLIdentity(
  productId: string,
  slug: string
): boolean {
  return (
    productId.startsWith('prd_') &&
    readableProductId(productId) &&
    slug.length <= 120 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  )
}

async function readProductURL(
  selector: ProductURLSelector,
  pageHeaders: Headers
): Promise<ProductURLCheck> {
  try {
    const client = await createProductsServiceAPIClient({
      conf: configFromEnv(),
      headers: Object.fromEntries(
        PAGE_HEADERS.map(name => [name, pageHeaders.get(name)])
      ),
    })
    const answer = await client.resolveProductURL({
      selector:
        typeof selector.slug === 'string'
          ? { case: 'slug', value: selector.slug }
          : { case: 'productId', value: selector.productId! },
    })
    if (answer.isErr())
      return {
        status:
          answer.error.code === Code.NotFound ||
          (selector.productId !== undefined &&
            refusesTheId(answer.error, selector.productId))
            ? 'missing'
            : 'unknown',
      }
    const { productId, canonicalSlug } = answer.value
    if (!validProductURLIdentity(productId, canonicalSlug))
      return { status: 'unknown' }
    return { status: 'showable', productId, canonicalSlug }
  } catch {
    return { status: 'unknown' }
  }
}

/** One bounded authoritative ownership read, independent of search/pricing. */
export async function checkProductURL(
  selector: ProductURLSelector,
  pageHeaders: Headers
): Promise<ProductURLCheck> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<ProductURLCheck>(resolve => {
    timer = setTimeout(
      () => resolve({ status: 'unknown' }),
      PRODUCT_CHECK_TIMEOUT_MS
    )
  })
  try {
    return await Promise.race([readProductURL(selector, pageHeaders), timeout])
  } finally {
    clearTimeout(timer)
  }
}
