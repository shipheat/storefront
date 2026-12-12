/**
 * product-view.ts — the product page's view signal, sent as a beacon (SF 24,
 * W39) to the storefront's own `/[lang]/recommendations/view`.
 *
 * Not a Server Action: Next runs a client's actions one at a time and holds
 * navigations behind them, and a view sent that way as the page hydrated made
 * the shopper's first click wait for it (DEVIATIONS D3). A beacon leaves that
 * queue alone and survives the navigation away. Fire-and-forget: it never
 * throws, and a lost view costs nothing the shopper sees.
 */
export function sendProductView(locale: string, productId: string): void {
  const url = `/${locale}/recommendations/view`
  const body = JSON.stringify({ productId })
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.sendBeacon === 'function' &&
      navigator.sendBeacon(
        url,
        new globalThis.Blob([body], { type: 'application/json' })
      )
    ) {
      return
    }
    // No beacon, or the browser would not queue one: a request that outlives
    // the page the same way.
    void fetch(url, {
      method: 'POST',
      body,
      keepalive: true,
      headers: { 'content-type': 'application/json' },
    }).catch(() => {})
  } catch {
    // Swallowed — see above.
  }
}
