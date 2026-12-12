import { permanentRedirect } from 'next/navigation'
import ProductPage, {
  generateProductMetadata,
} from '@app/scenes/product/product-page'
import {
  canonicalProductHref,
  resolveProductRoute,
  type ProductRouteQuery,
} from '@app/scenes/product/product-route'

interface Props {
  params: Promise<{ lang: string; slug: string }>
  searchParams?: Promise<ProductRouteQuery>
}

async function identity({ params, searchParams }: Props) {
  const { lang, slug } = await params
  const product = await resolveProductRoute(lang, slug)
  if (product.redirectNeeded)
    permanentRedirect(
      canonicalProductHref(lang, product.canonicalSlug, await searchParams)
    )
  return {
    lang,
    productId: product.productId,
    canonicalSlug: product.canonicalSlug,
  }
}

export async function generateMetadata(props: Props) {
  return await generateProductMetadata(await identity(props))
}

export default async function CanonicalProductPage(props: Props) {
  return await ProductPage({
    ...(await identity(props)),
    searchParams: props.searchParams,
  })
}
