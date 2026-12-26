import {
  exposureIdValid,
  rankingGridValid,
  RANKING_EXPOSURE_TTL_MS,
  type RankingAttribution,
  type RankingEventBatch,
  type RankingGrid,
  type RankingImpression,
} from './ranking-events'

interface TrackerOptions {
  consent: () => boolean
  now: () => number
  createId: () => string
  enqueue: (_send: () => void) => void
  send: (_batch: RankingEventBatch) => void
  clearAttribution: () => void
  storeAttribution: (_click: RankingAttribution) => void
}

/** One tracker per mounted grid. A click and retry reuse its impression ID. */
export function createRankingTracker(
  grid: RankingGrid,
  options: TrackerOptions
) {
  let active: { impression: RankingImpression; expiresAt: number } | undefined
  const clicked = new Set<string>()

  function send(batch: RankingEventBatch) {
    options.enqueue(() => {
      if (options.consent() && active?.impression === batch[0])
        options.send(batch)
    })
  }

  function updateConsent() {
    if (!options.consent()) {
      active = undefined
      clicked.clear()
      options.clearAttribution()
      return
    }
    if (active || !rankingGridValid(grid)) return
    const exposureId = options.createId()
    if (!exposureIdValid(exposureId)) return
    const impression: RankingImpression = {
      kind: 'impression',
      exposureId,
      surface: grid.surface,
      revisionId: grid.revisionId,
      productIds: [...grid.productIds],
    }
    active = { impression, expiresAt: options.now() + RANKING_EXPOSURE_TTL_MS }
    send([impression])
  }

  function click(productId: string) {
    if (!options.consent()) return
    updateConsent()
    if (
      !active ||
      active.expiresAt <= options.now() ||
      !active.impression.productIds.includes(productId)
    )
      return
    const { impression, expiresAt } = active
    options.storeAttribution({
      exposureId: impression.exposureId,
      productId,
      expiresAt,
    })
    if (clicked.has(productId)) return
    clicked.add(productId)
    send([
      impression,
      { kind: 'click', exposureId: impression.exposureId, productId },
    ])
  }

  return { updateConsent, click }
}
