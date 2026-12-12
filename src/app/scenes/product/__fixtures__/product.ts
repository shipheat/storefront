import {
  ProductImageRole,
  ProductKind,
  ProductStatus,
  VariantStock,
  type GetProductResponse,
  type ProductResponse,
  type ProductResponse_Image,
  type ProductResponse_ProductVariant,
  type ProductResponse_ProductVariant_Option,
} from '@paakd/api'

/**
 * __fixtures__/product.ts — a `GetProductResponse` for specs.
 *
 * It was the product page's data source until SF Phase 2 put the page on
 * `products/v1` (`../load-product.ts`); it stays in the response's own shape
 * so the adapter's specs map exactly what the service answers with. No
 * production module imports it.
 */

/**
 * `@bufbuild/protobuf` is a dependency of `@paakd/api`, not of this app, so
 * its `create()` helper types here but does not bundle. Message literals carry
 * their own `$typeName`, as the generated service messages do.
 */
const image = (
  id: string,
  url: string,
  rank: number,
  alt: string,
  role: ProductImageRole = ProductImageRole.UNSPECIFIED
): ProductResponse_Image => ({
  $typeName: 'ProductResponse.Image',
  id,
  url,
  rank,
  metadata: { alt, width: '1200', height: '1500' },
  // Phase 71: what the image shows (DS 17 leads the gallery with the hero and
  // names the rest) and the upload behind it, which the adapter does not read.
  role,
  fileId: '',
})

const COLOUR_OPTION = {
  $typeName: 'ProductResponse.OptionData',
  id: 'opt-colour',
  title: 'Colour',
  optionValues: [],
  productId: 'prod-trail-jacket',
} as const

const SIZE_OPTION = {
  $typeName: 'ProductResponse.OptionData',
  id: 'opt-size',
  title: 'Size',
  optionValues: [],
  productId: 'prod-trail-jacket',
} as const

const option = (
  id: string,
  value: string,
  data: typeof COLOUR_OPTION | typeof SIZE_OPTION
): ProductResponse_ProductVariant_Option => ({
  $typeName: 'ProductResponse.ProductVariant.Option',
  id,
  value,
  optionId: data.id,
  option: { ...data, optionValues: [] },
})

const COLOURS = [
  { value: 'Slate', slug: 'slate' },
  { value: 'Ember', slug: 'ember' },
]
const SIZES = ['S', 'M', 'L', 'XL']

/** Amounts are major units, the way the service quotes them. */
const PRICE_BY_SIZE: Record<string, number> = {
  S: 189.99,
  M: 189.99,
  L: 189.99,
  XL: 199.99,
}

/**
 * A variant id in the form `products/v1` sends — a table prefix and a lowercase
 * ULID — ending in the colour's and the size's position (1-based), so Slate S
 * is `…11` and Ember XL `…24`. It has to be a real id: the buy box hands it to
 * `addToCart`, which re-encodes it for `cart/v1` and refuses anything else
 * (DS Phase 10 §5). `packages/e2e/fixtures/storefront/trail-jacket.json` lists
 * the same eight, for the mocks that answer for them.
 */
const variantId = (colour: (typeof COLOURS)[number], size: string): string =>
  `pvr_01jbtsj5k000000000000000${COLOURS.indexOf(colour) + 1}${SIZES.indexOf(size) + 1}`

const variant = (
  colour: (typeof COLOURS)[number],
  size: string
): ProductResponse_ProductVariant => {
  const amount = PRICE_BY_SIZE[size] ?? 189.99
  return {
    $typeName: 'ProductResponse.ProductVariant',
    id: variantId(colour, size),
    title: `Trail Shell Jacket — ${colour.value}, ${size}`,
    sku: `TSJ-${colour.slug.toUpperCase()}-${size}`,
    barcode: '',
    ean: '',
    upc: '',
    allowBackorder: size === 'XL',
    isManagedInventory: true,
    hsCode: '6201.40',
    originCountry: 'PT',
    midCode: '',
    material: 'Recycled polyamide',
    weight: 420,
    length: 0,
    height: 0,
    width: 0,
    thumbnail: `/images/trail-jacket-${colour.slug}.jpg`,
    productId: 'prod-trail-jacket',
    calculatedPrice: {
      $typeName: 'ProductResponse.ProductVariant.CalculatedPrice',
      id: `price-${colour.slug}-${size.toLowerCase()}`,
      calculatedAmount: amount,
      originalAmount: colour.slug === 'ember' ? 229.99 : amount,
      currencyCode: 'USD',
      originalAmountWithTax: 0,
      originalAmountWithoutTax: 0,
      calculatedAmountDecimal: amount.toFixed(2),
      originalAmountDecimal: (colour.slug === 'ember'
        ? 229.99
        : amount
      ).toFixed(2),
      unitAmountDecimal: '',
      compareAtAmountDecimal: '',
    },
    inventoryItems: [],
    images: [
      image(
        `img-${colour.slug}-1`,
        `/images/trail-jacket-${colour.slug}.jpg`,
        0,
        `Trail Shell Jacket in ${colour.value}, front`,
        ProductImageRole.HERO
      ),
      image(
        `img-${colour.slug}-2`,
        `/images/trail-jacket-${colour.slug}-back.jpg`,
        1,
        `Trail Shell Jacket in ${colour.value}, back`,
        ProductImageRole.DETAIL
      ),
    ],
    options: [
      option(`vo-${colour.slug}-${size}`, colour.value, COLOUR_OPTION),
      option(`vo-size-${colour.slug}-${size}`, size, SIZE_OPTION),
    ],
    prices: [
      {
        $typeName: 'ProductResponse.ProductVariant.Price',
        currencyCode: 'USD',
        amount,
        rawAmount: amount,
        title: 'default',
        id: `pr-${colour.slug}-${size.toLowerCase()}`,
        maxQuantity: 0,
        minQuantity: 0,
        priceSetId: '',
        rules: [],
        amountDecimal: amount.toFixed(2),
        unitAmountDecimal: '',
        compareAtAmountDecimal: '',
      },
    ],
    requiresShipping: true,
    digitalAssets: [],
    // SF 22 (W28): the jacket is stocked in every colour and size.
    stock: VariantStock.IN_STOCK,
    // B731: plenty — no count.
    lowStockRemaining: 0,
  }
}

const product = (id: string): ProductResponse => ({
  $typeName: 'ProductResponse',
  id,
  length: 0,
  title: 'Trail Shell Jacket',
  status: ProductStatus.PUBLISHED,
  description:
    'A three-layer shell cut for long days out, in a fabric that stays ' +
    'quiet when the wind picks up.\n\nFully taped seams, a helmet-compatible ' +
    'hood and pockets that still reach under a pack strap.',
  slug: 'trail-shell-jacket',
  subtitle: 'Three-layer waterproof shell',
  thumbnail: '/images/trail-jacket-slate.jpg',
  isGiftcard: false,
  // B276 (#991): the field every ProductResponse now carries.
  refusesPromotions: false,
  // Phase 93 / MA 15: the merchant's gift-wrap opt-out.
  giftWrapExcluded: false,
  weight: 420,
  height: 0,
  width: 0,
  originCountry: 'PT',
  hsCode: '6201.40',
  midCode: '',
  collectionId: 'col-outerwear',
  typeId: 'type-jacket',
  isDiscountable: true,
  refusesVoucherCodes: false,
  externalId: '',
  createdAt: '',
  updatedAt: '',
  optionAxes: [],
  variants: COLOURS.flatMap(colour => SIZES.map(size => variant(colour, size))),
  images: [
    image(
      'img-hero',
      '/images/trail-jacket-slate.jpg',
      0,
      'Trail Shell Jacket, front',
      ProductImageRole.HERO
    ),
  ],
  categories: [
    {
      $typeName: 'ProductResponse.Category',
      id: 'cat-outerwear',
      name: 'Outerwear',
      description: '',
      slug: 'outerwear',
      isActive: true,
      isInternal: false,
      rank: 0,
      children: [],
      metadata: {},
    },
  ],
  salesChannels: [],
  tags: [],
  shippingProfile: {
    $typeName: 'ProductResponse.ShippingProfile',
    id: 'ship-standard',
    name: 'Standard',
    type: 'default',
    metadata: {},
  },
  metadata: { Fabric: '3L recycled polyamide', Fit: 'Regular' },
  kind: ProductKind.PHYSICAL,
  ratingAvg: 4.6,
  reviewCount: 128,
  videos: [],
  extensionAttributes: {},
})

/** The fixture, in the shape `getProduct` answers with. */
export function getProductFixture(productId: string): GetProductResponse {
  return {
    $typeName: 'GetProductResponse',
    product: product(productId),
  }
}

/**
 * B502 — a product with no image anywhere, as `products/v1` answers for the
 * two physical products on `stacked` (2026-10-12): no `images` on the product
 * or its one variant, no thumbnail on either, and the variant priced and in
 * stock (or on backorder). It has no colour or size, so the buy box has
 * nothing to choose before "Add to cart".
 */
export function getImagelessProductFixture(
  productId: string,
  { allowBackorder = false }: { allowBackorder?: boolean } = {}
): GetProductResponse {
  const base = product(productId)
  const first = base.variants[0]!
  return {
    $typeName: 'GetProductResponse',
    product: {
      ...base,
      title: 'Argan hair oil',
      subtitle: '',
      thumbnail: '',
      images: [],
      videos: [],
      variants: [
        {
          ...first,
          title: 'Argan hair oil',
          sku: 'ARGAN-100',
          thumbnail: '',
          images: [],
          options: [],
          allowBackorder,
        },
      ],
    },
  }
}

/**
 * SF 6 — the same product as another kind (`Product.kind`, Phase 43), with
 * `is_giftcard` kept in step the way the service keeps it.
 */
export function getProductFixtureOfKind(
  productId: string,
  kind: ProductKind
): GetProductResponse {
  return {
    $typeName: 'GetProductResponse',
    product: {
      ...product(productId),
      kind,
      isGiftcard: kind === ProductKind.GIFT_CARD,
    },
  }
}

/**
 * SF 6 task 4 — a gift card as `products/v1` sells one: `kind` gift card and
 * one variant per denomination, priced at the card's value (Phase 43 issues a
 * card worth the line's unit price). No colour or size, so the page has no
 * selectors. `packages/e2e/mocks/storefront/gift-card.ts` serves the same
 * three.
 */
export const GIFT_CARD_AMOUNTS = [25, 50, 100] as const

/** `pvr_…g25` for £25, `…g00` for £100: a real ULID, so `cart/v1` takes it. */
export const giftCardVariantId = (amount: number): string =>
  `pvr_01jbtsj5k00000000000000g${String(amount).padStart(2, '0').slice(-2)}`

export function getGiftCardProductFixture(
  productId: string,
  amounts: readonly number[] = GIFT_CARD_AMOUNTS
): GetProductResponse {
  const base = product(productId)
  const first = base.variants[0]!
  return {
    $typeName: 'GetProductResponse',
    product: {
      ...base,
      title: 'Gift card',
      subtitle: 'Spend it on anything in the shop',
      slug: 'gift-card',
      description: 'Sent by email, on the day you choose.',
      thumbnail: '/images/placeholder.svg',
      kind: ProductKind.GIFT_CARD,
      isGiftcard: true,
      giftWrapExcluded: false,
      weight: 0,
      metadata: {},
      ratingAvg: 0,
      reviewCount: 0,
      variants: amounts.map(amount => ({
        ...first,
        id: giftCardVariantId(amount),
        title: `Gift card — £${amount}`,
        sku: `GIFT-${amount}`,
        allowBackorder: false,
        isManagedInventory: false,
        weight: 0,
        options: [],
        calculatedPrice: {
          ...first.calculatedPrice!,
          id: `price-gift-${amount}`,
          calculatedAmount: amount,
          originalAmount: amount,
          currencyCode: 'GBP',
        },
        prices: [
          {
            ...first.prices[0]!,
            id: `pr-gift-${amount}`,
            currencyCode: 'GBP',
            amount,
            rawAmount: amount,
          },
        ],
        requiresShipping: false,
      })),
    },
  }
}
