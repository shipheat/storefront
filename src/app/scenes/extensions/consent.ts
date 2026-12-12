import type { ConsentEventDetail } from '@paakd/actions/cookie-consent'

/**
 * consent.ts — when a pixel may run (Phase 131, design §5): only with a
 * published `explicit` cookie document and the shopper's current answer
 * including the pixel's category. No answer, an answer to an older version
 * (the banner publishes none for it), or an `implied` notice: nothing runs.
 */

export type PixelCategory = 'analytics' | 'marketing'

export function pixelAllowed(
  category: PixelCategory,
  consent: ConsentEventDetail | null | undefined
): boolean {
  return Boolean(
    consent?.explicit &&
    consent.documentId &&
    consent.categories.includes(category)
  )
}

/** What `init()` tells a pixel about the answer. */
export function consentPayload(
  consent: ConsentEventDetail | null | undefined
): { analytics: boolean; marketing: boolean } {
  return {
    analytics: pixelAllowed('analytics', consent),
    marketing: pixelAllowed('marketing', consent),
  }
}
