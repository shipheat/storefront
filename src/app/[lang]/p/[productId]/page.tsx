import { permanentRedirect } from 'next/navigation'
import {
  canonicalProductHref,
  resolveProductRoute,
  type ProductRouteQuery,
} from '@app/scenes/product/product-route'

interface Props {
  params: Promise<{ lang: string; productId: string }>
  searchParams?: Promise<ProductRouteQuery>
}

async function redirectProduct({
  params,
  searchParams,
}: Props): Promise<never> {
  const { lang, productId } = await params
  const product = await resolveProductRoute(lang, productId, 'legacy')
  permanentRedirect(
    canonicalProductHref(lang, product.canonicalSlug, await searchParams)
  )
}

export async function generateMetadata(props: Props) {
  return await redirectProduct(props)
}
export default async function LegacyProductPage(props: Props) {
  return await redirectProduct(props)
}
