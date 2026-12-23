/**
 * recently-viewed-list.ts — the pure list arithmetic behind `paakd_rv` (DS 11).
 *
 * No `'use server'`, no `next/headers`: this is shared, by import, between
 * `recently-viewed.ts` (a Server Action module, for the read) and the two
 * writers — `apps/checkout/src/proxy.ts`'s `withRecentlyViewed`, for a product
 * page the browser loads, and the view beacon
 * `app/[lang]/recommendations/view/route.ts`, for one reached by an in-app
 * click (B538). A `'use server'` file may only export async functions, so this
 * arithmetic — needed, unchanged, in a plain middleware function — has to live
 * outside one.
 */

export const RECENTLY_VIEWED_COOKIE = 'paakd_rv'
export const MAX_RECENTLY_VIEWED = 12

/**
 * Long enough for any enterprise id (`prd_` + a 26-character ULID is 30),
 * short enough that something which is not one cannot inflate the cookie.
 */
export const MAX_RECENTLY_VIEWED_ID_LENGTH = 64

/**
 * Whether an id may go into the cookie at all.
 *
 * The id comes from the URL — `withRecentlyViewed` reads the product page's
 * own path segment (`apps/checkout/src/proxy.ts`) — so it is whatever a
 * visitor typed. The list is comma-joined into one cookie, so an id
 * containing the separator would be read back as two entries, and an
 * unbounded one would let anybody push an arbitrarily large cookie onto every
 * subsequent request they make. Neither is a shape a product id has, so both
 * are refused rather than trimmed: a request for `/en/product/<junk>` is a
 * 404, not a page view worth remembering.
 */
export function isStorableRecentlyViewedId(id: string): boolean {
  return (
    id !== '' && id.length <= MAX_RECENTLY_VIEWED_ID_LENGTH && !id.includes(',')
  )
}

/** Parses the cookie's comma-joined ids, dropping anything blank. */
export function parseRecentlyViewed(raw: string | undefined): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map(id => id.trim())
    .filter(Boolean)
}

/**
 * The list after pushing `id` to the front: de-duplicated, capped at
 * {@link MAX_RECENTLY_VIEWED}. `current` is returned unchanged, and nothing
 * pushed, when `id` is missing or not storable
 * ({@link isStorableRecentlyViewedId}).
 */
export function pushRecentlyViewedId(
  current: string[],
  id: string | undefined
): string[] {
  if (!id || !isStorableRecentlyViewedId(id)) return current
  return [id, ...current.filter(existing => existing !== id)].slice(
    0,
    MAX_RECENTLY_VIEWED
  )
}

/**
 * The attributes both writers give `paakd_rv`, so a page load and a click
 * write the same cookie. httpOnly: nothing client-side reads the list — the
 * product page resolves it server-side through `readRecentlyViewed` — so no
 * script needs to read or forge it. Kept as long as the shop config's
 * `cookies.recentlyViewedSeconds` (a year, like the anonymous id; B994).
 */
export function recentlyViewedCookieOptions(maxAgeSeconds: number): {
  path: string
  sameSite: 'lax'
  httpOnly: boolean
  secure: boolean
  maxAge: number
} {
  return {
    path: '/',
    sameSite: 'lax',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: maxAgeSeconds,
  }
}

/**
 * The cookie value after viewing `id`, or `undefined` when nothing is to be
 * written: the id is not storable, or it is already first (the same view
 * written twice — a page load the proxy recorded, then its beacon).
 */
export function recentlyViewedAfterView(
  raw: string | undefined,
  id: string | undefined
): string | undefined {
  const current = parseRecentlyViewed(raw)
  const next = pushRecentlyViewedId(current, id)
  if (next === current || next.join(',') === current.join(',')) {
    return undefined
  }
  return next.join(',')
}
