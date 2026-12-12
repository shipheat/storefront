/**
 * return-path.ts — where a sign-in goes back to (SF 3 task 3).
 *
 * A signed-out visitor who opens an account URL is sent to login with
 * `?next=`; after signing in they land where they were going. `next` is read
 * back from the query string, so it is attacker-controlled: only a path on
 * this origin is accepted. Everything else — an absolute URL, `//host`, `/\host`
 * (browsers read the backslash as a slash), an encoded `//`, a control
 * character — is dropped, and the sign-in falls back to its default.
 *
 * Not a `'use server'` module: sync helpers only.
 *
 * Both helpers answer a `Route`: what they build is a path on this origin by
 * construction, and `typedRoutes` refuses a plain `string` at `redirect()` and
 * `router.push()` (B212). The cast lives here, once, where the string is made
 * and checked — not at every call.
 */

import type { Route } from 'next'

const PLACEHOLDER_ORIGIN = 'https://storefront.invalid'

export function safeReturnPath(
  raw: string | null | undefined
): Route | undefined {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2048) {
    return undefined
  }
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return undefined
  }
  // Control characters and backslashes anywhere: none belongs in a path the
  // app builds, and several are how a URL parser is talked out of an origin.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return undefined

  let decoded: string
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    return undefined
  }
  if (decoded.startsWith('//') || decoded.startsWith('/\\')) return undefined

  try {
    const url = new globalThis.URL(raw, PLACEHOLDER_ORIGIN)
    if (url.origin !== PLACEHOLDER_ORIGIN) return undefined
    return `${url.pathname}${url.search}${url.hash}` as Route
  } catch {
    return undefined
  }
}

/** The hosted sign-in handoff is a GET route and needs a document request. */
export function isHostedAuthorizeContinuePath(raw: string): boolean {
  const path = safeReturnPath(raw)
  return Boolean(
    path &&
    /^\/[a-z]{2}-[A-Z]{2}\/account\/authorize\/continue\/?(?:[?#]|$)/.test(path)
  )
}

/** `/[lang]/sign-in`, carrying `next` when it is safe to. */
export function loginWithReturnPath(
  lang: string,
  path: string | null | undefined
): Route {
  const next = safeReturnPath(path)
  return (
    next ? `/${lang}/sign-in?next=${encodeURIComponent(next)}` : `/${lang}/sign-in`
  ) as Route
}
