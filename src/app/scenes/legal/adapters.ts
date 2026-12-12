import type {
  ApplicableDocumentView,
  LegalAcceptanceView,
} from '@paakd/actions'
import type {
  ApplicableDocumentModel,
  ConsentRequestModel,
  LegalAcceptanceModel,
} from '@paakd/design'

/**
 * adapters.ts — the one place `@paakd/actions`'s legal *views* meet
 * `@paakd/design`'s legal *models*.
 *
 * The wire mapping (`text_line_1..3` → `lines`, `link_1/2` → `links`, the two
 * enums, `publication_url` → `href`) already happened inside
 * `packages/actions/src/actions/legal.ts`, which is where it belongs: the
 * proto shape is a server concern and the app should never see it. What is
 * left here is the seam between two packages that describe the same thing
 * twice — the actions package restates the models rather than importing them,
 * so that a server action's return type does not drag a React component
 * library into the server bundle.
 *
 * Which means the two document conversions below are **identity functions with
 * a type signature**, and they are written as such rather than dressed up as
 * conversions. They earn their place by being the single line that fails to
 * compile the day either package changes its shape without the other — one
 * named seam instead of a `ApplicableDocumentView` cast scattered across four
 * scenes.
 *
 * The two cookie helpers are not a seam but a format: `<id>:<version>` is what
 * the accept/decline decision cookies store, and pinning the version into the
 * value is the whole of the re-consent behaviour — a newly published version
 * stops matching, so the banner comes back on its own.
 */

/** The `ApplicableDocumentView` as the design system's components read it. */
export function toApplicableDocument(
  view: ApplicableDocumentView
): ApplicableDocumentModel {
  return view
}

/** The `LegalAcceptanceView` as `LegalAcceptanceList` reads it. */
export function toLegalAcceptance(
  view: LegalAcceptanceView
): LegalAcceptanceModel {
  return view
}

/**
 * The documents a form asks a shopper to agree to: all but the cookie notice,
 * which only the banner may answer. It is implied by default, so a form that
 * kept it would record every order and every signup as accepting analytics
 * and marketing cookies (B829, PRD-Q10).
 */
export function withoutCookieNotice<T extends { type?: string }>(
  documents: readonly T[]
): T[] {
  return documents.filter(document => document.type !== 'cookies')
}

/**
 * What one surface is asking for, and which surface is asking.
 *
 * `source` is narrower here than `ConsentSource`: `ConsentRequestModel` has no
 * `checkout` member, because the checkout asks for consent inline (DS 6's
 * `LegalConsent`) rather than through a request object.
 */
export function toConsentRequest(
  views: ApplicableDocumentView[],
  source: ConsentRequestModel['source']
): ConsentRequestModel {
  return { documents: views.map(toApplicableDocument), source }
}

/** The consent cookie a shopper's own accept/decline decision is stored in. */
export const COOKIE_ACCEPTED = 'paakd_cookie_accepted'
export const COOKIE_DECLINED = 'paakd_cookie_declined'
export const TERMS_NOTICE_COOKIE = 'paakd_terms_notice'

/** One year, in seconds — how long a decision is remembered in this browser. */
export const CONSENT_COOKIE_MAX_AGE = 31536000

/**
 * `<id>:<version>` — what the decision cookies store.
 *
 * A document with no version reads as `<id>:`, which still matches itself and
 * still stops matching the day the shop gives that document a version.
 */
export function consentCookieValue(document: {
  id: string
  version?: string
}): string {
  return `${document.id}:${document.version ?? ''}`
}

/**
 * Whether a stored cookie value still matches the document on offer.
 *
 * False for a different version by construction, which is the point: the
 * banner returning after a re-publication is not a special case anybody has to
 * remember to write, it is what a string comparison already does.
 */
export function consentCookieMatches(
  value: string | undefined,
  document: { id: string; version?: string }
): boolean {
  return value !== undefined && value === consentCookieValue(document)
}

/** The new implied documents this signed-in shopper needs to hear about. */
export function documentsToTell(
  documents: readonly ApplicableDocumentView[],
  dismissed: ReadonlySet<string>
): ApplicableDocumentView[] {
  return documents.filter(
    document =>
      document.method === 'implied' &&
      document.type !== 'cookies' &&
      document.type !== 'newsletter' &&
      document.accepted === false &&
      Boolean(document.earlierAcceptedVersion) &&
      !dismissed.has(consentCookieValue(document))
  )
}

/** The dismissed `<id>:<version>` entries from the notice's browser cookie. */
export function parseNoticeCookie(raw?: string): Set<string> {
  if (!raw) return new Set()
  try {
    return new Set(decodeURIComponent(raw).split('|').filter(Boolean))
  } catch {
    return new Set()
  }
}

/** The notice cookie's `|`-separated document versions. */
export function noticeCookieValue(
  documents: readonly { id: string; version?: string }[]
): string {
  return documents.map(consentCookieValue).join('|')
}

/** One `document.cookie` string, as a name → value record. */
export function parseCookies(raw: string): Record<string, string> {
  const jar: Record<string, string> = {}
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=')
    if (eq < 1) continue
    const name = part.slice(0, eq).trim()
    if (!name) continue
    jar[name] = decodeURIComponent(part.slice(eq + 1).trim())
  }
  return jar
}

/**
 * The `document.cookie` assignment that remembers a decision for a year.
 *
 * Not `httpOnly` — and it could not be: `document.cookie` cannot set that
 * attribute at all, by design, since a `httpOnly` cookie is precisely one the
 * browser hides from the page JavaScript that is writing here. Nothing is lost
 * by that: the value is an id and a version, there is nothing in it worth
 * hiding from the page, and the server reads it back through `cookies()` on
 * the next request either way.
 *
 * `Secure` is added only on https. Over plain http the attribute does not
 * merely do nothing — it makes the cookie unwritable, so local development on
 * `http://localhost` would silently stop remembering any decision at all.
 */
export function consentCookieAssignment(name: string, value: string): string {
  const secure =
    typeof window !== 'undefined' && window.location.protocol === 'https:'
      ? '; Secure'
      : ''
  return (
    `${name}=${encodeURIComponent(value)}; ` +
    `max-age=${CONSENT_COOKIE_MAX_AGE}; path=/; SameSite=Lax${secure}`
  )
}
