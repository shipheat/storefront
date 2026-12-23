import 'server-only'

import { shopRegions, type CatalogueRankingContext } from '@paakd/actions'
import { catalogueRankingRules } from './flags'

const REGION_ID = /^reg_[0-9a-hjkmnp-tv-z]{26}$/

/** Use the same shop region as product tiles and the region switch. */
export async function catalogueRankingContext(
  locale: string
): Promise<CatalogueRankingContext | undefined> {
  try {
    if (!(await catalogueRankingRules())) return undefined
    const regions = await shopRegions()
    if (!regions.ok || !REGION_ID.test(regions.currentId)) return undefined
    return { locale, regionId: regions.currentId }
  } catch {
    return undefined
  }
}
