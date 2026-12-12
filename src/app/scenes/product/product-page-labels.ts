import {
  formatPrice,
  type DeliveryPromiseLabels,
  type FreeShippingModel,
  type PluralForms,
  type ProductDetailLabels,
  type ProductListingLabels,
  type ProductTileLabels,
  type SaveButtonLabels,
  type SortOption,
  type SizeAdviceLabels,
} from '@paakd/design'
import type { ProductDetailAdapterOptions } from './adapters'
import type { ProductSceneLabels } from './product-scene'
import { REVIEW_SORT_OPTIONS } from './review-options'
import { LISTING_SORTS } from '../pages/listing-sort'

/**
 * product-page-labels.ts — the product page's and the listing tile's words,
 * from `common.json` (`productPage`, `listingTile`; B231). Before this the
 * page drew the design system's English defaults on every locale.
 *
 * Placeholders are single-braced (`{count}`): the blocks fill them, and
 * next-translate leaves them alone. Plurals are the design's `PluralForms`,
 * read as `<key>.one` / `<key>.other`. Sync helpers, so not in a
 * `'use server'` module.
 */

type T = (_key: string) => string

export function sizeAdviceLabels(t: T): Partial<SizeAdviceLabels> {
  return withoutMissing(
    group(t, 'sizeAdvice', [
      'yourSize',
      'trySize',
      'select',
      'basedOn',
      'runsSmall',
      'runsLarge',
      'trueToSize',
      'sample',
    ] as const)
  )
}

/**
 * B590: the buy box's delivery promise (`DeliveryPromise`), which drew the
 * design system's English on every locale. Missing words are dropped, so the
 * component falls back to its own default rather than printing a key.
 */
export function deliveryPromiseLabels(t: T): Partial<DeliveryPromiseLabels> {
  return withoutMissing(
    group(t, 'deliveryPromise', [
      'free',
      'paid',
      'line',
      'unserved',
      'dependsOnAddress',
      'freeOver',
      'conditional',
      'conditionalItems',
      'conditionalBoth',
      'changeCountry',
      'loading',
      'error',
      'range',
      'within',
      'by',
    ] as const)
  )
}

/**
 * B589: the buy box's delivery line, from the shop's own free-delivery
 * threshold (the product page's quote, in the region's currency), in the
 * page's language. Free for every order is "Free delivery"; no free option is
 * no line at all. It was "Free standard delivery on orders over $50." on every
 * shop.
 */
export function freeDeliveryLine(
  t: T,
  freeShipping: FreeShippingModel | undefined,
  locale: string
): string {
  if (!freeShipping) return ''
  const { threshold } = freeShipping
  const key =
    threshold.amountMinor > 0
      ? 'productPage.deliveryReturns.freeOver'
      : 'productPage.deliveryReturns.free'
  const words = t(key)
  if (MISSING.test(words)) return ''
  return words.replace('{amount}', formatPrice(threshold, locale))
}

const plural = (t: T, key: string): PluralForms => ({
  one: t(`${key}.one`),
  other: t(`${key}.other`),
})

/** Reads `productPage.<group>.<key>` for each key, as one labels object. */
const group = <K extends string>(
  t: T,
  prefix: string,
  keys: readonly K[]
): Record<K, string> =>
  Object.fromEntries(
    keys.map(key => [key, t(`productPage.${prefix}.${key}`)])
  ) as Record<K, string>

/** Everything `ProductDetail` draws. */
export function productDetailLabels(t: T): Partial<ProductDetailLabels> {
  const p = (key: string) => t(`productPage.${key}`)
  const buyBox = (key: string) => `buyBox.${key}`
  return {
    overview: p('overview'),
    specs: p('specs'),
    components: p('components'),
    geometry: p('geometry'),
    accessories: p('accessories'),
    delivery: p('delivery'),
    faq: p('faq'),
    similar: p('similar'),
    recentlyViewed: p('recentlyViewed'),
    buyBox: {
      ...group(t, 'buyBox', [
        'colour',
        'addToCart',
        'selectSize',
        'comingSoon',
        'soldOut',
        'notify',
        'notifyEmail',
        'notifyPlaceholder',
        'notifySubmit',
        'notifyInvalid',
        'compare',
        'configure',
        'hypeHold',
      ] as const),
      reviews: plural(t, 'productPage.buyBox.reviews'),
      hypeCap: plural(t, 'productPage.buyBox.hypeCap'),
      price: group(t, buyBox('price'), [
        'from',
        'youSave',
        'inclTax',
        'exclTax',
        // B605: a price the shop never set.
        'unavailable',
      ] as const),
      availability: group(t, buyBox('availability'), [
        'in_stock',
        'low_stock',
        // B731: "Only {count} left".
        'low_stock_count',
        'coming_soon',
        'sold_out',
        'preorder',
        'notify',
      ] as const),
      sizeSelector: group(t, buyBox('sizeSelector'), [
        'legend',
        'help',
      ] as const),
      quantity: group(t, buyBox('quantity'), [
        'quantity',
        'decrease',
        'increase',
      ] as const),
      rating: group(t, buyBox('rating'), ['outOf'] as const),
      delivery: group(t, buyBox('delivery'), [
        'shipping',
        'returns',
        'warranty',
        'financing',
        'returnsLink',
      ] as const),
      preorder: group(t, buyBox('preorder'), [
        'chargedNow',
        'undatedNow',
      ] as const),
      earn: { earn: plural(t, 'productPage.buyBox.earn.earn') },
      notifyMe: group(t, buyBox('notifyMe'), [
        'launchTitle',
        'restockTitle',
        'email',
        'placeholder',
        'submit',
        'consent',
        'invalid',
        'joined',
        'already',
        'error',
      ] as const),
      raffle: group(t, buyBox('raffle'), [
        'title',
        'upcoming',
        'open',
        'entered',
        'won',
        'lost',
        'closed',
        'email',
        'placeholder',
        'submit',
        'invalid',
        'claim',
      ] as const),
      countdownStarts: group(t, buyBox('countdownStarts'), [
        'minutes',
        'seconds',
        'elapsed',
      ] as const),
      countdownHold: group(t, buyBox('countdownHold'), [
        'minutes',
        'seconds',
        'elapsed',
      ] as const),
      giftCard: group(t, buyBox('giftCard'), [
        'amount',
        'custom',
        'customAmount',
        'email',
        'emailPlaceholder',
        'name',
        'message',
        'messagePlaceholder',
        'deliverAt',
        'deliverAtHelp',
        'submit',
        'invalidEmail',
        'outOfRange',
        'optional',
      ] as const),
    },
    gallery: {
      ...group(t, 'gallery', [
        'thumbnails',
        'position',
        'open',
        'thumbnail',
        'thumbnailRole',
        'positionRole',
        'video',
        'positionVideo',
        'play',
        // B787: the full-screen view could not be fetched.
        'viewerFailed',
        'viewerRetry',
        'viewerClose',
      ] as const),
      roles: group(t, 'gallery.roles', [
        'in_scale',
        'on_model',
        'detail',
        'lifestyle',
      ] as const),
    },
    anchorNav: group(t, 'anchorNav', ['nav'] as const),
    stickyCartBar: group(t, 'stickyCartBar', ['region', 'addToCart'] as const),
    geometryTable: group(t, 'geometryTable', [
      'caption',
      'measure',
      'unit',
    ] as const),
    boughtTogether: group(t, 'boughtTogether', [
      'heading',
      'addSelected',
    ] as const),
    reviews: {
      ...group(t, 'reviews', [
        'heading',
        'write',
        'loadMore',
        'empty',
        'withPhotos',
        'verified',
        'clearAll',
        'noMatch',
        'clearFilters',
        'photos',
        'seeAllPhotos',
        'openStripPhoto',
        'sortBy',
        'removeFilter',
      ] as const),
      stars: plural(t, 'productPage.reviews.stars'),
      matching: plural(t, 'productPage.reviews.matching'),
      summary: {
        reviews: plural(t, 'productPage.reviews.summary.reviews'),
        bar: plural(t, 'productPage.reviews.summary.bar'),
        filterBar: plural(t, 'productPage.reviews.summary.filterBar'),
        outOf: t('productPage.reviews.summary.outOf'),
      },
      card: group(t, 'reviews.card', [
        'verified',
        'pros',
        'cons',
        'fitTooSmall',
        'fitTrueToSize',
        'fitTooLarge',
        'reply',
        'replyAnonymous',
        'photos',
        'openPhoto',
        'outOf',
        // B547: an erased customer's words and their missing name.
        'erased',
        'anonymous',
      ] as const),
      myReview: group(t, 'reviews.myReview', [
        'mine',
        'pending',
        'rejected',
        'edit',
        'delete',
      ] as const),
      helpful: {
        vote: t('productPage.reviews.helpful.vote'),
        count: plural(t, 'productPage.reviews.helpful.count'),
      },
      photoViewer: group(t, 'reviews.photoViewer', [
        'caption',
        'position',
        // B787: the viewer could not be fetched.
        'failed',
        'retry',
        'close',
      ] as const),
      writeForm: group(t, 'reviews.writeForm', [
        'rating',
        'star',
        'stars',
        'title',
        'titlePlaceholder',
        'body',
        'bodyPlaceholder',
        'fit',
        'fitTooSmall',
        'fitTrueToSize',
        'fitTooLarge',
        'submit',
        'save',
        'cancel',
        'verified',
        'ratingRequired',
        'bodyRequired',
        'photos',
        'optional',
        'photosHint',
        'photosTooMany',
        'photosWrongType',
        'photosTooLarge',
        'removePhoto',
        'currentPhotos',
        'removeCurrentPhoto',
      ] as const),
    },
  }
}

/**
 * B618: the wishlist button beside "Add to cart" (`SaveButton`), which drew
 * its English defaults ("Save", "Saved") on every locale.
 */
export function saveButtonLabels(t: T): SaveButtonLabels {
  return group(t, 'save', [
    'save',
    'remove',
    'saveText',
    'savedText',
    'failed',
  ] as const)
}

/** The scene's own words: the cart toasts and the mini-cart heading. */
export function productSceneLabels(t: T): ProductSceneLabels {
  return group(t, 'scene', [
    'added',
    'failed',
    'cartHeading',
    'entered',
    'notified',
  ] as const)
}

/** The in-page navigation's entries, which the adapter builds. */
export function productAnchorLabels(
  t: T
): NonNullable<ProductDetailAdapterOptions['anchorLabels']> {
  return group(t, 'anchors', [
    'overview',
    'specs',
    'reviews',
    'accessories',
    'delivery',
  ] as const)
}

/** The review sorts, in the page's language. */
export function reviewSortOptions(t: T): SortOption[] {
  return REVIEW_SORT_OPTIONS.map(option => {
    const label = t(`productPage.reviewSort.${option.id}`)
    // An unknown key keeps the option's own (English) label.
    return { ...option, label: MISSING.test(label) ? option.label : label }
  })
}

const MISSING = /^(productPage|listingTile|listing)\./

/**
 * Drops every word next-translate could not find — it answers the key
 * itself — so the block falls back to its own default instead of printing
 * `productPage.…`. Objects left empty are dropped too.
 */
export function withoutMissing<V>(value: V): V {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return value
  }
  const kept: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') {
      if (!MISSING.test(entry)) kept[key] = entry
    } else if (typeof entry === 'object' && entry !== null) {
      const inner = withoutMissing(entry)
      if (Object.keys(inner).length > 0) kept[key] = inner
    } else if (entry !== undefined) {
      kept[key] = entry
    }
  }
  return kept as V
}

/**
 * B618: a listing's own words from `common.json` (`listing`): the hidden
 * results heading, the toolbar, the filters, "See more" and the sort names.
 * The sort names are keyed by the sort's URL value (`listing-sort.ts`).
 */
export function listingPageLabels(t: T): Omit<ProductListingLabels, 'grid'> {
  const l = (key: string) => t(`listing.${key}`)
  const forms = (key: string) => plural(t, `listing.${key}`)
  return {
    results: l('results'),
    editorial: l('editorial'),
    guides: l('guides'),
    header: {
      filters: l('header.filters'),
      filtersEmpty: l('header.filtersEmpty'),
      grid: l('header.grid'),
      list: l('header.list'),
      view: l('header.view'),
      items: forms('header.items'),
      sortBy: l('header.sortBy'),
    },
    // B622: the words inside the rail; the chips are the toolbar's.
    filters: {
      heading: l('filters.heading'),
      group: { help: l('filters.help') },
      price: { min: l('filters.price.min'), max: l('filters.price.max') },
      // B631: plural forms, so one is "1 product" and "1 star & up".
      rating: {
        option: forms('filters.rating.option'),
        andUp: l('filters.rating.andUp'),
        count: forms('filters.rating.count'),
      },
      checkboxes: {
        seeMore: l('filters.seeMore'),
        seeLess: l('filters.seeLess'),
      },
      chips: { reset: l('chips.reset'), remove: l('chips.remove') },
    },
    chips: { reset: l('chips.reset'), remove: l('chips.remove') },
    sheet: {
      heading: l('sheet.heading'),
      reset: l('sheet.reset'),
      show: forms('sheet.show'),
    },
    seeMore: { progress: l('seeMore.progress'), more: l('seeMore.more') },
    sort: Object.fromEntries(
      LISTING_SORTS.map(row => [row.id, l(`sort.${row.id}`)])
    ),
  }
}

/** A listing tile's words — "Compare", "Configure" and the price's. */
export function listingTileLabels(t: T): Partial<ProductTileLabels> {
  return {
    compare: t('listingTile.compare'),
    configure: t('listingTile.configure'),
    price: {
      from: t('listingTile.price.from'),
      youSave: t('listingTile.price.youSave'),
      // B605: a tile of a product the shop set no price for.
      unavailable: t('listingTile.price.unavailable'),
    },
  }
}
