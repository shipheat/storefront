import {
  Badge,
  Media,
  type ProductDetailModel,
  type SizeAdviceLabels,
  type SizeAdviceModel,
} from '@paakd/design'

export interface ProductSizeInfoLabels {
  sizes: string
  fit: string
  advice: Partial<SizeAdviceLabels>
}

interface ProductSizeInfoProps {
  /** The product, from `products/v1` (SF Phase 2); it has sizes to show. */
  product: ProductDetailModel
  /** SF 13's advice for this product, or null when there is none. */
  advice: SizeAdviceModel | null
  labels: ProductSizeInfoLabels
}

/** `{name}` placeholders, as the design blocks fill them. */
const fill = (text: string | undefined, values: Record<string, string>) =>
  (text ?? '').replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all)

/**
 * The sizing sheet (SF 16 task 10): the product, the sizes it comes in, and —
 * when SF 13 has one — how it fits and which size past orders suggest. Only
 * what the shop knows; the old fixed chart (the same for every product) and
 * its placeholder tabs are gone, by the user's decision of 2026-10-03.
 */
export function ProductSizeInfo({
  product,
  advice,
  labels,
}: ProductSizeInfoProps) {
  const image = product.variants[0]?.images[0]
  const suggestion =
    advice?.suggestion && advice.suggestion.confidence !== 'low'
      ? advice.suggestion
      : undefined
  const fit =
    advice && advice.fit.verdict !== 'unknown' ? advice.fit : undefined
  const fitText =
    fit?.verdict === 'runs_small'
      ? labels.advice.runsSmall
      : fit?.verdict === 'runs_large'
        ? labels.advice.runsLarge
        : labels.advice.trueToSize

  return (
    <div data-testid="product-size-info" className="flex flex-col gap-6">
      <div className="flex items-start gap-4">
        {image ? (
          <div className="w-24 shrink-0 overflow-hidden rounded-md bg-muted">
            <Media image={image} ratio="1/1" fit="contain" sizes="96px" />
          </div>
        ) : null}
        <div className="min-w-0 space-y-1">
          <p className="text-body font-semibold">{product.title}</p>
          {product.subtitle ? (
            <p className="text-body-sm text-muted-foreground">
              {product.subtitle}
            </p>
          ) : null}
        </div>
      </div>

      <section className="space-y-2" aria-labelledby="size-info-sizes">
        <h3 id="size-info-sizes" className="text-h4">
          {labels.sizes}
        </h3>
        <ul data-testid="product-sizes" className="flex flex-wrap gap-2">
          {product.sizes.map(size => (
            <li key={size.id}>
              <Badge variant="outline">{size.label}</Badge>
            </li>
          ))}
        </ul>
      </section>

      {suggestion || fit ? (
        <section
          data-testid="product-size-fit"
          className="space-y-2"
          aria-labelledby="size-info-fit"
        >
          <h3 id="size-info-fit" className="text-h4">
            {labels.fit}
          </h3>
          {suggestion ? (
            <p className="text-body">
              {fill(
                suggestion.confidence === 'high'
                  ? labels.advice.yourSize
                  : labels.advice.trySize,
                { label: suggestion.label }
              )}{' '}
              <span className="text-body-sm text-muted-foreground">
                {fill(labels.advice.basedOn, {
                  count: String(suggestion.evidence),
                  level: suggestion.level,
                })}
              </span>
            </p>
          ) : null}
          {fit ? (
            <p className="text-body-sm text-muted-foreground">
              {fitText} ·{' '}
              {fill(labels.advice.sample, { count: String(fit.sample) })}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
