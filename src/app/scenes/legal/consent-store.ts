import {
  CONSENT_EVENT,
  COOKIE_SETTINGS_EVENT,
  type ConsentEventDetail,
} from '@paakd/actions/cookie-consent'

/**
 * consent-store.ts — the shopper's cookie answer inside this page (Phase 131,
 * design §5). The banner publishes every answer it knows — on load and on
 * each change — as `paakd:consent`; the pixel host and the footer's Cookie
 * settings link read the last one, so a listener that mounts later is not
 * left guessing.
 */

let last: ConsentEventDetail | null = null

export function publishConsent(detail: ConsentEventDetail): void {
  last = detail
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail }))
}

export function lastConsent(): ConsentEventDetail | null {
  return last
}

/** Calls `fn` with each answer from now on; returns the unsubscribe. */
export function onConsent(
  fn: (detail: ConsentEventDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {}
  const listener = (event: Event) =>
    fn((event as CustomEvent<ConsentEventDetail>).detail)
  window.addEventListener(CONSENT_EVENT, listener)
  return () => window.removeEventListener(CONSENT_EVENT, listener)
}

/** What the footer's Cookie settings link does. */
export function openCookieSettings(): void {
  window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT))
}

/** For specs: forget the last answer. */
export function resetConsentStore(): void {
  last = null
}
