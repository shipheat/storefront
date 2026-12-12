import { permanentRedirect } from 'next/navigation'
import {
  canonicalProductHref,
  resolveProductRoute,
  type ProductRouteQuery,
} from '@app/scenes/product/product-route'
import { ProductSizeInfo } from '@app/scenes/product/product-sheet-info/product-size-info'
import { loadSizeGuide } from '@app/scenes/product/size-guide'
import {
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetWrapper,
} from '@paakd/design'

/**
 * The size guide as a sheet over the product page (SF 16 task 10): one title,
 * the product's sizes and SF 13's advice, in the page's language.
 */
export default async function SizeGuide(props: {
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
    <SheetWrapper>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-h3">{guide.title}</SheetTitle>
          <SheetDescription>{guide.description}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          <ProductSizeInfo
            product={guide.product}
            advice={guide.advice}
            labels={guide.labels}
          />
        </div>
      </SheetContent>
    </SheetWrapper>
  )
}
