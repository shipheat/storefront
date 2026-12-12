import { acceptDocuments, listApplicableDocuments } from '@paakd/actions'
import {
  CONSENT_COOKIE,
  consentAssignment,
  cookiesAllow,
  expiredAssignment,
  formatConsent,
  type CookieCategoryName,
} from '@paakd/actions/cookie-consent'

export type ConsentFlags = '-' | 'a' | 'm' | 'a.m'

/** A hosted link can express only the three owner-approved choices. */
export function consentFromLink(raw: string | null): ConsentFlags {
  switch (raw) {
    case 'analytics':
      return 'a'
    case 'marketing':
      return 'm'
    case 'analytics.marketing':
      return 'a.m'
    default:
      return '-'
  }
}

/** Applies the link's answer to the policy currently shown by the banner. */
export async function writeLinkConsent(
  response: Response,
  raw: string | null,
  signedIn: boolean,
  secure: boolean
): Promise<void> {
  const flags = consentFromLink(raw)
  const requested: CookieCategoryName[] =
    flags === 'a.m'
      ? ['analytics', 'marketing']
      : flags === 'a'
        ? ['analytics']
        : flags === 'm'
          ? ['marketing']
          : []
  const applicable = await listApplicableDocuments({})
  const document =
    applicable.status === 'success'
      ? applicable.value.find(item => item.type === 'cookies')
      : undefined

  if (document) {
    // An implied notice cannot grant optional tracking categories.
    const categories = document.method === 'explicit' ? requested : []
    const answer = {
      documentId: document.id,
      version: document.version ?? '',
      categories,
    }
    const assignment = consentAssignment(answer, secure)
    response.headers.append('Set-Cookie', assignment)
    if (
      !cookiesAllow(
        name => (name === CONSENT_COOKIE ? formatConsent(answer) : undefined),
        'analytics'
      )
    ) {
      response.headers.append('Set-Cookie', expiredAssignment('paakd_aid'))
    }
    const withdrawingRecordedChoice =
      categories.length === 0 &&
      document.accepted &&
      (document.cookieCategories?.length ?? 0) > 0
    if (signedIn && (categories.length > 0 || withdrawingRecordedChoice)) {
      await acceptDocuments(
        [
          {
            id: answer.documentId,
            version: answer.version,
            cookies: categories,
          },
        ],
        'storefront_link'
      )
    }
  } else {
    // No published policy can authorize tracking. Drop older consent and its id.
    response.headers.append('Set-Cookie', expiredAssignment(CONSENT_COOKIE))
    response.headers.append(
      'Set-Cookie',
      expiredAssignment('paakd_cookie_accepted')
    )
    response.headers.append('Set-Cookie', expiredAssignment('paakd_aid'))
  }
}
