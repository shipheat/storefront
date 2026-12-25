import { cookiesAllow } from '@paakd/actions/cookie-consent'
import { recordProductView } from '@paakd/actions'
import { NextResponse, type NextRequest } from 'next/server'
import { recommendationsServing } from '@app/lib/flags'
import { storefrontCookies } from '@app/lib/runtime-settings'

import {
  RECENTLY_VIEWED_COOKIE,
  recentlyViewedAfterView,
  recentlyViewedCookieOptions,
} from '@app/scenes/recommendations/recently-viewed-list'

/**
 * POST /[lang]/recommendations/view — the product page's view (SF 24, W39).
 *
 * A beacon, not a Server Action. Next dispatches a client's Server Actions one
 * at a time and holds its navigations behind them, so a view sent as an action
 * while the page hydrated made the shopper's first "Add to cart", and the
 * mini-cart's link to the cart, wait for it (task 08's full e2e run,
 * DEVIATIONS D3). `navigator.sendBeacon` posts here outside that queue.
 *
 * Same-origin only: a cross-site post records nothing (the browser would not
 * send the lax `paakd_aid` with it either). The answer is empty whatever
 * happens downstream — `recordProductView` never throws, and a lost view is
 * not the shopper's problem.
 *
 * B538: it also puts the product first in the shopper's recently viewed list
 * (`paakd_rv`). The proxy records a product page the browser loads, but not
 * one reached by an in-app click: it cannot tell that click's RSC fetch from
 * the router's prefetch of a link merely in view (Next strips the headers that
 * would say which). This beacon is sent once the page has mounted, which a
 * prefetch never does. A view the proxy has already put first writes nothing.
 *
 * B554: only the product scene sends it (`sendProductView` on mount), and the
 * page mounts the scene only for a product it shows: one it answers "can't
 * find" for calls `notFound()` first, so it sends no view. The proxy, for its
 * part, records a page load only when its check says the page will show the
 * product, and leaves a product it could not check to this beacon.
 */

export const dynamic = 'force-dynamic'

/** The shape `recommendations/v1` validates `Interaction.product_id` against. */
const PRODUCT_ID = /^[a-z]{3}_[0-9a-hjkmnp-tv-z]{26}$/

const answer = (status: number) =>
  new NextResponse(null, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(req: NextRequest): Promise<Response> {
  const site = req.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return answer(204)

  let productId: unknown
  try {
    productId = ((await req.json()) as { productId?: unknown }).productId
  } catch {
    return answer(400)
  }
  if (typeof productId !== 'string' || !PRODUCT_ID.test(productId)) {
    return answer(400)
  }

  if (await recommendationsServing()) await recordProductView({ productId })
  const response = answer(204)
  // B992 (the owner, 2026-12-22): the history is analytics. Without that
  // answer nothing is written, and a list written before is deleted.
  if (!cookiesAllow(name => req.cookies.get(name)?.value, 'analytics')) {
    if (req.cookies.get(RECENTLY_VIEWED_COOKIE) !== undefined) {
      response.cookies.delete(RECENTLY_VIEWED_COOKIE)
    }
    return response
  }
  const history = recentlyViewedAfterView(
    req.cookies.get(RECENTLY_VIEWED_COOKIE)?.value,
    productId
  )
  if (history !== undefined) {
    response.cookies.set(
      RECENTLY_VIEWED_COOKIE,
      history,
      // B994: the shop config's `cookies.recentlyViewedSeconds`.
      recentlyViewedCookieOptions(
        (await storefrontCookies()).recentlyViewedSeconds
      )
    )
  }
  return response
}
