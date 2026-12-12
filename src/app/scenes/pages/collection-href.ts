/**
 * collection-href.ts — where the storefront serves a collection (B873).
 *
 * A collection's CMS page is stored at `/collections/<handle>`
 * (`collectionPath`, the page's `url`), but since af79b615b the storefront
 * serves it at `/co/<handle>` and `/collections/<handle>` answers 308
 * (`proxy.ts`). A link, canonical, breadcrumb or sitemap entry to the stored
 * path costs the shopper a redirect and tells a crawler the canonical is not
 * the page. No imports: the sitemap and the resolver share it.
 */

/** Where the storefront serves the collection at `handle`, under the locale:
 * every link, canonical, breadcrumb and sitemap entry uses this one. */
export const collectionHref = (handle: string) => `/co/${handle}`

/** `/collections/<handle>`, the stored path, as the served one — or undefined
 * for any other path. */
export const collectionHrefOfPath = (path: string): string | undefined => {
  const handle = /^\/collections\/([^/?#]+)\/?$/.exec(path)?.[1]
  return handle ? collectionHref(handle) : undefined
}
