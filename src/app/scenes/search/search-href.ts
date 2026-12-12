import { serializeListingQuery } from '@paakd/design'

/**
 * The results page for a query (SF Phase 3, task 8): where the search
 * overlay submits to. The query rides in `?q=` (DS 4 `listing-query`), so
 * the URL is the whole state and back returns to it.
 */
export function searchHref(lang: string, query: string): string {
  const search = serializeListingQuery({ filters: {}, q: query.trim() })
  return search ? `/${lang}/search?${search}` : `/${lang}/search`
}
