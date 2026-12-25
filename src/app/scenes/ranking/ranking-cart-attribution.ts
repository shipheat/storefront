import { after } from 'next/server'
import { rankingAttributionValid } from './ranking-events'

/** Queue only from a server action that already confirmed the cart add. */
export function scheduleConfirmedRankingAdd(
  attribution: unknown,
  variantId: string,
  lines: readonly { variantId: string; productId?: string }[]
) {
  if (
    !rankingAttributionValid(attribution, Date.now()) ||
    !lines.some(
      line =>
        line.variantId === variantId && line.productId === attribution.productId
    )
  )
    return

  // Keep the side effect outside the cart response. A lost event can never
  // turn a successful store mutation into a retryable cart failure.
  try {
    after(async () => {
      try {
        const { recordConfirmedRankingAdd } = await import('./ranking-hosted')
        await recordConfirmedRankingAdd(attribution)
      } catch {
        // Analytics is best-effort.
      }
    })
  } catch {
    // Older callers without an after context retain their cart result.
  }
}
