import { legacyProductPath, productPath } from '@paakd/url-rules'

/** Use a loaded slug, with an explicit ID fallback for historical snapshots. */
export function productHref(
  lang: string | undefined,
  productId: string | undefined,
  variantId?: string,
  slug?: string
): string {
  if (!productId) return lang ? `/${lang}` : '/'
  return slug
    ? productPath(lang, slug, { variantId })
    : legacyProductPath(lang, productId, variantId)
}
