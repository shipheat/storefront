'use client'

/**
 * telemetry.ts — the storefront's `RecommendationTelemetry` (DS 11, task 04).
 *
 * Every rail on every page — the product page's shelves, the mini-cart's
 * "complete the look" — reports through this one object, which forwards to
 * `packages/actions`'s two record actions. Neither call is awaited: an
 * impression or a click firing a beat late must never hold up a render or
 * the navigation it is reporting on. Both actions already swallow their own
 * errors, so there is nothing here to catch.
 */

import { startTransition } from 'react'
import { recordImpressions, recordInteraction } from '@paakd/actions'
import type { RecommendationTelemetry } from '@paakd/design'

export const recommendationTelemetry: RecommendationTelemetry = {
  onImpression: ({ requestId, placement, productIds }) => {
    startTransition(() => {
      void recordImpressions({ requestId, placement, productIds })
    })
  },
  // Only ever a navigation click through to the product — see
  // `recordInteraction`'s own doc comment for why this must not widen.
  //
  // Every field the rail hands over is forwarded: `requestId`, `placement`
  // and `position` are what join this click to the `Serve` call — and so to
  // the holdout arm — that produced the item. Dropping them left the lift
  // measurement with an arm-attributable denominator and no numerator.
  onClick: ({ requestId, placement, productId, position }) => {
    startTransition(() => {
      void recordInteraction({
        productId,
        feedback: 'recommendation_click',
        requestId,
        placement,
        position,
      })
    })
  },
  onDismiss: ({ requestId, placement, productId }) => {
    startTransition(() => {
      void recordInteraction({
        productId,
        feedback: 'dismiss',
        requestId,
        placement,
      })
    })
  },
}
