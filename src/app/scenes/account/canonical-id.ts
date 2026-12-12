import { jsonId } from '@paakd/actions/schema-id'

/**
 * canonical-id.ts — the one URL of a shopper's order or case page (B478).
 *
 * The pages are addressed by the record's JSON id (`ord_…`, `rtn_…`,
 * `exch_…`, `clm_…`). An emailed link or a bookmark may name the record bare
 * or as a UUID; the page still finds it and moves the browser to the one URL.
 */
export type AccountRecordKind = 'order' | 'return' | 'exchange' | 'claim'

const PAGES: Record<AccountRecordKind, string> = {
  order: 'orders',
  return: 'returns',
  exchange: 'exchanges',
  claim: 'claims',
}

/**
 * canonicalAccountPath answers the page's path by the record's JSON id, and
 * whether the URL asked for named it some other way. Undefined when the id is
 * not an id: the page answers 404.
 */
export function canonicalAccountPath(
  lang: string,
  kind: AccountRecordKind,
  id: string
): { id: string; path: string; moved: boolean } | undefined {
  const canonical = jsonId(kind, decodeURIComponent(id ?? ''))
  if (!canonical) return undefined
  return {
    id: canonical,
    path: `/${lang}/account/${PAGES[kind]}/${canonical}`,
    moved: canonical !== id,
  }
}
