import { productHref } from '../../lib/product-href'
import { listCategoryProducts, type CartContextResult } from '@paakd/actions'
import type { ProductResponse } from '@paakd/api'
import {
  ModelCardModelSchema,
  selectedVariant,
  type ModelCardModel,
  type ProductDetailModel,
} from '@paakd/design'
import { toProductDetailModel } from './adapters'
import { loadProducts } from './load-product'

/**
 * family.ts — the product's family, for the product page's model selector
 * (SF Phase 9, task 4; `evidence/04-family.txt`).
 *
 * A family is a `products/v1` category marked `family` in its metadata, and
 * its models are the category's products — the Phase 21 relation. The
 * product page already holds the product's categories (`GetProduct`), so a
 * product in no family costs no call at all; one in a family lists the
 * category (`ListCategoryProducts`) and reads the other models priced in the
 * shopper's context (`GetProduct` each, through the same batch the page's
 * other product reads use).
 *
 * Nothing here throws: a family that cannot be read renders nothing, like a
 * product in none.
 */

/** The category metadata key that makes a category a family. */
export const FAMILY_METADATA_KEY = 'family'

/** At most this many other models are shown (the selector's grid is four
 * wide, so two rows). */
export const FAMILY_MODEL_LIMIT = 8

export interface ProductFamilyLoad {
  /** The family's name — its category's. */
  title: string
  /** The family's other models, in the category's order. */
  models: ModelCardModel[]
}

const isFamilyMark = (value: string | undefined): boolean => {
  const mark = value?.trim().toLowerCase() ?? ''
  return mark !== '' && mark !== 'false' && mark !== '0' && mark !== 'no'
}

/** The product's family category: an active one marked `family`, the
 * lowest-ranked when there are several. */
export function familyCategory(
  product: ProductResponse
): ProductResponse['categories'][number] | undefined {
  return product.categories
    .filter(
      category =>
        category.isActive &&
        isFamilyMark(category.metadata?.[FAMILY_METADATA_KEY])
    )
    .sort((a, b) => a.rank - b.rank)[0]
}

/** One model of the family as `ModelSelector`'s card; `null` for a model
 * with nothing to show it by (no image). */
export function toModelCard(
  model: ProductDetailModel,
  locale: string
): ModelCardModel | null {
  const variant = selectedVariant(model) ?? model.variants[0]
  const image = variant?.images[0]
  if (!variant || !image) return null
  const parsed = ModelCardModelSchema.safeParse({
    id: model.id,
    href: productHref(locale, model.id, undefined, model.slug),
    title: model.title,
    tagline: model.subtitle ?? '',
    price: variant.price,
    highlights: model.keySpecs.slice(0, 2),
    image,
    badges: model.badges,
  })
  return parsed.success ? parsed.data : null
}

export async function loadProductFamily(
  product: ProductResponse,
  context: CartContextResult,
  locale: string
): Promise<ProductFamilyLoad | undefined> {
  const category = familyCategory(product)
  if (!category) return undefined
  try {
    const listed = await listCategoryProducts({
      categoryId: category.id,
      // One more than shown: the product itself is usually among them.
      limit: FAMILY_MODEL_LIMIT + 1,
    })
    if (listed.status !== 'success') return undefined
    const ids = listed.value.items
      .map(item => item.id)
      .filter(id => id !== product.id)
      .slice(0, FAMILY_MODEL_LIMIT)
    if (ids.length === 0) return undefined

    const currency = context.ok ? context.value.currencyCode : undefined
    const models = (await loadProducts(ids, context))
      .map(response =>
        toProductDetailModel(response, locale, currency ? { currency } : {})
      )
      .filter((model): model is ProductDetailModel => model !== null)
      .map(model => toModelCard(model, locale))
      .filter((card): card is ModelCardModel => card !== null)
    return models.length > 0 ? { title: category.name, models } : undefined
  } catch {
    return undefined
  }
}
