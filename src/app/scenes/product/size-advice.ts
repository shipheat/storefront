import type { RecommendSizeResult } from '@paakd/actions'
import {
  headingId,
  type ProductDetailModel,
  type SizeAdviceModel,
} from '@paakd/design'

/** Keep the suggestion only when this product model has that size option. */
export function toSizeAdviceModel(
  result: RecommendSizeResult,
  product: ProductDetailModel
): SizeAdviceModel | null {
  if (!result.ok) return null
  const sizeLabel = result.suggestion?.sizeLabel
  const option = sizeLabel
    ? product.sizes.find(size => size.id === `size-${headingId(sizeLabel)}`)
    : undefined
  return {
    requestId: result.requestId,
    ...(option && result.suggestion
      ? {
          suggestion: {
            sizeId: option.id,
            label: option.label,
            confidence: result.suggestion.confidence,
            level: result.suggestion.level,
            evidence: result.suggestion.evidence,
            reasons: result.suggestion.reasons,
          },
        }
      : {}),
    fit: result.fit,
  }
}
