import {
  selectedVariant,
  type MediaImage,
  type ProductDetailModel,
} from '@paakd/design'
import type { Metadata } from 'next'
import { productPath } from '@paakd/url-rules'
import i18n from '../../../../i18n.json'

import { toMetadata } from '@app/scenes/pages/seo'

import { PRODUCT_PLACEHOLDER_SRC } from './adapters'

/**
 * product-metadata.ts — the product page's title, description and share tags
 * (B521).
 *
 * The title is the product's own; the locale layout's template adds the shop
 * ("Argan hair oil · Shop"). The description is the product's copy, cut to
 * what a search result shows. The share image is the photo the gallery opens
 * on. A product without a photo shows B502's placeholder in its gallery, and
 * that square is the shop's "no photo", not the product, so a share card gets
 * no image rather than the placeholder.
 *
 * The rest (canonical, `og:locale`, the Twitter card, relative URLs against
 * the request's origin) is `toMetadata`'s, as for every composed page.
 */

/** About what a search result shows of a description. */
const DESCRIPTION_LENGTH = 160

/**
 * The product's copy as one line, cut at a word within `limit` characters,
 * with an ellipsis when cut. `undefined` when there is no copy.
 */
export function toMetaDescription(
  text: string,
  limit = DESCRIPTION_LENGTH
): string | undefined {
  const line = text.replace(/\s+/g, ' ').trim()
  if (!line) return undefined
  if (line.length <= limit) return line
  const cut = line.slice(0, limit - 1)
  const lastSpace = cut.lastIndexOf(' ')
  const words = lastSpace > 0 ? cut.slice(0, lastSpace) : cut
  return `${words.replace(/[\s,.;:—–-]+$/, '')}…`
}

/** The photo the gallery opens on: its hero, else its first. Never the placeholder. */
function shareImage(model: ProductDetailModel): MediaImage | undefined {
  const images = (selectedVariant(model) ?? model.variants[0])?.images ?? []
  const image = images.find(one => one.role === 'hero') ?? images[0]
  return image && image.src !== PRODUCT_PLACEHOLDER_SRC ? image : undefined
}

export interface ProductMetadataInput {
  /** The product as the page shows it (`toProductDetailModel`). */
  model: ProductDetailModel
  /** The authoritative URL resolver's current handle. */
  canonicalSlug: string
  /** `products/v1`'s description, as plain text: the model's is HTML. */
  description: string
  /** The route's locale. */
  locale: string
  /** The request's origin (`requestOrigin`), for the canonical and the image. */
  origin?: string
  /** The shop's name, for `og:site_name`. */
  storeName?: string
}

/** The product route's `Metadata`. */
export function toProductMetadata({
  model,
  canonicalSlug,
  description,
  locale,
  origin,
  storeName,
}: ProductMetadataInput): Metadata {
  const summary =
    toMetaDescription(description) ?? toMetaDescription(model.subtitle ?? '')
  const image = shareImage(model)
  const metadata = toMetadata(undefined, {
    title: model.title,
    ...(summary ? { description: summary } : {}),
    ...(image ? { image } : {}),
    path: productPath(undefined, canonicalSlug),
    locale,
    ...(origin ? { origin } : {}),
  })
  // Product content is served in every storefront locale, unlike translated
  // CMS pages. Without a trusted origin, publish no relative alternates.
  if (origin) {
    metadata.alternates = {
      ...metadata.alternates,
      languages: Object.fromEntries(
        i18n.locales.map(lang => [lang, productPath(lang, canonicalSlug)])
      ),
    }
  }
  return storeName
    ? { ...metadata, openGraph: { ...metadata.openGraph, siteName: storeName } }
    : metadata
}
