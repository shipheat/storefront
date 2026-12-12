/**
 * reorder-labels.ts — what the order page says around "order these again"
 * (SF 3 task 10): the `orders` namespace's `reorder.*` keys, shaped for
 * `AccountOrderDetail`. The button's own label is the DS block's
 * (`detail.reorder`). `{added}` and `{requested}` stay single-braced: the
 * scene fills them, next-translate leaves them alone.
 *
 * Not a `'use client'` module: the page builds the labels on the server and
 * the scene reads the defaults.
 */

type Translate = (_key: string, _query?: Record<string, unknown>) => string

export interface ReorderLabels {
  /** Said while the cart is being filled. */
  pending: string
  /** Some lines went in, some did not. */
  partialTitle: string
  partialDescription: string
  /** Not one line could be added. */
  noneTitle: string
  // One per `ReorderSkipReason`.
  unavailable: string
  outOfStock: string
  notReorderable: string
  unknown: string
  /** A line that went in short: "Only {added} of {requested} added". */
  reduced: string
  goToCart: string
  /** Not this customer's order, or not an order at all. */
  refused: string
  /** Anything else: the cart is as it was. */
  failed: string
}

export const REORDER_LABEL_KEYS = [
  'pending',
  'partialTitle',
  'partialDescription',
  'noneTitle',
  'unavailable',
  'outOfStock',
  'notReorderable',
  'unknown',
  'reduced',
  'goToCart',
  'refused',
  'failed',
] as const satisfies readonly (keyof ReorderLabels)[]

export const DEFAULT_REORDER_LABELS: ReorderLabels = {
  pending: 'Adding these items to your cart…',
  partialTitle: 'Some items could not be added',
  partialDescription: 'Everything else is in your cart.',
  noneTitle: 'None of these items could be added',
  unavailable: 'No longer sold',
  outOfStock: 'Out of stock',
  notReorderable: 'Cannot be ordered again from here',
  unknown: 'Could not be added',
  reduced: 'Only {added} of {requested} added',
  goToCart: 'Go to cart',
  refused: 'This order cannot be ordered again.',
  failed:
    'We could not add these items. Your cart has not changed. Please try again.',
}

export function reorderLabels(t: Translate): ReorderLabels {
  const labels = { ...DEFAULT_REORDER_LABELS }
  for (const key of REORDER_LABEL_KEYS) labels[key] = t(`reorder.${key}`)
  return labels
}
