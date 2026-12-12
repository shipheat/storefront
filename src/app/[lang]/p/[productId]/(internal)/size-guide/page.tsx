import { permanentRedirect } from 'next/navigation'
import {
  canonicalProductHref,
  resolveProductRoute,
  type ProductRouteQuery,
} from '@app/scenes/product/product-route'

/** Existing guide links resolve directly to the latest product handle. */
export default async function LegacySizeGuide(props: {
  params: Promise<{ lang: string; productId: string }>
  searchParams?: Promise<ProductRouteQuery>
}) {
  const { lang, productId } = await props.params
  const product = await resolveProductRoute(lang, productId, 'legacy')
  permanentRedirect(
    canonicalProductHref(
      lang,
      product.canonicalSlug,
      await props.searchParams,
      '/size-guide'
    )
  )
}
