import type {
  GetProductResponse,
  ProductResponse,
  ProductResponse_Image,
  ProductResponse_ProductVariant,
  ProductResponse_ProductVariant_Option,
  ProductResponse_Video,
} from '@paakd/api'
import {
  currencyDigits,
  headingId,
  ProductDetailModelSchema,
  ProductTileModelSchema,
  serializeListingQuery,
  type AvailabilityModel,
  type MediaImage,
  type MediaRole,
  type MediaVideo,
  type NavLink,
  type ProductDetailModel,
  type ProductDetailReviews,
  type ProductTileModel,
  type SizeOption,
  type SpecGroup,
  type SwatchModel,
  type UnitOfMeasure,
  type VariantModel,
} from '@paakd/design'
import { productHref } from '../../lib/product-href'
import { searchHref } from '../search/search-href'
// SF 2 — the currency is the shopper's: the route resolves the cart context
// and passes its currency down. `DEFAULT_CURRENCY` ("the fake store quotes in
// US dollars") and the fake-store tile went with the fake store.

/**
 * A loaded product, as the "recently viewed" rail's tile (DS 11, task 04) —
 * and every listing's, through `scenes/pages/resolver.ts`. The first variant
 * stands in for price and image — the same choice the buy box makes before a
 * shopper selects one. Availability is the product's (SF 22, W28): sold out
 * only when every variant is, else the first variant that can still be bought
 * speaks for it, so one sold-out size does not mark the whole product.
 */
export function toRecentlyViewedTile(
  model: ProductDetailModel,
  locale?: string
): ProductTileModel | null {
  const variant = model.variants[0]
  if (!variant) return null
  const open = model.variants.find(
    candidate => candidate.availability.status !== 'sold_out'
  )
  // B605: a priced variant speaks for the price; only a product with none
  // shows "Price not available".
  const priced =
    model.variants.find(candidate => !candidate.price.unavailable) ?? variant
  return ProductTileModelSchema.parse({
    id: model.id,
    href: productHref(locale, model.id, undefined, model.slug),
    title: model.title,
    images: variant.images,
    price: priced.price,
    badges: model.badges,
    availability: (open ?? variant).availability,
  })
}

/**
 * toMinorUnits is the ONLY place a `products/v1` price becomes money the
 * design system can render. The service quotes amounts in major units as a
 * float ("1234.56"); every price model downstream is an integer of minor
 * units, so nothing below this line ever multiplies or rounds money again.
 *
 * The digit count comes from the currency, so a zero-decimal currency (JPY)
 * keeps its amount as it stands and a three-decimal one (KWD) gains three.
 * `Math.round` is here to undo binary float error (`1234.56 * 100` is
 * `123455.999…`), not to round money: the input has no more precision than
 * the currency allows.
 */
export function toMinorUnits(amount: number, currency: string): number {
  if (!Number.isFinite(amount)) return 0
  return Math.round(amount * 10 ** currencyDigits(currency))
}

/** The image dimensions `products/v1` does not report, as an aspect. */
const IMAGE_WIDTH = 1200
const IMAGE_HEIGHT = 1500

/**
 * B502: what a product with no image shows: the storefront's grey "no photo"
 * square (`public/images/placeholder.svg`, 1200 × 1200). The cart, the
 * wishlist and the order pages already draw it for a line with no thumbnail.
 * A product without a photo is still for sale, so this gives its gallery and
 * its tiles something to lay out. Exported so a reader can tell the
 * placeholder from a real photo, for example to leave it out of a page's
 * share image.
 */
export const PRODUCT_PLACEHOLDER_SRC = '/images/placeholder.svg'

const placeholderImage = (alt: string): MediaImage => ({
  src: PRODUCT_PLACEHOLDER_SRC,
  alt,
  width: 1200,
  height: 1200,
})

/** How an option is spelled across catalogues, in the order we test it. */
const SWATCH_TITLES = /colou?r|finish|shade/i
const SIZE_TITLES = /size|length|width|fit/i

const DEFAULT_ANCHOR_LABELS = {
  overview: 'Overview',
  specs: 'Specs',
  reviews: 'Reviews',
  accessories: 'Goes well with',
  delivery: 'Delivery',
} as const

export interface ProductDetailAdapterOptions {
  /** SF 7 task 5: the loyalty rate, when the shopper is signed in. */
  loyalty?: { pointsPerMinorUnit: number }
  /**
   * The currency to price in — the shopper's, from the cart context. Without
   * it a variant is priced in the currency its own price is quoted in, and a
   * variant with no price at all is left out.
   */
  currency?: string
  /**
   * B605: the currency a variant the shop set no price for is named in when
   * `currency` is not given — a listing tile's, which prices each variant in
   * its own currency. Such a variant shows "Price not available"; without a
   * currency to name it is left out, as before.
   */
  unpricedCurrency?: string
  /** The "goes well with" rail under the page; the scene maps these itself. */
  accessories?: ProductTileModel[]
  /**
   * Reviews, when the scene has a source for them. `products/v1` reports only
   * the aggregate (`rating_avg`, `review_count`), so the summary is filled
   * from the product and the items come from here or not at all.
   */
  reviews?: Pick<ProductDetailReviews, 'items' | 'canWrite'> &
    // SF 2: the first page's matching total and photo / verified counts, from
    // `listProductReviews` (Baymard P8, P9).
    Partial<Pick<ProductDetailReviews, 'total' | 'counts'>>
  /** Overrides the delivery copy; there is no field for it on the product. */
  delivery?: ProductDetailModel['delivery']
  /** The navigation's words; B231 passes the page language's. */
  anchorLabels?: Partial<Record<keyof typeof DEFAULT_ANCHOR_LABELS, string>>
  /**
   * SF 16 task 8: the variant the link named (`?variant=`, from a cart or an
   * order line). The page opens on its colour and size; one the product does
   * not sell is ignored.
   */
  variantId?: string
}

/** `<p>`-wrapped, entity-escaped copy: `ProductDetail` renders it as HTML. */
function toDescriptionHtml(text: string): string {
  const escape = (value: string) =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  return text
    .split(/\n{2,}/)
    .map(paragraph => paragraph.trim())
    .filter(paragraph => paragraph.length > 0)
    .map(paragraph => `<p>${escape(paragraph)}</p>`)
    .join('')
}

/**
 * `products/v1`'s `ProductImageRole` values (Phase 71) → the design system's.
 * Keyed by number so this module takes only types from `@paakd/api`; the spec
 * checks the keys against the generated enum. 0 (unspecified) is no role.
 */
const IMAGE_ROLES: Record<number, MediaRole> = {
  1: 'hero',
  2: 'in_scale',
  3: 'on_model',
  4: 'detail',
  5: 'lifestyle',
}

/**
 * SF 6 — `products/v1`'s `ProductKind` values (Phase 43) → the design
 * system's. Keyed by number like the tables around it; the spec maps every
 * generated enum value through it. 0 (unspecified) and 1 (physical) are
 * absent: the proto says unspecified means physical, and physical is
 * `standard`.
 */
const KINDS: Record<number, ProductDetailModel['kind']> = {
  2: 'digital',
  3: 'gift_card',
  4: 'service',
}

/**
 * SF 6 task 4 — a gift card's amounts are its variants' prices: Phase 43
 * issues a card worth the line's unit price, and `AddLineItem` carries no
 * amount of its own, so there is no open amount to offer
 * (`evidence/04-denominations.txt`). One button per distinct price in the
 * first variant's currency, smallest first. `GiftCardProductForm` always shows
 * an "other amount" field as well; its range is the denominations', and an
 * amount that is none of them is refused by the add (`buy-box/gift-card.tsx`).
 * The day it is sent can always be chosen (`SetLineItemGiftRecipient`'s
 * `deliver_at`).
 */
function giftCardOptions(
  variants: VariantModel[]
): ProductDetailModel['giftCard'] {
  const currency = variants[0]?.price.currency
  if (!currency) return undefined
  const presetsMinor = variants
    .filter(variant => variant.price.currency === currency)
    .map(variant => variant.price.amountMinor)
    .filter((amount, at, all) => amount > 0 && all.indexOf(amount) === at)
    .sort((a, b) => a - b)
  if (presetsMinor.length === 0) return undefined
  return {
    presetsMinor,
    minMinor: presetsMinor[0]!,
    maxMinor: presetsMinor[presetsMinor.length - 1]!,
    currency,
    deliverySchedulable: true,
  }
}

/** `products/v1`'s `UnitOfMeasure` values (Phase 71) → the design system's. */
const UNITS: Record<number, UnitOfMeasure> = {
  1: 'mg',
  2: 'g',
  3: 'kg',
  4: 'oz',
  5: 'lb',
  6: 'ml',
  7: 'cl',
  8: 'l',
  9: 'fl_oz',
  10: 'cm',
  11: 'm',
  12: 'm2',
  13: 'ct',
}

function toMediaImage(image: ProductResponse_Image, alt: string): MediaImage {
  const size = (key: 'width' | 'height', fallback: number) => {
    const value = Number(image.metadata[key])
    return Number.isFinite(value) && value > 0 ? Math.round(value) : fallback
  }
  const described = image.metadata.alt
  const role = IMAGE_ROLES[image.role]
  return {
    src: image.url,
    alt: described ? described : alt,
    width: size('width', IMAGE_WIDTH),
    height: size('height', IMAGE_HEIGHT),
    // DS 17: what the shot shows, so the gallery can lead with the hero and
    // name the rest (Baymard P4).
    ...(role ? { role } : {}),
  }
}

const byRank = (a: ProductResponse_Image, b: ProductResponse_Image) =>
  a.rank - b.rank

/** A MIME type every current browser plays in `<video>`. */
const PLAYABLE_VIDEO = /^video\/(mp4|webm)(;|$)/

/**
 * Phase 76: the product's films for the gallery (Baymard P5). A film with no
 * poster of its own shows `fallbackPoster` (the product's hero, else its first
 * image); one with nothing to show before it plays, or in a format a browser
 * may not play, is left out rather than rendered broken.
 */
function toMediaVideos(
  videos: ProductResponse_Video[],
  productTitle: string,
  fallbackPoster: MediaImage | undefined
): MediaVideo[] {
  return [...videos]
    .sort((a, b) => a.rank - b.rank)
    .flatMap(video => {
      if (!video.url || !PLAYABLE_VIDEO.test(video.mimeType)) return []
      const title = video.title || productTitle
      const poster: MediaImage | undefined = video.posterUrl
        ? {
            src: video.posterUrl,
            alt: title,
            width: IMAGE_WIDTH,
            height: IMAGE_HEIGHT,
          }
        : fallbackPoster
      if (!poster) return []
      return [
        {
          id: video.id,
          title,
          poster,
          sources: [{ src: video.url, type: video.mimeType }],
          ...(video.durationSeconds
            ? { durationSeconds: video.durationSeconds }
            : {}),
          captions: video.captions.map(track => ({
            src: track.url,
            srcLang: track.language,
            label: track.label,
            ...(track.isDefault ? { default: true } : {}),
          })),
        },
      ]
    })
}

/** Which selector an option belongs to, from the name the catalogue gave it. */
function optionKind(
  option: ProductResponse_ProductVariant_Option
): 'swatch' | 'size' | undefined {
  const title = option.option?.title ?? ''
  if (SWATCH_TITLES.test(title)) return 'swatch'
  if (SIZE_TITLES.test(title)) return 'size'
  return undefined
}

/**
 * Ids are derived from the value, not from the row id, because a swatch is
 * one choice across every variant that offers it — the same "Black" has a
 * different `ProductVariant.Option.id` on each variant.
 */
const optionId = (kind: 'swatch' | 'size', value: string) =>
  `${kind}-${headingId(value)}`

function variantSwatch(
  variant: ProductResponse_ProductVariant
): SwatchModel | undefined {
  const option = variant.options.find(o => optionKind(o) === 'swatch')
  if (!option) return undefined
  return {
    id: optionId('swatch', option.value),
    name: option.value,
    // `products/v1` publishes no colour for an option value, so the dot is
    // drawn from the variant's own shot; without one it falls back to a
    // labelled swatch with no image.
    ...(variant.thumbnail
      ? {
          image: {
            src: variant.thumbnail,
            alt: option.value,
            width: IMAGE_WIDTH,
            height: IMAGE_HEIGHT,
          },
        }
      : {}),
    available: true,
  }
}

function variantSize(
  variant: ProductResponse_ProductVariant
): SizeOption | undefined {
  const option = variant.options.find(o => optionKind(o) === 'size')
  if (!option) return undefined
  return {
    id: optionId('size', option.value),
    label: option.value,
    available: true,
  }
}

/**
 * The price per reference quantity (Baymard P7, Phase 71): the server's
 * `unit_amount` on the same price the page shows, quoted per the variant's
 * `unit_pricing` base. Absent without either — no unit price is invented.
 */
function unitPrice(
  variant: ProductResponse_ProductVariant,
  unitAmount: number | undefined,
  code: string
): VariantModel['price']['perUnit'] {
  const pricing = variant.unitPricing
  const baseUnit = pricing ? UNITS[pricing.baseUnit] : undefined
  if (!pricing || !baseUnit || pricing.baseValue < 1) return undefined
  if (unitAmount === undefined || unitAmount < 0) return undefined
  return {
    amountMinor: toMinorUnits(unitAmount, code),
    baseValue: pricing.baseValue,
    baseUnit,
  }
}

/** A three-letter code, or undefined when there is none to use. */
function currencyCode(
  ...candidates: (string | undefined)[]
): string | undefined {
  const code = candidates.find(candidate => candidate && candidate.trim())
  return code ? code.trim().toUpperCase().slice(0, 3) : undefined
}

/**
 * What a variant costs. The calculated price wins when the service worked one
 * out (it is the one that honours price lists and the customer's region);
 * otherwise the first price in the requested currency stands in. The unit
 * price comes from whichever of the two is shown.
 *
 * SF 2: undefined when no currency can be named at all — the variant carries
 * no price and the caller asked for none. It used to be priced in US dollars
 * ("the fake store's currency"), which is a price nobody set.
 */
function variantPrice(
  variant: ProductResponse_ProductVariant,
  currency: string | undefined,
  unpricedCurrency?: string
): VariantModel['price'] | undefined {
  const calculated = variant.calculatedPrice
  const calculatedCode =
    calculated && calculated.calculatedAmount > 0
      ? currencyCode(calculated.currencyCode, currency)
      : undefined
  if (calculated && calculatedCode) {
    const amountMinor = toMinorUnits(
      calculated.calculatedAmount,
      calculatedCode
    )
    // B640: the merchant's compare-at ("was") price when one is set, else a
    // price list's original price, as before. Either shows only when it is
    // above the price.
    const compareAtMinor = toMinorUnits(
      calculated.compareAtAmountDecimal
        ? Number(calculated.compareAtAmountDecimal)
        : calculated.originalAmount,
      calculatedCode
    )
    const perUnit = unitPrice(variant, calculated.unitAmount, calculatedCode)
    return {
      amountMinor,
      currency: calculatedCode,
      ...(compareAtMinor > amountMinor ? { compareAtMinor } : {}),
      ...(perUnit ? { perUnit } : {}),
      // SF 21 (W27): Phase 121 answers whether the shop's prices include tax
      // for this region. Only a yes is passed on: the server's no is also its
      // answer for a shop that never set a price preference
      // (`pricesIncludeTax`), and "excluding tax" is not ours to claim for it.
      ...(calculated.isCalculatedPriceTaxInclusive === true
        ? { includesTax: true }
        : {}),
    }
  }

  const wanted = currency?.toUpperCase()
  const price =
    variant.prices.find(p => p.currencyCode.toUpperCase() === wanted) ??
    variant.prices[0]
  // B605: no price at all. It used to be priced at 0 in the shopper's
  // currency (SF 2's D9), which showed "0.00" and an add the cart refused. It
  // is now unavailable: the page and the tiles say "Price not available" and
  // nothing adds it to the cart.
  if (!price) {
    const named = currencyCode(wanted, unpricedCurrency)
    return named
      ? { amountMinor: 0, currency: named, unavailable: true }
      : undefined
  }
  const code = currencyCode(price.currencyCode, wanted)
  if (!code) return undefined
  const perUnit = unitPrice(variant, price.unitAmount, code)
  const amountMinor = toMinorUnits(price.amount, code)
  // B640: the price's compare-at ("was") amount, when it is above the price.
  const compareAtMinor = price.compareAtAmountDecimal
    ? toMinorUnits(Number(price.compareAtAmountDecimal), code)
    : 0
  return {
    amountMinor,
    ...(compareAtMinor > amountMinor ? { compareAtMinor } : {}),
    currency: code,
    ...(perUnit ? { perUnit } : {}),
  }
}

/**
 * `products/v1`'s `VariantStock.OUT_OF_STOCK` (SF 22, W28). A number like the
 * tables above, so this module takes only types from `@paakd/api`; the spec
 * checks it against the generated enum.
 */
const OUT_OF_STOCK = 3

/**
 * A variant's availability (SF 22, W28). One that allows backorders is a
 * pre-order whatever its stock; one the answer says is out of stock is sold
 * out; anything else — in stock, not managed, or an answer from a server that
 * predates the field — is in stock, as before.
 */
function variantAvailability(
  variant: ProductResponse_ProductVariant
): AvailabilityModel {
  if (variant.allowBackorder) return { status: 'preorder' }
  if (variant.stock === OUT_OF_STOCK) return { status: 'sold_out' }
  // B731: "Only 3 left" when the shop's threshold says the count is low; the
  // answer leaves it 0 (or out, from an older server) otherwise.
  const left = Number(variant.lowStockRemaining ?? 0)
  return left > 0
    ? { status: 'low_stock', count: left }
    : { status: 'in_stock' }
}

/** The physical facts the catalogue does carry, as a spec group. */
function physicalSpecs(product: ProductResponse): SpecGroup[] {
  const rows = [
    { label: 'Weight', value: product.weight, unit: 'g' },
    { label: 'Length', value: product.length, unit: 'mm' },
    { label: 'Width', value: product.width, unit: 'mm' },
    { label: 'Height', value: product.height, unit: 'mm' },
  ]
    .filter(row => row.value > 0)
    .map(row => ({ label: row.label, value: `${row.value} ${row.unit}` }))

  if (product.originCountry)
    rows.push({ label: 'Country of origin', value: product.originCountry })

  const metadata = Object.entries(product.metadata)
    .filter(([, value]) => value.length > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => ({ label: key, value }))

  return [
    ...(rows.length > 0 ? [{ title: 'Dimensions', rows }] : []),
    ...(metadata.length > 0 ? [{ title: 'Details', rows: metadata }] : []),
  ]
}

/** The category trail, deepest last, each link under the shopper's locale. */
/** The product's first live category by rank: its trail and its listing. */
const primaryCategory = (product: ProductResponse) =>
  product.categories
    .filter(c => c.isActive && !c.isInternal)
    .sort((a, b) => a.rank - b.rank)[0]

function breadcrumbs(product: ProductResponse, locale: string): NavLink[] {
  const category = primaryCategory(product)
  return [
    ...(category
      ? [
          {
            label: category.name,
            // SF 16 task 8: categories are served at `/c/<handle>`, the slug.
            href: `/${locale}/c/${encodeURIComponent(category.slug)}`,
          },
        ]
      : []),
    {
      label: product.title,
      href: productHref(locale, product.id, undefined, product.slug),
    },
  ]
}

/**
 * The product's tags (SF 23, W38), each linking to the products that share
 * it: its category's listing filtered by the tag (`?f[tags]=`, which the
 * listing applies through the search index), or — in no live category — a
 * search for it. Blank and repeated tags are left out.
 */
export function toProductTags(
  response: GetProductResponse,
  locale: string
): NavLink[] {
  const product = response.product
  if (!product) return []
  const category = primaryCategory(product)
  const values = product.tags
    .map(tag => tag.value.trim())
    .filter((value, i, all) => value !== '' && all.indexOf(value) === i)
  return values.map(value => ({
    label: value,
    href: category
      ? `/${locale}/c/${encodeURIComponent(category.slug)}?${serializeListingQuery(
          { filters: { tags: [value] } }
        )}`
      : searchHref(locale, value),
  }))
}

/**
 * toProductDetailModel is the seam between `products/v1` and the design
 * system: the product page mounts `ProductDetail` with whatever comes out of
 * here and maps nothing itself. Returns `null` when the response carries no
 * product, or no variant to show (none priced and no currency to name an
 * unpriced one in, B605), which is the page's `notFound()`.
 * A product with no image is not `null` (B502): it shows the placeholder.
 *
 * `locale` only prefixes the links this builds — the model carries no
 * formatted money or dates, so nothing here depends on the shopper's format.
 */
export function toProductDetailModel(
  response: GetProductResponse,
  locale: string,
  options: ProductDetailAdapterOptions = {}
): ProductDetailModel | null {
  const product = response.product
  if (!product || product.variants.length === 0) return null

  const productImages = [...product.images]
    .sort(byRank)
    .map(image => toMediaImage(image, product.title))
  // A variant without images of its own shows the product's, then its
  // thumbnail, then the placeholder (B502). Every block that draws a product
  // (the gallery, a tile, a model card) needs at least one image, and a
  // product without a photo is still for sale. SF 27 left such a variant
  // out, which made the whole product "can't find".
  const fallbackImages: MediaImage[] =
    productImages.length > 0
      ? productImages
      : product.thumbnail
        ? [
            {
              src: product.thumbnail,
              alt: product.title,
              width: IMAGE_WIDTH,
              height: IMAGE_HEIGHT,
            },
          ]
        : [placeholderImage(product.title)]

  const videos = toMediaVideos(
    product.videos,
    product.title,
    productImages.find(image => image.role === 'hero') ?? productImages[0]
  )

  // A variant with no price shows as unavailable (B605) when a currency can be
  // named for it; otherwise it is left out.
  const variants: VariantModel[] = product.variants.flatMap(variant => {
    const price = variantPrice(
      variant,
      options.currency,
      options.unpricedCurrency
    )
    if (!price) return []
    const images = [...variant.images].sort(byRank)
    const resolvedImages =
      images.length > 0
        ? images.map(image => toMediaImage(image, variant.title))
        : fallbackImages
    const swatch = variantSwatch(variant)
    const size = variantSize(variant)
    return {
      id: variant.id,
      ...(variant.sku ? { sku: variant.sku } : {}),
      title: variant.title || product.title,
      ...(swatch ? { swatch } : {}),
      ...(size ? { size } : {}),
      price,
      availability: variantAvailability(variant),
      images: resolvedImages,
      configurable: false,
    }
  })
  if (variants.length === 0) return null

  // One entry per distinct value, in the order the variants introduce them,
  // so the selectors read the way the catalogue is ordered.
  const distinct = <T extends { id: string }>(items: (T | undefined)[]): T[] =>
    items.reduce<T[]>((kept, item) => {
      if (!item || kept.some(seen => seen.id === item.id)) return kept
      kept.push(item)
      return kept
    }, [])

  const swatches: SwatchModel[] = distinct(
    variants.map(variant => variant.swatch)
  )
  const sizes: SizeOption[] = distinct(variants.map(variant => variant.size))

  const firstSwatch = variants[0]?.swatch
  const named = options.variantId
    ? variants.find(variant => variant.id === options.variantId)
    : undefined
  const onlySize = sizes.length === 1 ? sizes[0] : undefined
  const specGroups = physicalSpecs(product)
  const accessories = options.accessories ?? []
  const rating =
    product.reviewCount > 0
      ? {
          value: Math.min(5, Math.max(0, product.ratingAvg)),
          count: product.reviewCount,
        }
      : undefined
  const reviewSummary =
    rating ?? (options.reviews ? { value: 0, count: 0 } : undefined)

  const kind = KINDS[product.kind] ?? 'standard'
  const giftCard = kind === 'gift_card' ? giftCardOptions(variants) : undefined
  const anchorLabels = { ...DEFAULT_ANCHOR_LABELS, ...options.anchorLabels }
  const anchors = [
    { id: 'overview', label: anchorLabels.overview },
    ...(specGroups.length > 0
      ? [{ id: 'specs', label: anchorLabels.specs }]
      : []),
    ...(reviewSummary ? [{ id: 'reviews', label: anchorLabels.reviews }] : []),
    ...(accessories.length > 0
      ? [{ id: 'accessories', label: anchorLabels.accessories }]
      : []),
    // SF 6: only a shipped product has a delivery to jump to.
    ...(kind === 'standard'
      ? [{ id: 'delivery', label: anchorLabels.delivery }]
      : []),
  ]

  // `parse` fills every default the model declares and refuses a shape the
  // blocks could not render, so a bad response fails here and not in a page.
  return ProductDetailModelSchema.parse({
    id: product.id,
    ...(product.slug ? { slug: product.slug } : {}),
    title: product.title,
    ...(product.subtitle ? { subtitle: product.subtitle } : {}),
    // SF 6: what the product is decides how the scene sells it
    // (`product-scene.tsx`'s buy box switch).
    kind,
    breadcrumbs: breadcrumbs(product, locale),
    ...(rating ? { rating } : {}),
    ...(videos.length > 0 ? { videos } : {}),
    description: toDescriptionHtml(product.description),
    swatches,
    sizes,
    variants,
    // The first variant's colour is the one the gallery is already showing.
    // Size is left to the shopper unless there is only one to have — or the
    // link named a variant (SF 16 task 8), which opens on its own.
    selected: named
      ? {
          ...(named.swatch ? { swatchId: named.swatch.id } : {}),
          ...(named.size ? { sizeId: named.size.id } : {}),
        }
      : {
          ...(firstSwatch ? { swatchId: firstSwatch.id } : {}),
          ...(onlySize ? { sizeId: onlySize.id } : {}),
        },
    specGroups,
    ...(reviewSummary
      ? {
          reviews: {
            summary: reviewSummary,
            items: options.reviews?.items ?? [],
            ...(options.reviews?.canWrite !== undefined
              ? { canWrite: options.reviews.canWrite }
              : {}),
            ...(options.reviews?.total !== undefined
              ? { total: options.reviews.total }
              : {}),
            ...(options.reviews?.counts
              ? { counts: options.reviews.counts }
              : {}),
          },
        }
      : {}),
    ...(accessories.length > 0 ? { accessories } : {}),
    ...(options.loyalty && options.loyalty.pointsPerMinorUnit > 0
      ? { loyalty: options.loyalty }
      : {}),
    // SF 6 task 4: `GiftCardProductForm`'s amounts, which the buy box shows
    // instead of the cart row.
    ...(giftCard ? { giftCard } : {}),
    // B589: nothing the shop did not say. This was "Free standard delivery on
    // orders over $50." and "30 days to change your mind." on every shop, in
    // English and dollars. The scene fills the delivery line from the shop's
    // own free-delivery threshold (the product page's quote); the returns
    // line has no source (`fix-b589-…/DEVIATIONS.md`). An empty line is one
    // `DeliveryReturns` leaves out.
    delivery: options.delivery ?? { shipping: '', returns: '' },
    anchors,
  })
}
