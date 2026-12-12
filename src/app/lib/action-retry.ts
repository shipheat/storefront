/**
 * action-retry.ts — a storefront action whose request failed on its way is
 * tried once more (B592).
 *
 * On `stacked` (2026-10-15) storefront requests came back HTTP 503 now and
 * then from Cloudflare's edge, before they reached the shop: nginx on the
 * kiosk and the host proxy logged none. An add-to-cart was lost that way and
 * a later click worked. The owner's rule: an action that fails with a 503 (or
 * a network failure) is tried once more, and if that fails too the shopper is
 * told, by the surface's own error. Never silence, and never more than twice.
 *
 * Only the browser can see such a failure. Next's client rejects a Server
 * Action whose answer is not the action's own — an edge's error page, with no
 * `text/x-component` — as "An unexpected response was received from the
 * server." (`server-action-reducer.js`, E394), and `fetch` rejects with a
 * `TypeError` when the request got no answer at all. An answer the action gave
 * (a refusal, a result, the server's own error) is never repeated.
 *
 * A retry sends the same request again, so wrap only an action that is safe to
 * repeat: one that sets something to a value (a checkout step), a read, or a
 * write that carries its own command id (`addToCart`'s `commandId`, which the
 * cart replays rather than applying twice).
 */

/** Next's words for an answer that is not the action's own (E394). */
const UNEXPECTED_RESPONSE =
  'An unexpected response was received from the server.'

/** How `fetch` words a request that got no answer, by browser. */
const NETWORK_FAILURES = [
  'Failed to fetch', // Chromium
  'NetworkError when attempting to fetch resource.', // Firefox
  'Load failed', // Safari
  'Network request failed',
]

/** How long the second try waits: an edge hiccup, not an outage. */
export const RETRY_DELAY_MS = 400

/** True for a request that failed before the action could answer it. */
export function failedOnTheWay(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  if (error.message === UNEXPECTED_RESPONSE) return true
  return (
    error instanceof TypeError &&
    NETWORK_FAILURES.some(words => error.message.startsWith(words))
  )
}

const wait = (ms: number) =>
  ms > 0 ? new Promise<void>(resolve => setTimeout(resolve, ms)) : undefined

/**
 * Calls `call`, and once more when the first request failed on its way. The
 * second failure, or any answer the action gave, goes to the caller as it is.
 */
export async function retryOnce<T>(
  call: () => Promise<T>,
  { delayMs = RETRY_DELAY_MS }: { delayMs?: number } = {}
): Promise<T> {
  try {
    return await call()
  } catch (error) {
    if (!failedOnTheWay(error)) throw error
    await wait(delayMs)
    return call()
  }
}

/** `action`, tried once more on a failure on its way (see `retryOnce`). */
export function retryingOnce<A extends unknown[], T>(
  action: (...args: A) => Promise<T>,
  options?: { delayMs?: number }
): (...args: A) => Promise<T> {
  return (...args: A) => retryOnce(() => action(...args), options)
}

/** A fresh command id for one click: the same on its retry. */
export function newCommandId(): string {
  const crypto = globalThis.crypto
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID()
  // An insecure context has no randomUUID; the id only has to be unique.
  const bytes = new Uint8Array(16)
  if (typeof crypto?.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
