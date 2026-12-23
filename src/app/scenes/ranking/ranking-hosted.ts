import 'server-only'

import {
  AcceptanceMethod,
  createCustomerServiceAPIClient,
  createSiteSearchServiceAPIClient,
  LegalDocumentStatus,
  LegalDocumentType,
} from '@paakd/api'
import {
  CONSENT_COOKIE,
  cookiesAllow,
  currentAnswer,
  migratedAnswer,
  OLD_ACCEPTED_COOKIE,
  OLD_DECLINED_COOKIE,
} from '@paakd/actions/cookie-consent'
import { cookies, draftMode, headers } from 'next/headers'

import { enterpriseFlagValue } from '@app/lib/enterprise-flags'
import { isStorefrontLang } from '@app/lib/request-lang'
import { configPropFromEnv } from '@paakd/config'
import {
  rankingAttributionValid,
  type RankingAttribution,
} from './ranking-events'

import i18n from '../../../../i18n.json'

const rankingRules = 'catalogue.ranking_rules'

export function firstPartyRankingHeaders(
  incoming: Pick<Headers, 'get'>,
  host: string,
  route: string
) {
  // /api is outside the locale proxy. Only use the approved language and
  // a fixed route template so the collector never gets a raw search URL.
  const preferred = incoming.get('accept-language')?.split(',') ?? []
  const lang =
    preferred
      .map(value => value.split(';')[0]?.trim() ?? '')
      .find(isStorefrontLang) ?? i18n.defaultLocale
  const [locale, region] = lang.split('-')
  return {
    'x-original-host': host,
    'x-sitepath': route,
    'x-locale': locale ?? 'en',
    'x-region': region ?? 'GB',
    'x-flag-subject': null,
    'x-paakd-shopper-ip': null,
  }
}

export async function currentAnalyticsConsent(
  read: (_name: string) => string | undefined,
  headers: ReturnType<typeof firstPartyRankingHeaders>
) {
  if (!cookiesAllow(read, 'analytics') || (await draftMode()).isEnabled)
    return false

  const flagHeaders = new Headers()
  for (const [name, value] of Object.entries(headers)) {
    if (value) flagHeaders.set(name, value)
  }
  if (!(await enterpriseFlagValue(rankingRules, false, flagHeaders)))
    return false

  // The same guest policy as the banner, read without a customer JWT or the
  // rollout subject. New or withdrawn versions therefore take effect here
  // even when an already loaded browser tab still shows the previous answer.
  const client = await createCustomerServiceAPIClient({
    conf: configPropFromEnv(),
    credential: 'storefront',
    headers,
  })
  const policy = await client.listApplicableLegalDocuments({})
  if (policy.isErr()) return false
  const document = policy.value.documents.find(
    entry => entry.document?.type === LegalDocumentType.COOKIES
  )?.document
  if (
    !document?.id ||
    !document.version ||
    document.status !== LegalDocumentStatus.PUBLISHED ||
    document.config?.acceptanceMethod !== AcceptanceMethod.EXPLICIT
  )
    return false

  const current = read(CONSENT_COOKIE)
  const answer =
    current === undefined
      ? migratedAnswer(
          {
            [OLD_ACCEPTED_COOKIE]: read(OLD_ACCEPTED_COOKIE),
            [OLD_DECLINED_COOKIE]: read(OLD_DECLINED_COOKIE),
          },
          document
        )
      : currentAnswer(current, document)
  return answer?.categories.includes('analytics') ?? false
}

/** Only called by the hosted action after a confirmed cart mutation. */
export async function recordConfirmedRankingAdd(
  attribution: RankingAttribution
) {
  if (!rankingAttributionValid(attribution, Date.now())) return
  const [incoming, jar] = await Promise.all([headers(), cookies()])
  const host = incoming.get('host')
  if (!host) return
  const metadata = firstPartyRankingHeaders(
    incoming,
    host,
    '/product/add-to-cart'
  )
  if (!(await currentAnalyticsConsent(name => jar.get(name)?.value, metadata)))
    return
  const collector = await createSiteSearchServiceAPIClient({
    conf: configPropFromEnv(),
    credential: 'storefront',
    headers: metadata,
  })
  await collector.recordRankingCartAdd({
    exposureId: attribution.exposureId,
    productId: attribution.productId,
  })
}
