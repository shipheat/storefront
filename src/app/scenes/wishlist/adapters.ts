import { productHref } from '../../lib/product-href'
import type { GetProductResponse } from '@paakd/api'
import type { WishlistEntry } from '@paakd/actions'
import { toSchemaUuid } from '@paakd/actions/schema-id'
import {
  ProductTileModelSchema,
  type ProductTileModel,
  type VariantModel,
  type WishlistItemModel,
  type WishlistModel,
} from '@paakd/design'
import { toProductDetailModel } from '../product/adapters'

/**
 * adapters.ts — `listWishlist()`'s answer as the design system's
 * `WishlistModel` (DS 15). Products are drawn with the product page's own
 * adapter (DEVIATIONS.md D2), so a saved tile says what the product page says.
 */

/** A 1:1 grey square, for a variant with no image of its own. */
const PLACEHOLDER = {
  src: '/images/placeholder.svg',
  alt: '',
  width: 600,
  height: 800,
}

/**
 * One id, however an older response spelled it: UUID, bare ULID or JSON ID.
 */
const comparable = (id: string): string => {
  try {
    return toSchemaUuid(id)
  } catch {
    return id.toLowerCase()
  }
}

/** "M · Ember": what the shopper chose, in the order the buy box asks. */
const labelFor = (variant: VariantModel): string | undefined => {
  const parts = [variant.size?.label, variant.swatch?.name].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : undefined
}

/**
 * The tile for one saved product, or undefined when it cannot be drawn. A
 * product the mapper or the schema refuses shows as "No longer available":
 * one bad product must not take the whole wishlist — or the cart — down.
 */
function toTile(
  response: GetProductResponse,
  variantId: string | undefined,
  lang: string
): { tile: ProductTileModel; label?: string } | undefined {
  try {
    return drawTile(response, variantId, lang)
  } catch {
    return undefined
  }
}

function drawTile(
  response: GetProductResponse,
  variantId: string | undefined,
  lang: string
): { tile: ProductTileModel; label?: string } | undefined {
  const model = toProductDetailModel(response, lang)
  if (!model) return undefined
  const saved = variantId
    ? model.variants.find(
        variant => comparable(variant.id) === comparable(variantId)
      )
    : undefined
  const variant = saved ?? model.variants[0]
  if (!variant) return undefined

  const tile = ProductTileModelSchema.parse({
    id: model.id,
    href: productHref(lang, model.id, saved?.id, model.slug),
    title: model.title,
    images:
      variant.images.length > 0
        ? variant.images
        : [{ ...PLACEHOLDER, alt: model.title }],
    price: variant.price,
    badges: model.badges,
    availability: variant.availability,
  })
  const label = saved ? labelFor(saved) : undefined
  return { tile, ...(label ? { label } : {}) }
}

export function toWishlistModel(
  list: {
    anonymous: boolean
    items: WishlistEntry[]
    products: Record<string, GetProductResponse>
  },
  lang: string
): WishlistModel {
  return {
    anonymous: list.anonymous,
    items: list.items.map((entry): WishlistItemModel => {
      const response = list.products[entry.productId]
      const drawn = response
        ? toTile(response, entry.variantId, lang)
        : undefined
      return {
        id: entry.id,
        productId: entry.productId,
        ...(entry.variantId ? { variantId: entry.variantId } : {}),
        ...(drawn ? { product: drawn.tile } : {}),
        ...(drawn?.label ? { variantLabel: drawn.label } : {}),
        ...(entry.note ? { note: entry.note } : {}),
        savedAt: entry.savedAt,
      }
    }),
  }
}

/**
 * Whether `productId` is on the list — the product page's heart starts from
 * it. Older lists may carry bare ULIDs or UUIDs; pages use `prd_…`.
 */
export function isProductSaved(
  list: { items: Pick<WishlistEntry, 'productId'>[] },
  productId: string
): boolean {
  const wanted = comparable(productId)
  return list.items.some(item => comparable(item.productId) === wanted)
}
