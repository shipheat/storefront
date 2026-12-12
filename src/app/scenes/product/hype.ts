import 'server-only'

import { getProductHype, type VariantHypeView } from '@paakd/actions'
import type { VariantHype } from '@paakd/design'
import { hypeEnabled, hypePreorders, hypeRaffles } from '@app/lib/flags'

/**
 * hype.ts — the product page's launch state (DS Phase 10, task 04).
 *
 * `hype.enabled` ships dark (`domain/flag/catalog.go`), so this is the one
 * place that asks: with the flag off nothing is fetched at all, and the buy
 * box renders exactly as it did before the phase. With it on, a failed read is
 * still no event rather than a broken page — `getProductHype` never throws and
 * never returns a partial variant.
 *
 * The two view models are structurally identical by design:
 * `@paakd/actions` restates the design package's `VariantHype` rather than
 * importing it, so a server action's return type does not drag a React
 * component library into the server bundle. The cast below is that one seam,
 * and `hype.spec.ts` pins the shapes together.
 */
export async function loadProductHype(
  productId: string
): Promise<VariantHype[]> {
  if (!(await hypeEnabled())) return []
  const [rafflesAvailable, preordersAvailable, result] = await Promise.all([
    hypeRaffles(),
    hypePreorders(),
    getProductHype({ productId }),
  ])
  if (result.status !== 'success') return []
  return result.value
    .filter(
      (variant: VariantHypeView) =>
        (variant.kind !== 'raffle' || rafflesAvailable || variant.myClaim) &&
        (variant.kind !== 'preorder' || preordersAvailable)
    )
    .map((variant: VariantHypeView) => variant as VariantHype)
}
