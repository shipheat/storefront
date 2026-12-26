import { canonicalProductHref } from './product-route'
import { toSchemaUuid } from '@paakd/actions/schema-id'
import {
  getMyReview,
  getHumanCheckSiteKey,
  getStoreName,
  listProductQuestions,
  listProductReviews,
  listWishlist,
  resolveCartContext,
  serveShelf,
  previewEarn,
} from '@paakd/actions'
import {
  toProductDetailModel,
  toProductTags,
  toRecentlyViewedTile,
} from '@app/scenes/product/adapters'
import {
  checkoutEnabled,
  collectInStore,
  giftCardPurchase,
  hypeEnabled,
  hypePreorders,
  recommendationsServing,
} from '@app/lib/flags'
import { quoteVariantDelivery } from '@app/scenes/product/delivery-promise'
import { loadProductHype } from '@app/scenes/product/hype'
import { raffleClaimHref } from '@app/scenes/product/raffle-claim-href'
import { loadProductFamily } from '@app/scenes/product/family'
import {
  loadProduct,
  loadProducts,
  loadSizeAdvice,
} from '@app/scenes/product/load-product'
import { toSizeAdviceModel } from '@app/scenes/product/size-advice'
import { loadProductStories } from '@app/scenes/product/stories'
import {
  PRODUCT_CHECK_HEADER,
  readableProductId,
} from '@app/scenes/product/product-check'
import { loadServiceBooking } from '@app/scenes/booking/load-service-booking'
import { REBOOK_PARAM } from '@app/scenes/booking/booked-line-target'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { requestOrigin } from '@app/scenes/pages/seo'
import { toProductMetadata } from '@app/scenes/product/product-metadata'
import { ProductScene } from '@app/scenes/product/product-scene'
import {
  productAnchorLabels,
  withoutMissing,
} from '@app/scenes/product/product-page-labels'
import { REVIEW_PAGE_SIZE } from '@app/scenes/product/review-options'
import { readRecentlyViewed } from '@app/scenes/recommendations/recently-viewed'
import { isProductSaved } from '@app/scenes/wishlist/adapters'
import { selectedVariant, type ProductDetailModel } from '@paakd/design'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { isStorefrontLang } from '@app/lib/request-lang'
import { loadStorefrontUIPlan } from '@app/scenes/extensions/ui-plan'

/** A historical query selects a row, whose canonical ID stays on the model. */
function variantIdFromQuery(
  variants: readonly { id: string }[],
  value: string | string[] | undefined
): string | undefined {
  if (typeof value !== 'string' || !value) return undefined
  const exact = variants.find(variant => variant.id === value)
  if (exact) return exact.id
  let requested: string
  try {
    requested = toSchemaUuid(value)
  } catch {
    return undefined
  }
  return variants.find(variant => {
    try {
      return toSchemaUuid(variant.id) === requested
    } catch {
      return false
    }
  })?.id
}

interface Props {
  lang: string
  productId: string
  canonicalSlug: string
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

/** At most this many recently viewed products are resolved into tiles. */
const MAX_RECENTLY_VIEWED_TILES = 12

/** A shelf that was never asked for: no currency to price it in. */
const NO_SHELF: Awaited<ReturnType<typeof serveShelf>> = {
  status: 'success',
  value: null,
}

/**
 * B563: whether there is no product to read for `productId`, so the page
 * answers "can't find" before any read: an id the backend cannot read at all
 * (B550: the nil id, a malformed one), or one the proxy's check already found
 * missing and answered 404 for (B521). Without it the page still asked for
 * the shelves, the reviews, the questions and the launch of an id that is not
 * a product, and the recommender logged each refusal. Anything else (no
 * check made, `unknown`, `showable`) reads as before.
 */
async function noProductToRead(productId: string): Promise<boolean> {
  if (!readableProductId(productId)) return true
  try {
    return (await headers()).get(PRODUCT_CHECK_HEADER) === 'missing'
  } catch {
    // Outside a request (a script, a test): the reads decide.
    return false
  }
}

/**
 * B521: the product's title, description and share tags.
 *
 * A product the page would answer "can't find" for (none, no variant to sell,
 * no region to price it in) calls `notFound()` here too, so its head carries
 * the not-found metadata (`noindex`) rather than a product's. That is not an
 * HTTP 404: Next turns a `notFound()` from metadata into the not-found page at
 * the page's own position, which is inside `[lang]/loading.tsx`'s boundary,
 * after the 200 has gone out (B502 `DEVIATIONS.md`). Measured on a production
 * build for browsers, Googlebot and Next's HTML-limited bots alike
 * (`openspec/changes/fix-b521-product-404-metadata/evidence/01-statuses.txt`).
 * The HTML-limited bots (Bingbot, facebookexternalhit, Twitterbot…) now find
 * the `noindex` in the head instead of at the end of the body.
 *
 * The read is the page's: `resolveCartContext` and `loadProduct` are both
 * memoised per request, so the metadata costs no second `GetProducts`. A
 * response the adapter refuses fails the page itself, so here it only means
 * no metadata.
 */
export async function generateProductMetadata({
  lang,
  productId,
  canonicalSlug,
}: Pick<Props, 'lang' | 'productId' | 'canonicalSlug'>): Promise<Metadata> {
  if (!isStorefrontLang(lang) || (await noProductToRead(productId))) notFound()
  const context = await resolveCartContext()
  const response = await loadProduct(productId, context)
  if (!response) notFound()
  const currencyCode = context.ok ? context.value.currencyCode : undefined
  let model: ProductDetailModel | null
  try {
    model = toProductDetailModel(
      response,
      lang,
      currencyCode ? { currency: currencyCode } : {}
    )
  } catch {
    return {}
  }
  if (!model) notFound()
  const [origin, storeName] = await Promise.all([
    requestOrigin(),
    getStoreName(lang),
  ])
  return toProductMetadata({
    model,
    canonicalSlug,
    description: response.product?.description ?? '',
    locale: lang,
    ...(origin ? { origin } : {}),
    storeName,
  })
}

/**
 * The product route: load, adapt, mount. Every element on the page comes from
 * `@paakd/design`, and the only mapping happens in `scenes/product/adapters`.
 *
 * SF 2: the product is `products/v1`'s, read in the shopper's currency and
 * region (`resolveCartContext`, resolved first because everything priced on
 * the page needs it). An unknown product — or a shop with no region to price
 * it in — is a 404. The first page of reviews (`reviews/v1`, P8 / P9) and
 * the recommendation shelves load in the same parallel batch; recently viewed
 * is one batch read of at most twelve; the buy box's delivery promise (P1) is
 * quoted for the default variant once the product says which that is.
 *
 * DS 11 (task 04): `serveShelf` never throws, so a recommender outage never
 * keeps this page from rendering. This page only *reads* the `paakd_rv`
 * history cookie — the current product id is pushed onto it by
 * `apps/checkout/src/proxy.ts`'s `withRecentlyViewed` for a page load, and by
 * the view beacon (`[lang]/recommendations/view`) for an in-app click (B538).
 *
 * DS Phase 10 (task 04): the hype state joins the same parallel load, behind
 * the `hype.enabled` flag — see `scenes/product/hype.ts`.
 *
 * SF 6 (task 3): a `service` product also reads its menu and the first
 * fortnight of times on the server (`scenes/booking/load-service-booking.ts`),
 * once the product says it is one; no other kind makes a booking call.
 *
 * SF 6 (task 8): only a `standard` product shows a delivery promise (design
 * §2), so no other kind asks for a quote. A service opened with
 * `?rebook=<line>` (the cart's "Pick another time" for a lapsed hold, D29)
 * reopens on that line's option and professional; a signed-out shopper
 * (the wishlist read says so) is asked for an email on the waitlist (D32).
 *
 * SF 9 (task 02): a signed-in shopper's own review joins the same batch
 * (`getMyReview`, one `GetMyReview`); a guest's answer costs no request, so
 * the guest budget is unchanged.
 * SF 9 task 4: the family (a category marked `family`,
 * `scenes/product/family.ts`) and the stories (blog posts filed under the
 * product's categories, `scenes/product/stories.ts`) run beside the second
 * batch. Neither asks anything for a product without one, and neither keeps
 * space on the page when absent.
 *
 * SF 9 task 7: the first page of questions (`questions/v1`, Baymard P10)
 * is read beside the first batch, on the shopper's token when signed in; a
 * failed read shows no questions block rather than an empty one.
 */
/** The questions the page shows before "show more". */
const QUESTION_PAGE_SIZE = 5
/** SF 7 task 5: the spend the earn rate is derived from (100.00 in minor units). */
const EARN_RATE_REFERENCE_MINOR = 10_000

export default async function ProductPage({
  lang,
  productId,
  canonicalSlug,
  searchParams,
}: Props) {
  if (!isStorefrontLang(lang) || (await noProductToRead(productId))) notFound()
  const query = (await searchParams) ?? {}
  const rebookParam = query[REBOOK_PARAM]
  const rebook = typeof rebookParam === 'string' ? rebookParam : undefined
  // SF 16 task 8: a cart or order line links here on its own variant.
  const variantParam = query.variant
  const context = await resolveCartContext()
  const currencyCode = context.ok ? context.value.currencyCode : undefined
  // Detail may disappear after ownership resolution. Settle it before asking
  // optional services for reviews, questions or shelves about that product.
  const response = await loadProduct(productId, context)
  if (!response) notFound()
  const variantId = variantIdFromQuery(
    response.product?.variants ?? [],
    variantParam
  )
  const baseProduct = toProductDetailModel(response, lang, {
    ...(variantId ? { variantId } : {}),
    ...(currencyCode ? { currency: currencyCode } : {}),
  })
  if (!baseProduct) notFound()
  const recommendationsAvailable = await recommendationsServing()
  const questionsRead = listProductQuestions({
    productId,
    limit: QUESTION_PAGE_SIZE,
  })
  const [
    hype,
    similarShelf,
    boughtTogetherShelf,
    list,
    reviews,
    history,
    earn,
    myReview,
    advice,
    extensionPlan,
    checkoutAvailable,
    giftCardPurchaseAvailable,
    hypeActive,
    preorderFlag,
  ] = await Promise.all([
    // The independent optional reads run together once the product is known.
    loadProductHype(productId),
    recommendationsAvailable && currencyCode
      ? serveShelf({
          placement: 'pdp_similar',
          productId,
          locale: lang,
          currencyCode,
        })
      : NO_SHELF,
    recommendationsAvailable && currencyCode
      ? serveShelf({
          placement: 'pdp_bought_together',
          productId,
          locale: lang,
          currencyCode,
        })
      : NO_SHELF,
    // DS 15: the buy box's heart starts from the shopper's list.
    listWishlist(),
    listProductReviews({ productId, limit: REVIEW_PAGE_SIZE }),
    readRecentlyViewed(),
    // SF 7 task 5: the loyalty rate, from what a reference spend would earn.
    // A guest answers `not_signed_in`: no line.
    previewEarn({ amountMinor: EARN_RATE_REFERENCE_MINOR }),
    // SF 9 task 02: the shopper's own review — the "your review" card or the
    // write form. A guest costs no request (no session, no call).
    getMyReview(productId),
    loadSizeAdvice(productId, baseProduct),
    loadStorefrontUIPlan({
      locale: lang,
      currency: currencyCode ?? 'EUR',
      region: lang.split('-')[1]?.toUpperCase() ?? '',
    }),
    checkoutEnabled(),
    baseProduct.kind === 'gift_card' ? giftCardPurchase() : true,
    hypeEnabled(),
    hypePreorders(),
  ])
  const preordersAvailable = hypeActive && preorderFlag

  const reviewPage = reviews.ok ? reviews.page : undefined
  // B231: the in-page navigation in the page's language.
  const { t } = createTranslation('common')
  const model = toProductDetailModel(response, lang, {
    anchorLabels: withoutMissing(productAnchorLabels(t)),
    ...(variantId ? { variantId } : {}),
    ...(currencyCode ? { currency: currencyCode } : {}),
    ...(earn.ok && earn.points > 0
      ? {
          loyalty: {
            pointsPerMinorUnit: earn.points / EARN_RATE_REFERENCE_MINOR,
          },
        }
      : {}),
    // A failed read leaves the block empty — never a made-up review.
    reviews: reviewPage
      ? {
          items: reviewPage.items,
          total: reviewPage.total,
          counts: reviewPage.counts,
        }
      : { items: [] },
  })
  if (!model) notFound()

  const defaultVariant = selectedVariant(model) ?? model.variants[0]
  const now = new Date().toISOString()
  // Not this product, by the address it was opened at (what the proxy
  // records) or by its own id (what the view beacon records, B538).
  const recentIds = history
    .filter(id => id !== productId && id !== model.id)
    .slice(0, MAX_RECENTLY_VIEWED_TILES)
  // SF 9 task 4: the family's other models and the stories filed under the
  // product's categories, beside the batch below — each asked only when the
  // product is in such a category.
  const depth = Promise.all([
    loadProductFamily(response.product!, context, lang),
    loadProductStories(response.product!, lang),
  ])
  const [recentResponses, promise, collecting, booking] =
    await Promise.all([
      loadProducts(recentIds, context),
      defaultVariant && model.kind === 'standard'
        ? quoteVariantDelivery({ variantId: defaultVariant.id })
        : undefined,
      // SF 5: `checkout.pickup`. Off, the buy box offers no store list, so
      // nothing on this page can ask for one.
      collectInStore(),
      // SF 6: a service's menu and first fortnight of times, so its first paint
      // needs no request from the browser. No other kind makes a booking call.
      model.kind === 'service'
        ? loadServiceBooking({
            productId,
            variants: model.variants,
            productTitle: model.title,
            ...(defaultVariant ? { defaultVariantId: defaultVariant.id } : {}),
            now,
            ...(rebook ? { rebook } : {}),
            ...(!list.ok || list.anonymous ? { guest: true } : {}),
          })
        : undefined,
    ])
  const [family, stories] = await depth
  const [questions, humanCheckSiteKey] = await Promise.all([
    questionsRead,
    getHumanCheckSiteKey(),
  ])
  const recentlyViewed = {
    items: recentResponses
      .map(recent =>
        toProductDetailModel(
          recent,
          lang,
          currencyCode ? { currency: currencyCode } : {}
        )
      )
      .filter((recent): recent is NonNullable<typeof recent> => recent !== null)
      .map(recent => toRecentlyViewedTile(recent, lang))
      .filter((tile): tile is NonNullable<typeof tile> => tile !== null),
  }
  const productExtensionPlan = extensionPlan
    ? {
        ...extensionPlan,
        extensions: extensionPlan.extensions.filter(
          extension => extension.target === 'product.details.after'
        ),
      }
    : null

  return (
    <div data-testid="product-page" data-product-slug={canonicalSlug}>
      <ProductScene
        checkoutAvailable={checkoutAvailable}
        giftCardPurchaseAvailable={giftCardPurchaseAvailable}
        preordersAvailable={preordersAvailable}
        recommendationsAvailable={recommendationsAvailable}
        model={model}
        extensionPlan={
          productExtensionPlan?.extensions.length ? productExtensionPlan : null
        }
        extensionAttributes={Object.fromEntries(
          Object.entries(response.product?.extensionAttributes ?? {}).map(
            ([handle, attributes]) => [handle, { ...attributes.values }]
          )
        )}
        sizeAdvice={toSizeAdviceModel(advice, model)}
        locale={lang}
        cartHref={`/${lang}/cart`}
        checkoutHref={`/${lang}/cart`}
        // SF 16 task 10: the guide shows the sizes and SF 13's advice; a
        // product without sizes has nothing to show, so no link.
        {...(model.sizes.length > 0
          ? {
              sizeHelpHref: canonicalProductHref(
                lang,
                canonicalSlug,
                {},
                '/size-guide'
              ),
            }
          : {})}
        hype={hype}
        saved={list.ok && isProductSaved(list, productId)}
        {...(defaultVariant && model.kind === 'standard'
          ? {
              delivery: {
                variantId: defaultVariant.id,
                ...(promise?.ok ? { quote: promise.quote } : {}),
              },
            }
          : {})}
        now={now}
        collectInStore={collecting}
        restockAlerts={hypeActive}
        // SF 22 (W30): a signed-in entrant's read says so (`my_entry`).
        raffleEntered={hype.some(
          variant => variant.kind === 'raffle' && variant.myEntry === true
        )}
        // B304: a signed-in winner claims from here, not only from the email.
        {...(raffleClaimHref(lang, hype)
          ? { hypeClaimHref: raffleClaimHref(lang, hype) }
          : {})}
        reviewsHasMore={reviewPage?.hasMore ?? false}
        // A failed own-review read does not make a signed-in shopper a guest:
        // the wishlist read (same batch) knows whether there is a session.
        signedIn={myReview.ok ? myReview.signedIn : list.ok && !list.anonymous}
        myReview={myReview.ok && myReview.signedIn ? myReview.review : null}
        {...(booking ? { booking } : {})}
        {...(family ? { family } : {})}
        tags={toProductTags(response, lang)}
        {...(stories.length > 0 ? { stories } : {})}
        {...(questions.ok
          ? {
              questions: {
                productId,
                initial: questions.page,
                signedIn: questions.signedIn,
                humanCheckSiteKey,
                loginHref: loginWithReturnPath(
                  lang,
                  `${canonicalProductHref(lang, canonicalSlug)}#reviews`
                ),
              },
            }
          : {})}
        shelves={{
          ...(similarShelf.status === 'success' && similarShelf.value
            ? { similar: similarShelf.value }
            : {}),
          ...(boughtTogetherShelf.status === 'success' &&
          boughtTogetherShelf.value
            ? { boughtTogether: boughtTogetherShelf.value }
            : {}),
          recentlyViewed,
        }}
      />
    </div>
  )
}
