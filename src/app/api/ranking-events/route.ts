import { createSiteSearchServiceAPIClient } from '@paakd/api'
import type { NextRequest } from 'next/server'

import { configPropFromEnv } from '@paakd/config'
import { createRankingEventIntake } from '@app/scenes/ranking/ranking-event-intake'
import { RANKING_EVENT_PATH } from '@app/scenes/ranking/ranking-events'
import {
  currentAnalyticsConsent,
  firstPartyRankingHeaders,
} from '@app/scenes/ranking/ranking-hosted'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest): Promise<Response> {
  const headers = firstPartyRankingHeaders(
    request.headers,
    request.nextUrl.host,
    RANKING_EVENT_PATH
  )
  let consent: Promise<boolean> | undefined
  return createRankingEventIntake({
    consent: () =>
      (consent ??= currentAnalyticsConsent(
        name => request.cookies.get(name)?.value,
        headers
      )),
    record: async ([impression, click]) => {
      const collector = await createSiteSearchServiceAPIClient({
        conf: configPropFromEnv(),
        credential: 'storefront',
        headers,
      })
      await collector.recordRankingImpression({
        exposureId: impression.exposureId,
        revisionId: impression.revisionId,
        surface: impression.surface,
        productIds: [...impression.productIds],
        ...(click ? { clickedProductId: click.productId } : {}),
      })
    },
  })(request)
}
