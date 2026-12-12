/**
 * payable.ts — which of a shop's online ways to pay a pay page can take (SF 10
 * task 2). Pure, and deliberately **not** a client module: the exchange's page
 * asks it on the server, to decide whether to offer "Pay the difference" at
 * all (SF 21, W20), and the pay scenes ask it in the browser. A function
 * exported from a `'use client'` file cannot be called from a server
 * component — the page renders "Something went wrong" at request time, and
 * neither the unit specs nor `next build` notice.
 */

/** A way to pay online, as a pay page is told of it. */
export interface OnlinePayMethod {
  providerId: string
  code: string
  name: string
  /** Public settings only (a publishable key). */
  config: Record<string, unknown>
}

/** A card through Stripe's element, or a provider with nothing to fill in.
 * Others need a page of their own. */
export function payable(
  method: OnlinePayMethod
): 'card' | 'direct' | undefined {
  if (method.code === 'stripe') {
    return typeof method.config.publishable_key === 'string'
      ? 'card'
      : undefined
  }
  if (method.code === 'manual') return 'direct'
  return undefined
}
