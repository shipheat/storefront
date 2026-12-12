import type { ProductDetailModel, SizeAdviceModel } from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { loadProductModel, loadSizeAdvice } from './load-product'
import { sizeAdviceLabels } from './product-page-labels'
import type { ProductSizeInfoLabels } from './product-sheet-info/product-size-info'
import { toSizeAdviceModel } from './size-advice'

export interface SizeGuide {
  product: ProductDetailModel
  advice: SizeAdviceModel | null
  labels: ProductSizeInfoLabels
  title: string
  description: string
}

/**
 * What the size guide (sheet and page) shows, SF 16 task 10: the product's
 * sizes and SF 13's advice for it — the only sizing facts the shop holds. A
 * product without sizes has no guide (null), and the product page then offers
 * no link to one. Both reads are `cache()`d, so the product page and an
 * intercepted sheet in one request read each once.
 */
export async function loadSizeGuide(
  productId: string,
  lang: string
): Promise<SizeGuide | null> {
  const product = await loadProductModel(productId, lang)
  if (!product || product.sizes.length === 0) return null
  const advice = toSizeAdviceModel(
    await loadSizeAdvice(productId, product),
    product
  )
  const { t } = createTranslation('common')
  const guide = (key: string) => t(`productPage.sizeGuide.${key}`)
  return {
    product,
    advice,
    labels: {
      sizes: guide('sizes'),
      fit: guide('fit'),
      advice: sizeAdviceLabels(t),
    },
    title: guide('title'),
    description: guide('description').replace('{title}', product.title),
  }
}
