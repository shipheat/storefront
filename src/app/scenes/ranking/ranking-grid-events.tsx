'use client'

import type { ConsentEventDetail } from '@paakd/actions/cookie-consent'
import { useEffect, useMemo } from 'react'

import { pixelAllowed } from '../extensions/consent'
import { lastConsent, onConsent } from '../legal/consent-store'
import {
  rankingAttributionValid,
  RANKING_EVENT_PATH,
  type RankingAttribution,
  type RankingEventBatch,
  type RankingGrid,
} from './ranking-events'
import { createRankingTracker } from './ranking-tracker'

const STORAGE_KEY = 'paakd_ranking_attribution'
const analyticsAllowed = () => pixelAllowed('analytics', lastConsent())

function clearAttribution() {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage can be blocked even in a browser that grants consent.
  }
}

function storeAttribution(attribution: RankingAttribution) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(attribution))
  } catch {
    // The click can still reach its first-party sink.
  }
}

/** Read the latest consented click in this tab, for a successful cart add. */
export function rankingAttributionFor(
  productId: string
): RankingAttribution | undefined {
  if (!analyticsAllowed()) return
  try {
    const value = JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) ?? 'null'
    ) as unknown
    if (!rankingAttributionValid(value, Date.now())) {
      clearAttribution()
      return
    }
    return value.productId === productId ? value : undefined
  } catch {
    clearAttribution()
    return
  }
}

/** Keep withdrawal cleanup mounted even after the shopper leaves the grid. */
export function RankingAttributionConsent() {
  useEffect(() => {
    const clearIfDenied = (answer: ConsentEventDetail) => {
      if (!pixelAllowed('analytics', answer)) clearAttribution()
    }
    const current = lastConsent()
    if (current) clearIfDenied(current)
    return onConsent(clearIfDenied)
  }, [])
  return null
}

function send(batch: RankingEventBatch) {
  const body = JSON.stringify(batch)
  try {
    void fetch(RANKING_EVENT_PATH, {
      method: 'POST',
      body,
      keepalive: true,
      // The current search URL can contain the shopper's words.
      referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json' },
    }).catch(() => {})
  } catch {
    // A lost signal never interrupts the product navigation.
  }
}

const ignoreClick = () => {}

/** Mount around a served search/category grid. Call only on product navigation. */
export function useRankingGridEvents(grid?: RankingGrid) {
  const surface = grid?.surface
  const revisionId = grid?.revisionId
  const productIds = grid?.productIds.join(',') ?? ''
  const tracker = useMemo(() => {
    if (!surface || !revisionId || !productIds) return
    return createRankingTracker(
      { surface, revisionId, productIds: productIds.split(',') },
      {
        consent: analyticsAllowed,
        now: Date.now,
        createId: () => globalThis.crypto?.randomUUID?.() ?? '',
        enqueue: queueMicrotask,
        send,
        clearAttribution,
        storeAttribution,
      }
    )
  }, [productIds, revisionId, surface])

  useEffect(() => {
    if (!tracker) return
    if (lastConsent()) tracker.updateConsent()
    return onConsent(tracker.updateConsent)
  }, [tracker])

  return tracker?.click ?? ignoreClick
}
