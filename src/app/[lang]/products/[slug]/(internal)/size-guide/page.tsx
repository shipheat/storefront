import { permanentRedirect } from 'next/navigation'
import {
  canonicalProductHref,
  resolveProductRoute,
  type ProductRouteQuery,
} from '@app/scenes/product/product-route'
import { ProductSizeInfo } from '@app/scenes/product/product-sheet-info/product-size-info'
import { loadSizeGuide } from '@app/scenes/product/size-guide'
import { Container } from '@paakd/design'

/**
 * The size guide on a hard load (the sheet's own page). SF 16 task 10: the
 * product's sizes and SF 13's advice; a product without sizes shows nothing —
 * there is nothing to size, and the product page offers no link here.
 */
export default async function SizeGuidePage(props: {
  params: Promise<{ lang: string; slug: string }>
  searchParams?: Promise<ProductRouteQuery>
}) {
  const { lang, slug } = await props.params
  const product = await resolveProductRoute(lang, slug)
  if (product.redirectNeeded)
    permanentRedirect(
      canonicalProductHref(
        lang,
        product.canonicalSlug,
        await props.searchParams,
        '/size-guide'
      )
    )
  const productId = product.productId
  const guide = await loadSizeGuide(productId, lang)
  if (!guide) return null
  return (
    <Container size="narrow" className="flex flex-col gap-6 py-8">
      <header className="space-y-1">
        <h1 className="text-h2">{guide.title}</h1>
        <p className="text-body text-muted-foreground">{guide.description}</p>
      </header>
      <ProductSizeInfo
        product={guide.product}
        advice={guide.advice}
        labels={guide.labels}
      />
    </Container>
  )
}
