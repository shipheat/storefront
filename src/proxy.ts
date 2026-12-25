import { productPath as canonicalProductPath } from '@paakd/url-rules'
import { NextResponse, type NextRequest } from 'next/server'
import { createAnonymousId } from '@paakd/actions'
import { cookiesAllow } from '@paakd/actions/cookie-consent'
import { jsonId } from '@paakd/actions/schema-id'
import { SESSION_EXPIRY_COOKIE, sessionHintIsStale } from '@paakd/core'
import {
  checkoutEnabled,
  merchantStorefronts,
  accountBookings,
  accountDownloads,
  accountLoyalty,
} from '@app/lib/flags'
import {
  checkProductURL,
  readableProductId,
  productRouteKey,
  PRODUCT_URL_ID_HEADER,
  PRODUCT_URL_SLUG_HEADER,
  PRODUCT_URL_KEY_HEADER,
  PRODUCT_CHECK_HEADER,
  type ProductURLCheck,
} from '@app/scenes/product/product-check'
import {
  RECENTLY_VIEWED_COOKIE,
  recentlyViewedAfterView,
  recentlyViewedCookieOptions,
} from '@app/scenes/recommendations/recently-viewed-list'
import {
  checkCollection,
  type CollectionCheck,
} from '@app/scenes/pages/collection-check'
import { loadAppEnv } from './app-env'
import {
  storefrontCookies,
  type StorefrontCookieLifetimes,
} from './app/lib/runtime-settings'
import {
  checkoutCsp,
  extensionPreviewExchange,
  sandboxHostRefusal,
} from '@app/lib/extensions/proxy-steps'
import { CHECKOUT_PAGE, REPORTING_ENDPOINTS } from '@/lib/csp/policy'

// The proxy reads the app's `.env` at start-up (8c17c8895) — only when Next
// runs it (`NEXT_RUNTIME` is set in dev, build and production). `register`
// reads it before, through the same `loadAppEnv` (B551). Under Vitest
// (happy-dom) loading it here made Next's server internals reach for
// AsyncLocalStorage, which that environment lacks: `proxy.spec.ts` could not
// even import the file ("Invariant: AsyncLocalStorage accessed in runtime
// where it is not available").
if (process.env.NEXT_RUNTIME) {
  loadAppEnv()
}

// Load i18n.json synchronously at module initialization
let i18n: { locales: string[]; defaultLocale: string }

try {
  // Synchronous loading keeps the fallback for a missing locale file.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  i18n = require('../i18n.json')
} catch (error) {
  // eslint-disable-next-line no-console
  console.error('Failed to load i18n.json:', error)
  i18n = { locales: ['en-GB'], defaultLocale: 'en-GB' }
}

export const getUserPreferredLanguage = (request: NextRequest) => {
  // Check cookie first, then accept-language header
  let userPreferredLanguage = request.cookies.get('NEXT_LOCALE')?.value

  if (!userPreferredLanguage) {
    userPreferredLanguage =
      request.headers.get('accept-language')?.split(',')[0] ?? ''
  }

  const lang = i18n.locales.includes(userPreferredLanguage)
    ? userPreferredLanguage
    : i18n.defaultLocale

  return lang
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  // Phase 131: the sandbox host answers nothing but `/sandbox/…`, and a
  // checkout preview link trades its token for a sealed cookie.
  const refused = await sandboxHostRefusal(request)
  if (refused) return refused
  const previewed = await extensionPreviewExchange(request)
  if (previewed) return withCheckoutCsp(previewed, await checkoutCsp(request))

  const path = request.nextUrl.pathname
  const hasLocaleInURLPathname = i18n.locales.includes(path.split('/')[1])
  const lang = getUserPreferredLanguage(request)

  const localeInPath = path.split('/')[1]
  const isUnlocalizedLegacyReset = path === '/account/reset'
  const isLocalizedLegacyReset =
    i18n.locales.includes(localeInPath) &&
    path === `/${localeInPath}/account/reset`

  if (isUnlocalizedLegacyReset || isLocalizedLegacyReset) {
    const redirectURL = request.nextUrl.clone()
    redirectURL.pathname = `/${
      isLocalizedLegacyReset ? localeInPath : lang
    }/reset-password`
    return NextResponse.redirect(redirectURL)
  }

  // SF 12: the email-change mails (Phase 101) link to
  // `/account/email/{confirm,cancel}`; both are token-authorised and the
  // cancel link reaches the old address, often signed out, so they land
  // outside the account guard.
  const mailedEmailStep =
    /^(?:\/([^/]+))?\/account\/email\/(confirm|cancel)$/.exec(path)
  const mailedLocale = mailedEmailStep?.[1]
  if (
    mailedEmailStep &&
    (mailedLocale === undefined || i18n.locales.includes(mailedLocale))
  ) {
    const redirectURL = request.nextUrl.clone()
    redirectURL.pathname = `/${mailedLocale ?? lang}/email-change/${
      mailedEmailStep[2]
    }`
    return NextResponse.redirect(redirectURL)
  }

  // SF 18: links already mailed to a path that was never a page, or that sits
  // behind the account guard a signed-out reader cannot pass, land on their
  // page outside it — in the path's locale, else the reader's — query kept.
  const moved = movedMailedLink(path)
  if (moved) {
    const redirectURL = request.nextUrl.clone()
    redirectURL.pathname = `/${moved.locale ?? lang}${moved.target}`
    return NextResponse.redirect(redirectURL)
  }

  // SF 12 task 7: Phase 105's support-view link carries its one-time token in
  // the query, which the redirect below would drop.
  // SF 10 task 1: so do Amazon Pay's returns (`amazonCheckoutSessionId`),
  // whose URLs the backend builds without a locale (B237).
  // SF 10 task 2: and the order mail's pay link (`?t=`, Phase 112), whose
  // token is the pay page's only proof.
  // SF 12 task 5: and the social sign-in callback (Phase 102), whose URL each
  // provider has registered without a locale and whose code is the proof.
  if (
    path === '/support-view' ||
    /^\/auth\/callback\/[a-z]+$/.test(path) ||
    path === '/checkout/amazon-pay/review' ||
    path === '/checkout/amazon-pay/result' ||
    path.startsWith('/checkout/pay/')
  ) {
    const redirectURL = request.nextUrl.clone()
    redirectURL.pathname = `/${lang}${path}`
    return NextResponse.redirect(redirectURL)
  }

  // Collection aliases keep their established short route. Products now
  // resolve ownership before choosing their canonical address.
  const oldCollectionLink = /^(?:\/([^/]+))?\/collections\/([^/]+)\/?$/.exec(
    path
  )
  if (
    oldCollectionLink &&
    (request.method === 'GET' || request.method === 'HEAD') &&
    (oldCollectionLink[1] === undefined ||
      i18n.locales.includes(oldCollectionLink[1]))
  ) {
    const redirectURL = new URL(request.url)
    redirectURL.pathname = `/${oldCollectionLink[1] ?? lang}/co/${oldCollectionLink[2]}`
    return NextResponse.redirect(redirectURL, 308)
  }
  const productRoute = productPath(path, lang)

  // The query goes along (SF 16 task 8: a product link's `?variant=`), and
  // the path is joined with one slash, not two.
  if (!hasLocaleInURLPathname && !productRoute) {
    const rest = path === '/' ? '' : path
    return NextResponse.redirect(
      `${request.nextUrl.origin}/${lang}${rest}${request.nextUrl.search}`
    )
  }

  const [locale, region] = (productRoute?.lang ?? lang).split('-')

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-region', region)
  requestHeaders.set('x-locale', locale)
  requestHeaders.set('x-sitepath', request.nextUrl.pathname)
  requestHeaders.set('x-original-host', request.headers.get('host') || '')
  // Phase 137: the subject a percentage rollout buckets on, named only after
  // analytics consent and never taken from the browser's own headers. The API
  // client signs it on every storefront call to Enterprise.
  requestHeaders.delete(FLAG_SUBJECT_HEADER)
  const flagSubject = consentedFlagSubject(request)
  if (flagSubject) requestHeaders.set(FLAG_SUBJECT_HEADER, flagSubject)
  // Phase 132: the checkout's enforced CSP. Next reads the
  // nonce from this request header and stamps its own scripts with it.
  const csp = CHECKOUT_PAGE.test(path) ? await checkoutCsp(request) : undefined
  requestHeaders.delete('content-security-policy-report-only')
  if (csp) requestHeaders.set('content-security-policy', csp)
  else requestHeaders.delete('content-security-policy')
  // B563: the check's answer is the proxy's to give, never a client's.
  for (const name of [
    PRODUCT_CHECK_HEADER,
    PRODUCT_URL_ID_HEADER,
    PRODUCT_URL_SLUG_HEADER,
    PRODUCT_URL_KEY_HEADER,
  ])
    requestHeaders.delete(name)

  const switchedOff = await pageSwitchedOff(request, requestHeaders)
  const stale = !switchedOff && staleSession(request)
  const product =
    stale || switchedOff
      ? undefined
      : await productPageCheck(request, requestHeaders, productRoute)
  // B689: a collection page with no collection answers a real 404, decided
  // here because the page's own `notFound()` comes after the shell's 200.
  const collection =
    stale || switchedOff || productRoute
      ? undefined
      : await collectionPageCheck(request, requestHeaders)
  // B563: the page reads nothing about a product the check found missing
  // (no shelves, reviews or questions for an id that is not a product).
  if (product) requestHeaders.set(PRODUCT_CHECK_HEADER, product.status)
  if (product?.status === 'showable' && productRoute?.segment !== undefined) {
    const canonicalPath = canonicalProductPath(
      productRoute.lang,
      product.canonicalSlug,
      { suffix: productRoute.suffix }
    )
    if (
      productRoute.prefix !== 'products' ||
      productRoute.segment !== product.canonicalSlug ||
      !hasLocaleInURLPathname
    ) {
      const target = new URL(request.url)
      target.pathname = canonicalPath
      target.hash = ''
      const redirect = NextResponse.redirect(target, 308)
      redirect.headers.set('cache-control', 'no-store')
      return redirect
    }
    requestHeaders.set(PRODUCT_URL_ID_HEADER, product.productId)
    requestHeaders.set(PRODUCT_URL_SLUG_HEADER, product.canonicalSlug)
    requestHeaders.set(
      PRODUCT_URL_KEY_HEADER,
      productRouteKey(productRoute.lang, 'slug', productRoute.segment)
    )
  }
  if (!hasLocaleInURLPathname) {
    const target = new URL(request.url)
    target.pathname = `/${lang}${path === '/' ? '' : path}`
    if (product?.status === 'missing')
      return NextResponse.rewrite(target, {
        status: 404,
        request: { headers: requestHeaders },
      })
    return NextResponse.redirect(target)
  }
  // Skip the account layout's session/profile reads for an unavailable module.
  const response =
    switchedOff && /^\/[^/]+\/account\/bookings\/?$/.test(path)
      ? NextResponse.rewrite(new URL(`/${localeInPath}/book`, request.url), {
          status: 404,
          request: { headers: requestHeaders },
        })
      : stale
        ? NextResponse.rewrite(restoreURL(request, localeInPath), {
            request: { headers: requestHeaders },
          })
        : productRoute?.prefix === 'product' &&
            (request.method === 'GET' || request.method === 'HEAD')
          ? NextResponse.rewrite(
              new URL(
                `/${productRoute.lang}/p/${productRoute.rawSegment}${productRoute.suffix}${request.nextUrl.search}`,
                request.url
              ),
              {
                request: { headers: requestHeaders },
                ...(product?.status === 'missing' ? { status: 404 } : {}),
              }
            )
          : NextResponse.next({
              request: {
                ...request,
                headers: requestHeaders,
              },
              ...(switchedOff ||
              product?.status === 'missing' ||
              collection === 'missing'
                ? { status: 404 }
                : {}),
            })

  if (product?.status === 'unknown')
    response.headers.set('cache-control', 'no-store')
  if (csp) withCheckoutCsp(response, csp)
  // B994: both consented cookies live as long as the shop config says; the
  // config is kept per process, so this costs no Vault read.
  const lifetimes = await storefrontCookies()
  const answered = withAnonymousId(request, response, lifetimes)
  // B554: only a product the page will show is a view. A missing one (the 404
  // above) is not, and one the check could not settle is left to the page,
  // whose view beacon records it once it shows the product (B538).
  return product?.status === 'showable'
    ? withRecentlyViewed(request, answered, lifetimes, product.productId)
    : answered
}

/** Enforce the same checkout policy on rendered pages and preview redirects. */
function withCheckoutCsp(response: NextResponse, policy: string): NextResponse {
  response.headers.delete('content-security-policy-report-only')
  response.headers.set('content-security-policy', policy)
  response.headers.set('reporting-endpoints', REPORTING_ENDPOINTS)
  return response
}

/** Exact module pages; payment receipts and recovery remain readable. */
const CHECKOUT_ENTRY_PATTERN = /^\/[^/]+\/checkout\/?$/
const CHECKOUT_START_PATTERN = /^\/[^/]+\/checkout\/start\/?$/
const BOOK_PAGE_PATTERN =
  /^\/[^/]+\/(?:book|account\/bookings|bookings\/claim)\/?$/
const DOWNLOADS_PAGE_PATTERN = /^\/[^/]+\/account\/downloads\/?$/
const LOYALTY_PAGE_PATTERN = /^\/[^/]+\/account\/loyalty\/?$/
const SIGN_IN_PROBLEM_PATTERN = /^\/[^/]+\/sign-in-problem\/?$/

/**
 * pageSwitchedOff says whether the page asked for belongs to a module the shop
 * has switched off (AF-Q3, AF-Q4): checkout, bookings, downloads, loyalty or
 * merchant storefronts.
 *
 * AF-Q13 (owner, 2026-10-12): such a page answers a real HTTP 404. The page's
 * own `notFound()` cannot set it: it runs inside `[lang]/loading.tsx`'s
 * Suspense boundary, after the response has started streaming as 200. So the
 * proxy sets the status, and the request still reaches the page, which renders
 * the not-found page in the shop's chrome.
 *
 * The switch is read with the headers the page is rendered with, so the flag
 * read sees the same visitor. Left alone: anything that is not a page request (a
 * Server Action posted to the page keeps its own answer), and a switch that
 * cannot be read — the page decides then, as it did before.
 */
async function pageSwitchedOff(
  request: NextRequest,
  headers: Headers
): Promise<boolean> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return false
  }
  const path = request.nextUrl.pathname
  const checkout = CHECKOUT_ENTRY_PATTERN.test(path)
  const checkoutStart = CHECKOUT_START_PATTERN.test(path)
  const booking = BOOK_PAGE_PATTERN.test(path)
  const downloads = DOWNLOADS_PAGE_PATTERN.test(path)
  const loyalty = LOYALTY_PAGE_PATTERN.test(path)
  const signInProblem = SIGN_IN_PROBLEM_PATTERN.test(path)
  if (
    !checkout &&
    !checkoutStart &&
    !booking &&
    !downloads &&
    !loyalty &&
    !signInProblem
  ) {
    return false
  }
  try {
    const flagRequest = new Request(request.url, { headers })
    if (checkout) return !(await checkoutEnabled(flagRequest))
    if (checkoutStart)
      return (
        !(await checkoutEnabled(flagRequest)) ||
        !(await merchantStorefronts(flagRequest))
      )
    if (booking) return !(await accountBookings(flagRequest))
    if (downloads) return !(await accountDownloads(flagRequest))
    if (signInProblem) return !(await merchantStorefronts(flagRequest))
    return !(await accountLoyalty(flagRequest))
  } catch {
    return false
  }
}

/**
 * productPageCheck says whether the page asked for is a product page whose
 * product the page would answer "can't find" for (B521): no such product, or
 * one with no variant to sell (`scenes/product/product-check.ts`). It answers
 * `undefined` for a request it leaves alone, below.
 *
 * The owner's choice (2026-10-13, "Proxy check for everyone"): such a page
 * answers a real HTTP 404 to every visitor, browsers and crawlers alike. As
 * for `/book` above, the page's `notFound()` streams too late to set it, so
 * the proxy reads the product first, sets the status, and still hands the
 * request to the page, which renders the shop's not-found page.
 *
 * One read per product page a visitor loads, with the headers the page is
 * rendered with. Left alone, and so not read:
 * - anything that is not a GET or a HEAD (a Server Action keeps its answer);
 * - the router's own requests: a prefetch of a link in view, and the RSC
 *   payload of a click. A prefetch costs nothing this way, and a 404 on
 *   either would make the client drop the payload and reload the whole page.
 *   The page shows its not-found view inside the app, as before. Next strips
 *   `RSC`, `Next-Router-Prefetch` and `_rsc` before the proxy runs
 *   (`next/dist/server/web/adapter.js`), so what tells them apart here is the
 *   browser's `Sec-Fetch-Dest`: `empty` for a script's fetch, `document` for
 *   a page load. Curl and crawlers send none, and are checked;
 * - a check that cannot be made (backend error, timeout): `unknown`, and the
 *   page answers.
 *
 * The answer also decides recently viewed (B554): the proxy records a page
 * load only when it is `showable`.
 */
interface ProductPath {
  lang: string
  prefix: string
  rawSegment: string
  segment: string | undefined
  suffix: string
}

function productPath(
  path: string,
  preferredLang: string
): ProductPath | undefined {
  const match =
    /^(?:\/([^/]+))?\/(products|product|p)\/([^/]+)(\/size-guide)?\/?$/.exec(
      path
    )
  if (!match || (match[1] !== undefined && !i18n.locales.includes(match[1])))
    return undefined
  let segment: string | undefined
  try {
    segment = decodeURIComponent(match[3]!)
  } catch {
    /* Let the page retry malformed encoding without a cached miss. */
  }
  return {
    lang: match[1] ?? preferredLang,
    prefix: match[2]!,
    rawSegment: match[3]!,
    segment,
    suffix: match[4] ?? '',
  }
}

async function productPageCheck(
  request: NextRequest,
  headers: Headers,
  route: ProductPath | undefined
): Promise<ProductURLCheck | undefined> {
  if (
    (request.method !== 'GET' && request.method !== 'HEAD') ||
    !documentRequest(request) ||
    !route
  )
    return undefined
  if (route.segment === undefined) return { status: 'unknown' }
  const productId =
    route.prefix !== 'products' && readableProductId(route.segment)
      ? jsonId('product', route.segment)
      : undefined
  try {
    return await checkProductURL(
      productId ? { productId } : { slug: route.segment },
      headers
    )
  } catch {
    return { status: 'unknown' }
  }
}

/** `/<lang>/co/<handle>`, the collection page (B689). */
const COLLECTION_PAGE_PATTERN = /^\/([^/]+)\/co\/([^/]+)\/?$/

/**
 * B689: whether the collection page asked for has a collection, read before
 * the page streams (`collection-check.ts`). Only a page load is checked, as
 * for products (B521): a router fetch takes the status of the page it renders
 * into. A draft is the preview's to show, and the check reads published pages
 * only, so a request in draft mode is not checked.
 */
async function collectionPageCheck(
  request: NextRequest,
  headers: Headers
): Promise<CollectionCheck | undefined> {
  if (
    (request.method !== 'GET' && request.method !== 'HEAD') ||
    !documentRequest(request) ||
    request.cookies.has('__prerender_bypass')
  )
    return undefined
  const match = COLLECTION_PAGE_PATTERN.exec(request.nextUrl.pathname)
  const [, lang, segment] = match ?? []
  if (!lang || !segment || !i18n.locales.includes(lang)) return undefined
  let handle: string
  try {
    handle = decodeURIComponent(segment)
  } catch {
    return undefined
  }
  return await checkCollection(handle, lang, headers)
}

/**
 * Whether a request loads a page, rather than the router fetching for one.
 *
 * On a real server only `Sec-Fetch-Dest` says so (B521): Next strips the
 * flight headers and `_rsc` before the proxy runs, so the router's prefetch of
 * a link in view and the RSC fetch of an in-app click both arrive as
 * `Sec-Fetch-Dest: empty`, and nothing here can tell them apart (B538). The
 * flight headers are still read for a runtime that keeps them.
 */
function documentRequest(request: NextRequest): boolean {
  if (
    request.headers.get('RSC') ||
    request.headers.get('Next-Router-Prefetch') ||
    request.headers.get('Next-Router-Segment-Prefetch') ||
    request.nextUrl.searchParams.has('_rsc')
  ) {
    return false
  }
  const destination = request.headers.get('Sec-Fetch-Dest')
  return destination === null || destination === 'document'
}

/**
 * Mailed paths that moved (SF 18), without their locale, to where each now
 * lands. The backend built them; mails already sent keep them.
 */
const MOVED_MAILED_LINKS: ReadonlyMap<string, string> = new Map([
  // W1: `membershipservice/preferences.go`, the double opt-in mail.
  ['/account/newsletter/confirm', '/newsletter/confirm'],
  // W2: `notificationservice/service.go`, every marketing mail's footer.
  ['/account/preferences/unsubscribe', '/unsubscribe'],
  // W3: `bookingservice/waitlist.go`, the waitlist offer, which Phase 122
  // points at `/bookings/claim` itself.
  ['/waitlist/claim', '/bookings/claim'],
])

/** The moved mailed link `path` is, with the locale it named, if any. */
function movedMailedLink(
  path: string
): { locale?: string; target: string } | undefined {
  const first = path.split('/')[1]
  const locale = i18n.locales.includes(first) ? first : undefined
  const bare = locale ? path.slice(locale.length + 1) : path
  const target = MOVED_MAILED_LINKS.get(bare)
  return target ? { locale, target } : undefined
}

/** The iron-session cookie `@paakd/core/libs/session.ts` seals. */
const SESSION_COOKIE = 'heatse'

/** `app/[lang]/session/restore/page.tsx`, under the locale. */
export const SESSION_RESTORE_PATH = '/session/restore'

/** The restore page in the shopper's locale; the query string rides along. */
function restoreURL(request: NextRequest, locale: string) {
  const url = request.nextUrl.clone()
  url.pathname = `/${locale}${SESSION_RESTORE_PATH}`
  return url
}

/**
 * staleSession says whether this request is a navigation carrying a session
 * whose access token has expired (B203).
 *
 * The API refuses an expired customer token, and the storefront refreshes in
 * exactly one place — `SessionRefresh`, in the browser — because refresh tokens
 * rotate and a replayed one revokes every session the customer holds (B24): a
 * page's parallel requests would race here, and a render cannot write the new
 * cookie. So the proxy only NOTICES. It reads the plain expiry hint written
 * beside the sealed session (`session-expiry.ts`), makes no call, and answers
 * with the restore page at the same URL; that page refreshes and re-requests
 * the address the shopper asked for.
 *
 * Left alone: a visitor; a Server Action (its POST must reach its page); the
 * router's own requests (a prefetched restore page would be cached for that
 * URL); anything that is not a GET; and the restore page itself.
 *
 * B538: the prefetch used to be told by `Next-Router-Prefetch`, which Next
 * strips before the proxy runs, so a prefetch was answered with the restore
 * page. A prefetch and the RSC fetch of an in-app click look the same here
 * (`documentRequest`), so both are left alone: a click happens on a page whose
 * layout has mounted `SessionRefresh`, which restores the session in the
 * browser (on its timer, and whenever the tab wakes) and re-reads the page.
 * What the proxy is for is the page load, which no refresher has reached yet.
 */
function staleSession(request: NextRequest): boolean {
  if (request.method !== 'GET') {
    return false
  }
  if (request.headers.get('Next-Action') || !documentRequest(request)) {
    return false
  }
  if (!request.cookies.get(SESSION_COOKIE)?.value) {
    return false
  }
  if (request.nextUrl.pathname.endsWith(SESSION_RESTORE_PATH)) {
    return false
  }
  return sessionHintIsStale(
    request.cookies.get(SESSION_EXPIRY_COOKIE)?.value,
    Date.now()
  )
}

/**
 * ANONYMOUS_ID_COOKIE identifies a visitor who has not signed in (Phase 52).
 *
 * It is what a percentage rollout buckets a consented anonymous shopper on
 * (Phase 137, through the signed flag subject), and what the identity
 * join later stitches to a customer id when they sign in. Both of those need
 * it to be stable, which is why it is written here — before anything reads a
 * flag — rather than on the way out of a page.
 */
export const ANONYMOUS_ID_COOKIE = 'paakd_aid'

/**
 * The shape `recommendations/v1`'s `Subject.anonymous_id` validates against
 * (`service.proto`) — `anon_` followed by a lowercase Crockford ULID. Kept in
 * sync with `packages/actions/src/lib/recommendations/subject.ts`'s own
 * pattern by literal value, not by import, since this file runs in the edge
 * middleware runtime and that module also exports Node-oriented siblings.
 */
const ANONYMOUS_ID_PATTERN = /^anon_[0-9a-hjkmnp-tv-z]{26}$/

/**
 * withAnonymousId issues the cookie when the visitor has none, and re-issues
 * it when the existing one is not a shape `recommendations/v1` accepts.
 *
 * Before DS Phase 11 this minted a plain `crypto.randomUUID()`, which
 * GrowthBook happily buckets on but which `recommendations/v1`'s
 * `buf.validate` rule on `Subject.anonymous_id` rejects outright
 * (`InvalidArgument`) — every anonymous shopper's `serveShelf` and
 * `recordImpressions` call silently degraded to no shelf, forever. Minting
 * with `createAnonymousId` (already used, tested and — until this fix —
 * unused, by `packages/actions/src/lib/recommendations/subject.ts`) fixes
 * that for new visitors and, by re-minting on a validation failure, recovers
 * existing legacy-UUID visitors too.
 *
 * Re-minting rather than normalising in place is deliberate: this is the one
 * anonymous identity a percentage rollout buckets on and the one `MergeIdentity` folds
 * into a customer at login, so it has to change here, once, for everything
 * downstream to agree — not be silently reinterpreted inside one action.
 *
 * Not httpOnly: a browser-side SDK would have to read the same id, and one
 * the server and the browser disagree about would split a single visitor
 * across two experiment arms. It carries no personal data — it is a random
 * id — and it is deliberately long-lived, because an id that expired mid
 * experiment would re-bucket the same person.
 *
 * It is analytics (the owner, 2026-10-20, Phase 131 — replacing SF 24's D2,
 * which counted it essential): it is issued only once the shopper's cookie
 * answer includes analytics, and an existing one is deleted when the answer
 * does not, so experiments fall back to their control and recommendations to
 * no personal shelf until then.
 */
/** FLAG_SUBJECT_HEADER names a consented visitor to the API client. */
export const FLAG_SUBJECT_HEADER = 'x-flag-subject'

/**
 * consentedFlagSubject is the request's anonymous id when its cookie answer
 * allows analytics, else empty: a visitor who declined, or has not answered,
 * cannot enter a percentage bucket (PRD-Q10).
 */
export function consentedFlagSubject(request: NextRequest): string {
  if (!cookiesAllow(name => request.cookies.get(name)?.value, 'analytics')) {
    return ''
  }
  const id = request.cookies.get(ANONYMOUS_ID_COOKIE)?.value ?? ''
  return ANONYMOUS_ID_PATTERN.test(id) ? id : ''
}

/** The two consented cookies' lifetimes, from the shop config (B994). */
export type ConsentedCookieLifetimes = Pick<
  StorefrontCookieLifetimes,
  'anonymousIdSeconds' | 'recentlyViewedSeconds'
>

export function withAnonymousId(
  request: NextRequest,
  response: NextResponse,
  lifetimes: ConsentedCookieLifetimes
) {
  const existing = request.cookies.get(ANONYMOUS_ID_COOKIE)?.value
  if (!cookiesAllow(name => request.cookies.get(name)?.value, 'analytics')) {
    if (existing !== undefined) response.cookies.delete(ANONYMOUS_ID_COOKIE)
    return response
  }
  if (existing && ANONYMOUS_ID_PATTERN.test(existing)) {
    return response
  }

  response.cookies.set(ANONYMOUS_ID_COOKIE, createAnonymousId(), {
    path: '/',
    sameSite: 'lax',
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    maxAge: lifetimes.anonymousIdSeconds,
  })
  return response
}

/** Product detail routes only; nested and intercepted routes are not views. */
const PRODUCT_PAGE_PATTERN = /^\/[^/]+\/(?:p|products)\/([^/]+)\/?$/

/**
 * withRecentlyViewed pushes the product page's own id onto the `paakd_rv`
 * history cookie (DS 11), fix round 1, finding 3.
 *
 * This used to happen from `page.tsx`'s Server Component render (a
 * `pushRecentlyViewed` Server Action, called directly rather than through a
 * form or `useActionState`) — but Next refuses a cookie *write* outside a
 * Server Action invoked as an action or a Route Handler; calling an action's
 * function directly from a render does not count, so `cookieStore.set()`
 * threw, the call site's `catch` swallowed it, and `paakd_rv` was never
 * actually written. Middleware is a context Next does permit to set cookies
 * in, and this proxy already runs on every product-page request (its
 * `matcher` excludes only a handful of infrastructure paths), so the write
 * moved here. The list arithmetic itself is unchanged, in the pure
 * `recently-viewed-list.ts` both this file and `recently-viewed.ts`'s read
 * import from.
 *
 * Scoped to the exact base product route (not `.../review`, `.../size-guide`
 * etc — those are the same product, intercepted into a sheet, not a new
 * page view) via `PRODUCT_PAGE_PATTERN`.
 *
 * Records a page load only (B538). The router's prefetch of a product link in
 * view (fix round 2, finding 2: a shelf, a listing, the home page's grids) is
 * not a view, and counting it pushed products the shopper never looked at into
 * the 12-id history, evicting real views. That skip read
 * `Next-Router-Prefetch`, which Next strips before the proxy runs, so on a real
 * server every prefetch was counted. What is left to go on is
 * `Sec-Fetch-Dest` (`documentRequest`), and it says `empty` for the RSC fetch
 * of an in-app click too: the click is a real view, and the product page's
 * view beacon (`app/[lang]/recommendations/view/route.ts`, sent once the page
 * has mounted, which a prefetch never does) records it instead.
 *
 * Skips a Server Action too (SF 2): an action the product page calls — a
 * review filter, the delivery promise for another size, add to cart — posts
 * to the page's own URL, and is not a new view. Answering it with a
 * `Set-Cookie` also makes Next re-render the whole route after every action.
 *
 * `proxy()` calls it only for a product its check says the page will show
 * (B554, `productPageCheck`). A product that answers 404 is not a view, and
 * writing it pushed a real view out of the twelve; one the check could not
 * settle is left to the view beacon, which the page sends only once it shows
 * the product.
 */
export function withRecentlyViewed(
  request: NextRequest,
  response: NextResponse,
  lifetimes: ConsentedCookieLifetimes,
  resolvedProductId?: string
) {
  if (request.headers.get('Next-Action') || !documentRequest(request)) {
    return response
  }

  // B992 (the owner, 2026-12-22): the history is analytics, like the
  // anonymous id. Without that answer nothing is written, and a list written
  // before is deleted.
  if (!cookiesAllow(name => request.cookies.get(name)?.value, 'analytics')) {
    if (request.cookies.get(RECENTLY_VIEWED_COOKIE) !== undefined) {
      response.cookies.delete(RECENTLY_VIEWED_COOKIE)
    }
    return response
  }

  const match = PRODUCT_PAGE_PATTERN.exec(request.nextUrl.pathname)
  const productId =
    resolvedProductId ??
    (/^\/[^/]+\/p\//.test(request.nextUrl.pathname) ? match?.[1] : undefined)
  if (!match || !productId) return response

  // Nothing to write when the path segment is not a storable id (empty, over
  // 64 characters, or carrying the `,` the list is joined with) — writing it
  // would be writing whatever a visitor put in the URL — or when it is first
  // already.
  const next = recentlyViewedAfterView(
    request.cookies.get(RECENTLY_VIEWED_COOKIE)?.value,
    productId
  )
  if (next === undefined) return response

  response.cookies.set(
    RECENTLY_VIEWED_COOKIE,
    next,
    recentlyViewedCookieOptions(lifetimes.recentlyViewedSeconds)
  )
  return response
}

export const config = {
  matcher: [
    {
      source:
        '/((?!api|_next/static|_next/image|__otel|favicon.ico|sitemap.xml|healthk|enterprise|_gateway|admin|events|cms|enterprise|cms|cms-api|images|workflow|event|hawk-metrics|cms-admin|sandbox|csp-report).*)',
      // missing: [{ type: 'header', key: 'x-fe-url' }],
    },
  ],
}
