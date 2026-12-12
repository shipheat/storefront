import 'server-only'

import { currentTraceId, listPageUrls, listRedirects } from '@paakd/actions'
import { cache } from 'react'

/**
 * What the CMS holds at a storefront path (SF Phase 14 §3).
 *
 * `unknown` is not `none`: a manifest that could not be read must not turn a
 * page that exists into a 404, so the route falls back to reading the page
 * itself. `none` is a real miss, and costs no page read — bots ask for
 * thousands of paths.
 */
export type Lookup =
  | { kind: 'page' }
  | { kind: 'redirect'; to: string; permanent: boolean }
  | { kind: 'none' }
  | { kind: 'unknown' }

function logUnreadable(kind: string, locale: string, reason: string): void {
  // eslint-disable-next-line no-console
  console.warn('[route-lookup] unreadable; the route falls back', {
    kind,
    locale,
    reason,
    traceId: currentTraceId(),
  })
}

/**
 * The published urls of the locale as a set, once per request. `undefined` when
 * the manifest could not be read.
 */
const pageUrls = cache(
  async (locale: string): Promise<ReadonlySet<string> | undefined> => {
    const res = await listPageUrls(locale)
    if (res.status !== 'success') {
      logUnreadable('page-urls', locale, res.reason)
      return undefined
    }
    return new Set(res.value.map(entry => entry.url))
  }
)

/** The redirects of the locale by `from`, once per request. */
const redirectsByFrom = cache(
  async (
    locale: string
  ): Promise<ReadonlyMap<string, { to: string; permanent: boolean }>> => {
    const res = await listRedirects(locale)
    if (res.status !== 'success') {
      logUnreadable('redirects', locale, res.reason)
      return new Map()
    }
    return new Map(
      res.value.map(row => [row.from, { to: row.to, permanent: row.permanent }])
    )
  }
)

/**
 * A stored target is a path inside this storefront. `//host` is protocol
 * relative and `https://host` absolute: neither is followed, whatever a CMS
 * row says.
 */
const isStoredPath = (to: string): boolean =>
  to.startsWith('/') && !to.startsWith('//')

/**
 * What to do with `url` (a stored path, `/holiday-specials`) in `locale`.
 *
 * A url the manifest holds is a page even when a redirect from it exists: the
 * page is what the shopper asked for. A redirect is answered whether or not the
 * url list could be read, so a rename keeps working through a manifest outage.
 */
export async function lookupPath(url: string, locale: string): Promise<Lookup> {
  const urls = await pageUrls(locale)
  if (urls?.has(url)) return { kind: 'page' }

  const redirect = (await redirectsByFrom(locale)).get(url)
  if (redirect && isStoredPath(redirect.to)) {
    return {
      kind: 'redirect',
      to: redirect.to,
      permanent: redirect.permanent,
    }
  }

  return urls === undefined ? { kind: 'unknown' } : { kind: 'none' }
}
