import type { SortOption } from '@paakd/design'

/**
 * listing-sort.ts — the one table a category listing's sort options come from
 * (SF Phase 1, task 4; Baymard L2).
 *
 * A row is a URL value (`?sort=price_asc`), a label, the key it orders by and
 * a direction. Phase 70's `rating_avg` and `sales_30d` are two more rows —
 * "Top rated" and "Best selling" (SF Phase 9, task 05) — and two more keys.
 *
 * `products/v1` sorts nothing: `ListCategoryProducts` pages by limit/offset in
 * the category's own order, and `SearchProducts` drops its parameters
 * (`evidence/02-rpc-availability.txt`). So a row is offered only where the
 * storefront can apply it to the **whole** category, never to the page it
 * happens to hold (`sortsFor`): the category's own order always; newest and
 * price once the listing holds every product (DEVIATIONS D60). The select
 * never names an order the grid is not in.
 *
 * SF Phase 9: the search index (`SearchProducts` with no text — a browse)
 * orders a whole listing by any row, and is the only thing that holds
 * `rating_avg` and `sales_30d`. So top rated and best selling are offered
 * exactly where the index answers (`indexed`), and a listing sorted by
 * them is the index's order, never re-sorted here.
 */

/** What a row orders by. */
export type SortKey =
  /** The category's own order, as `ListCategoryProducts` returns it. */
  | 'position'
  /** The tile's price (`PriceModel.amountMinor`). */
  | 'price'
  /** When the product was created — the time in its ULID id. */
  | 'created'
  /** Average review rating (Phase 70 `rating_avg`): the index's alone. */
  | 'rating'
  /** Units sold in 30 days (Phase 70 `sales_30d`): the index's alone. */
  | 'sales'

export interface ListingSort {
  /** The URL value: `?sort=<id>`. */
  id: string
  label: string
  key: SortKey
  direction: 'asc' | 'desc'
}

export const LISTING_SORTS = [
  { id: 'featured', label: 'Featured', key: 'position', direction: 'asc' },
  {
    id: 'price_asc',
    label: 'Price: low to high',
    key: 'price',
    direction: 'asc',
  },
  {
    id: 'price_desc',
    label: 'Price: high to low',
    key: 'price',
    direction: 'desc',
  },
  { id: 'newest', label: 'Newest', key: 'created', direction: 'desc' },
  { id: 'top_rated', label: 'Top rated', key: 'rating', direction: 'desc' },
  {
    id: 'best_selling',
    label: 'Best selling',
    key: 'sales',
    direction: 'desc',
  },
] as const satisfies readonly ListingSort[]

/** The category's own order: always applicable, and what an unknown value means. */
export const DEFAULT_SORT: ListingSort = LISTING_SORTS[0]

/** A URL value → its row; anything else (absent, retired, made up) → the default. */
export function findSort(id: string | undefined): ListingSort {
  return LISTING_SORTS.find(row => row.id === id) ?? DEFAULT_SORT
}

/** Rows → the listing's `SortOption`s. */
export function sortOptions(rows: readonly ListingSort[]): SortOption[] {
  return rows.map(({ id, label }) => ({ id, label }))
}

/** What the listing holds, which decides the orders it can apply truthfully. */
export interface SortCapabilities {
  /** Every published product of the category is in the list. */
  complete: boolean
  /** …and every one of them has a price read. */
  priced: boolean
  /** …and every id carries its creation time (a ULID). */
  created: boolean
  /** The search index answers this listing (SF 9): it can order by anything. */
  indexed?: boolean
}

/** A listing the search index orders: every row applies to all of it. */
export const INDEX_ORDERS: SortCapabilities = {
  complete: true,
  priced: true,
  created: true,
  indexed: true,
}

/** A row only the search index can apply (the catalogue read holds no rating or sales). */
export function indexOnly(row: ListingSort): boolean {
  return row.key === 'rating' || row.key === 'sales'
}

function canOrderBy(key: SortKey, can: SortCapabilities): boolean {
  switch (key) {
    case 'position':
      return true
    case 'price':
      return can.complete && can.priced
    case 'created':
      return can.complete && can.created
    case 'rating':
    case 'sales':
      return can.indexed === true
  }
}

/** The rows a listing holding this much can apply to the whole category. */
export function sortsFor(can: SortCapabilities): ListingSort[] {
  return LISTING_SORTS.filter(row => canOrderBy(row.key, can))
}

/** Crockford base32, lower case, as `products/v1` ids spell it (`relations.proto`). */
const PREFIXED_ULID = /^[a-z]+_([0-9a-hjkmnp-tv-z]{26})$/

/**
 * The ULID of a `prd_…` id. Its first ten characters are the creation time in
 * milliseconds (`packages/ent/schema/schemaid`: `NewID` is a ULID of
 * `time.Now()`), so ids compare in creation order.
 */
export function ulidOf(id: string): string | undefined {
  return PREFIXED_ULID.exec(id)?.[1]
}

/** One product as the orders see it. */
export interface OrderableItem {
  id: string
  /** Its index in the category's own order. */
  position: number
  /** Present once its tile was read. */
  priceMinor?: number
}

function compareBy(key: SortKey, a: OrderableItem, b: OrderableItem): number {
  switch (key) {
    case 'position':
      return a.position - b.position
    case 'price':
      return (
        (a.priceMinor ?? Number.POSITIVE_INFINITY) -
        (b.priceMinor ?? Number.POSITIVE_INFINITY)
      )
    case 'created': {
      const x = ulidOf(a.id) ?? ''
      const y = ulidOf(b.id) ?? ''
      return x < y ? -1 : x > y ? 1 : 0
    }
    // The index's order: the items arrive in it (their `position`).
    case 'rating':
    case 'sales':
      return 0
  }
}

/**
 * The items in a row's order, ties in the category's own; a new array. Call it
 * only with a row `sortsFor` offered for these items.
 */
export function orderListing<T extends OrderableItem>(
  items: readonly T[],
  sort: ListingSort
): T[] {
  const sign = sort.direction === 'desc' ? -1 : 1
  return [...items].sort(
    (a, b) => sign * compareBy(sort.key, a, b) || a.position - b.position
  )
}
