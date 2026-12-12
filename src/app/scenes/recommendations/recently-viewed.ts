'use server'

/**
 * recently-viewed.ts — the storefront's own browsing history (DS 11, task 04).
 *
 * `RecentlyViewedModel` is the app's history, not the engine's (see
 * `@paakd/design`'s `entities/recommendation.ts`): it lives in one cookie,
 * `paakd_rv`, holding up to 12 product ids, newest first, de-duplicated.
 *
 * The product page reads it (below) to resolve the rail. It does **not**
 * write it: pushing the current product id used to happen here, called
 * directly from `page.tsx`'s Server Component render — but Next refuses a
 * cookie write outside a Server Action or a Route Handler, `'use server'` on
 * this module notwithstanding (it makes the exports *callable* as actions, it
 * does not change where the call is coming from), so that write silently
 * threw, was swallowed, and `paakd_rv` was never actually written in
 * production (fix round 1, finding 3). The write now happens in
 * `apps/checkout/src/proxy.ts`'s `withRecentlyViewed`, which runs as edge
 * middleware — a context Next does permit to set cookies — for a page the
 * browser loads, and in the view beacon's route handler
 * (`app/[lang]/recommendations/view/route.ts`) for one reached by an in-app
 * click (B538), both with the same pure list arithmetic from
 * `recently-viewed-list.ts`.
 */

import { cookies } from 'next/headers'
import {
  MAX_RECENTLY_VIEWED,
  parseRecentlyViewed,
  RECENTLY_VIEWED_COOKIE,
} from './recently-viewed-list'

/** The visitor's recently viewed product ids, newest first. */
export async function readRecentlyViewed(): Promise<string[]> {
  try {
    const store = await cookies()
    return parseRecentlyViewed(store.get(RECENTLY_VIEWED_COOKIE)?.value).slice(
      0,
      MAX_RECENTLY_VIEWED
    )
  } catch {
    // Outside a request scope (a build step, a test with no cookie jar): no
    // history to report.
    return []
  }
}
