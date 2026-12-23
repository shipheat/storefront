export type RankingSurface = 'search' | 'category'

export interface RankingGrid {
  surface: RankingSurface
  revisionId: string
  productIds: readonly string[]
}

export interface RankingImpression extends RankingGrid {
  kind: 'impression'
  exposureId: string
}

export interface RankingClick {
  kind: 'click'
  exposureId: string
  productId: string
}

/** Click beacons retry their impression so delivery order cannot lose the click. */
export type RankingEventBatch =
  | readonly [RankingImpression]
  | readonly [RankingImpression, RankingClick]

export const RANKING_EVENT_PATH = '/api/ranking-events'
export const RANKING_EXPOSURE_TTL_MS = 30 * 60 * 1000

const REVISION = /^srrv_[0-7][0-9a-hjkmnp-tv-z]{25}$/
const PRODUCT = /^prd_[0-7][0-9a-hjkmnp-tv-z]{25}$/
const EXPOSURE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const productIdValid = (value: unknown): value is string =>
  typeof value === 'string' && PRODUCT.test(value)

export const exposureIdValid = (value: unknown): value is string =>
  typeof value === 'string' && EXPOSURE.test(value)

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function rankingGridValid(value: unknown): value is RankingGrid {
  return (
    object(value) &&
    (value.surface === 'search' || value.surface === 'category') &&
    typeof value.revisionId === 'string' &&
    REVISION.test(value.revisionId) &&
    Array.isArray(value.productIds) &&
    value.productIds.length > 0 &&
    value.productIds.length <= 100 &&
    value.productIds.every(productIdValid) &&
    new Set(value.productIds).size === value.productIds.length
  )
}

export interface RankingAttribution {
  exposureId: string
  productId: string
  expiresAt: number
}

export function rankingAttributionValid(
  value: unknown,
  now: number
): value is RankingAttribution {
  return (
    object(value) &&
    exposureIdValid(value.exposureId) &&
    productIdValid(value.productId) &&
    typeof value.expiresAt === 'number' &&
    Number.isSafeInteger(value.expiresAt) &&
    value.expiresAt > now &&
    value.expiresAt <= now + RANKING_EXPOSURE_TTL_MS
  )
}

/** Rebuild the allowlisted shape at the boundary. No raw search or subject travels. */
export function parseRankingEvents(
  value: unknown
): RankingEventBatch | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > 2) return
  const [first, second]: unknown[] = value
  if (
    !object(first) ||
    !rankingGridValid(first) ||
    first.kind !== 'impression' ||
    !exposureIdValid(first.exposureId) ||
    Object.keys(first).length !== 5
  )
    return

  const impression: RankingImpression = {
    kind: 'impression',
    exposureId: first.exposureId,
    surface: first.surface,
    revisionId: first.revisionId,
    productIds: first.productIds,
  }
  if (value.length === 1) return [impression]
  if (
    !object(second) ||
    second.kind !== 'click' ||
    second.exposureId !== first.exposureId ||
    Object.keys(second).length !== 3 ||
    !productIdValid(second.productId) ||
    !first.productIds.includes(second.productId)
  )
    return

  return [
    impression,
    {
      kind: 'click',
      exposureId: impression.exposureId,
      productId: second.productId,
    },
  ]
}
