import { COMPARE_MAX } from '@paakd/store'

/**
 * compare-ids.ts — the `/compare?ids=` URL (SF 9 task 03), read on the server
 * and written by the browser. Not `'use server'`: plain functions both sides
 * import.
 */

/** A `products/v1` product id: `prd_` and a ULID. */
const PRODUCT_ID = /^prd_[0-9a-z]{26}$/i

/**
 * The product ids a `?ids=` value names, comma-separated (a repeated `ids`
 * is read too): in order, each once, at most `COMPARE_MAX`. Anything that is
 * not a product id is dropped, so the page never reads what it cannot show.
 */
export function parseCompareIds(raw: string | string[] | undefined): string[] {
  const values = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw]
  const ids: string[] = []
  for (const value of values) {
    for (const part of value.split(',')) {
      const id = part.trim()
      if (!PRODUCT_ID.test(id) || ids.includes(id)) {
        continue
      }
      ids.push(id)
      if (ids.length === COMPARE_MAX) {
        return ids
      }
    }
  }
  return ids
}

/** The compare page for `ids`, shareable as it stands. */
export function compareHref(lang: string, ids: string[]): string {
  return ids.length > 0
    ? `/${lang}/compare?ids=${ids.join(',')}`
    : `/${lang}/compare`
}
