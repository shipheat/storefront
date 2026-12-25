'use client'

import {
  joinSignup,
  serveShelf,
  recordImpressions,
  recordInteraction,
  shippingOptionsForCart,
  type MyReviewModel,
} from '@paakd/actions'
import {
  countryName,
  DeliveryPromise,
  MiniCart,
  ProductDetail,
  SizeAdvice,
  SaveButton,
  selectedVariant,
  toast,
  Toaster,
  type AddToCartRequest,
  type CartModel,
  type DeliveryPromiseLabels,
  type DeliveryQuoteModel,
  type FreeShippingModel,
  type NavLink,
  type ProductDetailModel,
  type SizeAdviceModel,
  type RecentlyViewedModel,
  type NotifyMeKind,
  type NotifyMeResult,
  type RecommendationShelfModel,
  type VariantHype,
} from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import * as React from 'react'
import { loginWithReturnPath } from '../account/return-path'
import { ProductCompareToggle } from '../compare/product-compare-toggle'
import { sendProductView } from '../recommendations/product-view'
import { recommendationTelemetry } from '../recommendations/telemetry'
import { saveProductToWishlist, unsaveProduct } from '../wishlist/actions'
import {
  cartLineLabels,
  cartSummaryLabels,
  freeShippingLabels,
  miniCartLabels,
} from '../cart/cart-labels'
import type { StorefrontCartLine } from '../cart/adapters'
import { removeLine, updateLine } from '../cart/line-actions'
import { useCartModel } from '../cart/use-cart-model'
import { useStorefrontStore } from '../store/use-storefront-store'
import { addRecommendedToCart } from './add-recommended-to-cart'
import { rankingAttributionFor } from '../ranking/ranking-grid-events'
import { addToCart } from './add-to-cart'
import { addPreorderToCart, enterRaffle } from './hype-actions'
import { newCommandId, retryOnce } from '../../lib/action-retry'
import { digitalBuyBox } from './buy-box/digital'
import { giftCardBuyBox } from './buy-box/gift-card'
import { serviceBuyBox } from './buy-box/service'
import type {
  BuyBoxAddResult,
  BuyBoxContext,
  BuyBoxSlots,
} from './buy-box/slots'
import type { ServiceBookingLoad } from '../booking/load-service-booking'
import { quoteVariantDelivery } from './delivery-promise'
import { VariantStoreAvailability } from './variant-stores'
import { useReviews } from './use-reviews'
import { useReviewWrites } from './use-review-writes'
import {
  deliveryPromiseLabels,
  freeDeliveryLine,
  productDetailLabels,
  productSceneLabels,
  saveButtonLabels,
  sizeAdviceLabels,
  reviewSortOptions,
  withoutMissing,
} from './product-page-labels'
import type { ProductFamilyLoad } from './family'
import {
  ProductFamilyModels,
  ProductStories,
  ProductTags,
} from './product-depth'
import {
  ProductQuestions,
  type ProductQuestionsProps,
} from './product-questions'
import { lineRemoved } from '../extensions/checkout-events'
import { emitStorefrontEvent } from '../extensions/events'
import type { StorefrontUIPlan } from '../extensions/ui-plan'

const ExtensionUIHost = dynamic(
  () => import('../extensions/ui/ui-host').then(module => module.UIHost),
  { ssr: false }
)

export interface ProductSceneLabels {
  added: string
  failed: string
  /** `{count}` is the number of items in the cart, not of lines. */
  cartHeading: string
  entered: string
  /** SF 22 (W29): a restock alert was taken. */
  notified: string
}

const defaultLabels: ProductSceneLabels = {
  added: 'Added to your cart',
  failed: 'We could not add that to your cart',
  cartHeading: 'Your cart ({count})',
  entered: 'You are in the draw',
  notified: 'We will email you when it is back',
}

export interface ProductSceneProps {
  model: ProductDetailModel
  /** Live storefront extension frames selected on the server. */
  extensionPlan?: StorefrontUIPlan | null
  /** Persisted values grouped by owner; UIHost narrows them per frame. */
  extensionAttributes?: Readonly<
    Record<string, Readonly<Record<string, string>>>
  >
  locale: string
  cartHref: string
  checkoutHref: string
  checkoutAvailable?: boolean
  giftCardPurchaseAvailable?: boolean
  preordersAvailable?: boolean
  recommendationsAvailable?: boolean
  /** The sizing guide, which the product route intercepts into a sheet. */
  sizeHelpHref?: string
  sizeAdvice?: SizeAdviceModel | null
  labels?: Partial<ProductSceneLabels>
  /** Served shelves for this product; absent kinds render nothing (DS 11). */
  shelves?: {
    similar?: RecommendationShelfModel
    boughtTogether?: RecommendationShelfModel
    recentlyViewed?: RecentlyViewedModel
  }
  /**
   * Every variant's launch state, behind `hype.enabled` (DS Phase 10). Empty
   * when the flag is off or the read failed, and the buy box then behaves
   * exactly as it did before the phase.
   */
  hype?: VariantHype[]
  /**
   * DS 15: whether the shopper has saved this product (a visitor's list
   * included). The heart in the buy box starts from it.
   */
  saved?: boolean
  // SF 2 — the delivery promise (P1) and the reviews (P8, P9).
  /**
   * The promise the route quoted for the default variant; absent `quote` when
   * it could not be quoted. The scene asks again when the shopper picks
   * another variant.
   */
  delivery?: { variantId: string; quote?: DeliveryQuoteModel }
  /** The instant the promise's cut-off counts from (the render's). */
  now?: string
  /**
   * SF 5 — `checkout.pickup`: the shop offers its own stores. Off, the buy box
   * asks for no store list at all, which is what the flag-off run proves.
   */
  collectInStore?: boolean
  /** More reviews wait behind the first page the route read. */
  reviewsHasMore?: boolean
  // SF 6 — a service's first render (task 3).
  /**
   * The menu and the first fortnight of times, read by the route for a
   * `service` product only; handed to the service buy box as `ctx.booking`.
   */
  booking?: ServiceBookingLoad
  // SF 9 task 02 — the shopper's own review and the vote.
  /** A session was found; voting and writing need one. */
  signedIn?: boolean
  /**
   * The shopper's review of this product (`getMyReview`): the "your review"
   * card when there is one, the write form when there is none.
   */
  myReview?: MyReviewModel | null
  /** SF 9 task 4: the family's other models, and the product's stories. */
  family?: ProductFamilyLoad
  /** SF 23 (W38): the product's tags, each a filtered listing. */
  tags?: NavLink[]
  stories?: React.ComponentProps<typeof ProductStories>['stories']
  /** SF 9 task 7: the questions the route read, under the reviews anchor. */
  questions?: Omit<ProductQuestionsProps, 'locale'>
  /**
   * SF 22 (W29): the shop takes back-in-stock alerts — `hype.enabled`, which
   * `JoinSignup` needs for every kind. Off, a sold-out variant says so and
   * offers no form.
   */
  restockAlerts?: boolean
  /**
   * SF 22 (W30): the signed-in shopper has an entry in this product's raffle
   * (`my_entry`), so the panel says they are in — or, once it has ended,
   * "not this time".
   */
  raffleEntered?: boolean
  /**
   * B304: where the "you won" panel sends a signed-in winner to claim — the
   * claim page by the raffle's event (`raffleClaimHref`). Absent for a guest
   * and for anyone who did not win; the email's link still works for both.
   */
  hypeClaimHref?: string
}

/**
 * SF 2 — the buy box's delivery promise for the selected variant. Quotes
 * are kept per variant, so going back to one does not ask again; an answer
 * for a variant the shopper has already left is dropped. A variant that could
 * not be quoted shows no promise rather than a wrong one.
 */
function VariantDeliveryPromise({
  variantId,
  initial,
  now,
  locale,
  labels,
}: {
  variantId: string | undefined
  initial?: { variantId: string; quote?: DeliveryQuoteModel }
  now: string
  locale: string
  /** B590: the page's words, not the design system's English. */
  labels?: Partial<DeliveryPromiseLabels>
}) {
  const [quotes, setQuotes] = React.useState<
    Record<string, DeliveryQuoteModel | null>
  >(() => (initial ? { [initial.variantId]: initial.quote ?? null } : {}))
  const known = variantId !== undefined && variantId in quotes

  React.useEffect(() => {
    if (!variantId || known) return
    let current = true
    void quoteVariantDelivery({ variantId })
      .then(result => {
        if (current) {
          setQuotes(kept => ({
            ...kept,
            [variantId]: result.ok ? result.quote : null,
          }))
        }
      })
      .catch(() => {
        if (current) setQuotes(kept => ({ ...kept, [variantId]: null }))
      })
    return () => {
      current = false
    }
  }, [variantId, known])

  if (!variantId) return null
  if (!known) {
    return (
      <DeliveryPromise
        now={now}
        locale={locale}
        status="loading"
        labels={labels}
      />
    )
  }
  const quote = quotes[variantId]
  return quote ? (
    <DeliveryPromise
      quote={quote}
      now={now}
      locale={locale}
      labels={labels}
      // "the Netherlands" / "Nederland", not "NL" (B590).
      countryName={countryName(quote.countryCode, locale)}
    />
  ) : null
}

/** The mini-cart before anything is added on this page: empty, in the
 * product's currency. After an add it shows the cart the service answered
 * with (SF 2, Baymard C25). */
function emptyCart(currency: string): CartModel {
  const zero = { amountMinor: 0, currency }
  return {
    id: '',
    lines: [],
    totals: { subtotal: zero, total: zero, currency, notes: [] },
    promoCodes: [],
    giftCards: [],
    requiresShipping: true,
  }
}

/** Of several answers from adds that ran together, the one holding the most
 * items: adds only ever add, so it is the one that saw all the others. */
function fullest<T extends { itemCount: number }>(answers: T[]): T | undefined {
  return answers.reduce<T | undefined>(
    (best, answer) =>
      !best || answer.itemCount > best.itemCount ? answer : best,
    undefined
  )
}

/**
 * The product page: `ProductDetail` for everything the shopper reads and
 * chooses, and the mini-cart for what happens when they choose. Every piece of
 * UI comes from `@paakd/design`; the data came through `adapters.ts`.
 */
export function ProductScene({
  model,
  extensionPlan,
  extensionAttributes = {},
  locale,
  cartHref,
  checkoutHref,
  checkoutAvailable = true,
  giftCardPurchaseAvailable = true,
  preordersAvailable = true,
  recommendationsAvailable = true,
  sizeHelpHref,
  sizeAdvice,
  labels,
  shelves,
  hype,
  saved = false,
  delivery,
  now,
  collectInStore = false,
  reviewsHasMore = false,
  booking,
  signedIn = false,
  myReview = null,
  family,
  tags,
  stories,
  questions,
  restockAlerts = false,
  raffleEntered = false,
  hypeClaimHref,
}: ProductSceneProps) {
  const router = useRouter()
  // The sizing control remains a native anchor. Ordinary activation uses the
  // app router so its parallel route opens a sheet; modifiers keep browser behavior.
  const navigateSizeGuide: React.MouseEventHandler<HTMLDivElement> = event => {
    if (
      !sizeHelpHref ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey
    )
      return
    const anchor =
      event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>('a')
        : null
    if (
      !anchor ||
      anchor.getAttribute('href') !== sizeHelpHref ||
      anchor.hasAttribute('download') ||
      (anchor.target && anchor.target !== '_self')
    )
      return
    event.preventDefault()
    router.push(sizeHelpHref as Route, { scroll: false })
  }
  // SF 6 task 5: the shelf's refusal for a kind bought on its own page.
  const { t: tCommon } = useTranslation('common')
  // SF 17: the mini-cart's words, and its lines' and totals'.
  const { t: tCart } = useTranslation('cart')
  // B231: the page's words from `common.json` (`productPage`); a word the
  // bundle lacks falls back to the block's own default.
  const l = {
    ...defaultLabels,
    ...withoutMissing(productSceneLabels(tCommon)),
    ...labels,
  }
  const pageLabels = withoutMissing(productDetailLabels(tCommon))
  const promiseLabels = deliveryPromiseLabels(tCommon)
  const setWishlistCount = useStorefrontStore(state => state.setWishlistCount)

  // SF 24 (W39): the view the recommender trains on — once per product this
  // scene shows, not once per render (a save or a review re-renders it) and
  // not twice under Strict Mode's second effect run. A beacon, not a Server
  // Action: actions queue one at a time and the shopper's first click would
  // wait behind it (`product-view.ts`, DEVIATIONS D3).
  const viewed = React.useRef<string | null>(null)
  const viewedVariant = selectedVariant(model) ?? model.variants[0]
  React.useEffect(() => {
    if (viewed.current === model.id) return
    viewed.current = model.id
    sendProductView(locale, model.id)
    emitStorefrontEvent('product_viewed', {
      product: {
        id: model.id,
        ...(viewedVariant ? { variantId: viewedVariant.id } : {}),
        title: model.title,
      },
    })
  }, [model.id, model.title, locale, viewedVariant])

  // SF 2 — reviews from `reviews/v1`: filters, sort and "load more" each ask
  // the service again (`use-reviews.ts`); a failed page keeps the list.
  const reviews = useReviews({
    productId: model.id,
    initial: {
      items: model.reviews?.items ?? [],
      ...(model.reviews?.total !== undefined
        ? { total: model.reviews.total }
        : {}),
      ...(model.reviews?.counts ? { counts: model.reviews.counts } : {}),
      hasMore: reviewsHasMore,
    },
    onError: message => toast.error(message),
  })
  // SF 9 task 02: the vote, "your review", and writing one. A signed-out
  // shopper is sent to sign in and back to the review they pressed.
  const writes = useReviewWrites({
    productId: model.id,
    locale,
    signedIn,
    initial: myReview,
    // A full load of the login page, not the `@auth` sheet a soft navigation
    // opens: the sheet stays over the page it returns to.
    signIn: anchor =>
      window.location.assign(
        loginWithReturnPath(
          locale,
          `${window.location.pathname}${window.location.search}#${anchor}`
        )
      ),
    notify: {
      success: message => toast.success(message),
      error: message => toast.error(message),
    },
    t: tCommon,
    confirm: message => window.confirm(message),
  })
  const filtered =
    reviews.filters.rating !== undefined ||
    Boolean(reviews.filters.withImages) ||
    Boolean(reviews.filters.verifiedOnly)
  const shown: ProductDetailModel = model.reviews
    ? {
        ...model,
        reviews: {
          ...model.reviews,
          canWrite: writes.canWrite,
          items: writes.show(reviews.items, { filtered }),
          ...(reviews.total !== undefined ? { total: reviews.total } : {}),
          ...(reviews.counts ? { counts: reviews.counts } : {}),
        },
      }
    : model
  // B589: the delivery line is the shop's own free-delivery threshold, in the
  // page's language and currency, or nothing (a physical product's quote only:
  // nothing is shipped for the other kinds).
  const deliveryLine =
    model.kind === 'standard'
      ? freeDeliveryLine(tCommon, delivery?.quote?.freeShipping, locale)
      : ''
  const pageWithDelivery: ProductDetailModel = deliveryLine
    ? { ...shown, delivery: { ...shown.delivery, shipping: deliveryLine } }
    : shown
  const giftCardPaused =
    model.kind === 'gift_card' && !giftCardPurchaseAvailable
  const pageWithGiftCard: ProductDetailModel = giftCardPaused
    ? { ...pageWithDelivery, giftCard: undefined }
    : pageWithDelivery
  const page: ProductDetailModel = preordersAvailable
    ? pageWithGiftCard
    : {
        ...pageWithGiftCard,
        variants: pageWithGiftCard.variants.map(variant =>
          variant.availability.status === 'preorder' &&
          !hype?.some(
            launch => launch.variantId === variant.id && launch.kind === 'drop'
          )
            ? { ...variant, availability: { status: 'coming_soon' } }
            : variant
        ),
      }
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  // SF 6: the words a kind's buy box writes itself (`fulfilment` is loaded on
  // this page — `i18n.json`).
  const { t } = useTranslation('fulfilment')
  const [cartShelf, setCartShelf] = React.useState<
    RecommendationShelfModel | undefined
  >(undefined)

  const currency =
    selectedVariant(model)?.price.currency ??
    model.variants[0]?.price.currency ??
    'USD'
  /** A variant's price, or the page's before one is in view. */
  const priceOf = (variantId: string | undefined) =>
    (
      model.variants.find(variant => variant.id === variantId) ??
      selectedVariant(model) ??
      model.variants[0]
    )?.price ?? { amountMinor: 0, currency }

  // SF 2 — the mini-cart is the service's cart, edited through the same
  // actions as `/cart`. SF 4: it is the store's cart — the one an add answered
  // with, or one this tab already holds — and empty until there is one.
  const initialCart = React.useMemo(() => emptyCart(currency), [currency])
  const mini = useCartModel(undefined, initialCart)
  const cartMessages = Object.values(mini.messages)
  const lastCartMessage = cartMessages[cartMessages.length - 1]
  React.useEffect(() => {
    if (lastCartMessage) toast.error(lastCartMessage)
  }, [lastCartMessage])
  const lineCount = mini.cart.lines.length

  // The mini-cart's "complete the look" shelf (DS 11): served once the drawer
  // is actually open and there is something in it to cross-sell against.
  // SF 24 (W44): against what the cart holds — each product once, never a
  // gift-wrap charge. A line that names no product leaves this one as the
  // anchor: the drawer opens on its add, so it is in the cart.
  const cartProducts = React.useMemo(() => {
    const ids = new Set<string>()
    for (const line of mini.cart.lines as StorefrontCartLine[]) {
      if (line.productId && !line.isGiftWrap) ids.add(line.productId)
    }
    return (ids.size > 0 ? Array.from(ids) : [model.id]).join(',')
  }, [mini.cart.lines, model.id])
  // SF 4: served once per cart, not on every open — `served` remembers the
  // request that answered; a failed one may ask again on the next open, and a
  // cart that now holds other products asks again.
  const served = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (!recommendationsAvailable || !open || lineCount === 0) return
    const key = `${cartProducts}|${locale}|${currency}`
    if (served.current === key) return
    let cancelled = false
    void serveShelf({
      placement: 'cart_cross_sell',
      cartProductIds: cartProducts.split(','),
      locale,
      currencyCode: currency,
    })
      .then(result => {
        if (!cancelled && result.status === 'success' && result.value) {
          served.current = key
          setCartShelf(result.value)
        }
      })
      .catch(() => {
        // `serveShelf` never throws, but a rejected server action must never
        // become an unhandled browser rejection either way (fix round 1,
        // finding 2) — no shelf is exactly the degraded outcome already.
      })
    return () => {
      cancelled = true
    }
  }, [
    recommendationsAvailable,
    open,
    lineCount,
    cartProducts,
    locale,
    currency,
  ])

  // SF 16 task 8: how far the cart is from free delivery, as the cart page
  // says it — read again whenever the open drawer's total changes.
  const [freeShipping, setFreeShipping] = React.useState<FreeShippingModel>()
  const cartTotal = mini.cart.totals.total.amountMinor
  React.useEffect(() => {
    if (!open || lineCount === 0) return
    let cancelled = false
    void shippingOptionsForCart()
      .then(result => {
        if (!cancelled)
          setFreeShipping(result.ok ? result.freeShipping : undefined)
      })
      .catch(() => {
        // Never throws; a rejected action is no line, not an error.
      })
    return () => {
      cancelled = true
    }
  }, [open, lineCount, cartTotal])

  // SF 6 task 4: the add's plumbing — busy, then the answered cart into the
  // mini-cart and the toast — shared by the plain add and a kind's own action.
  const runAdd = (
    add: () => Promise<BuyBoxAddResult>,
    added?: { variantId: string; quantity: number }
  ) => {
    setBusy(true)
    void add()
      .then(result => {
        if (!result.ok) {
          toast.error(
            result.message === 'preorders_disabled'
              ? tCommon('productPage.preordersUnavailable')
              : result.message
          )
          return
        }
        // SF 4: the answer's cart and count go to the store, which the
        // header's badge reads — no page re-render for one number.
        mini.replace(result.cart, result.itemCount)
        if (added) {
          const line = result.cart.lines.find(
            item => item.variantId === added.variantId
          )
          emitStorefrontEvent('product_added_to_cart', {
            product: {
              id: model.id,
              variantId: added.variantId,
              title: model.title,
            },
            ...(line
              ? {
                  lines: [
                    {
                      productId: model.id,
                      variantId: added.variantId,
                      title: line.title,
                      quantity: added.quantity,
                      unitPrice: line.unitPrice,
                      lineTotal: line.lineTotal,
                    },
                  ],
                }
              : {}),
            totals: result.cart.totals,
          })
        }
        toast.success(l.added)
        setOpen(true)
      })
      .catch(() => toast.error(l.failed))
      .finally(() => setBusy(false))
  }

  // B592: an add whose request failed on its way (an edge's 503, the
  // network) is sent once more, as the same command: the cart replays a
  // command id it has seen, so the line is never added twice. A second
  // failure is `runAdd`'s toast. A kind's own add (a gift card, a booking)
  // carries no command id of the shopper's, so it is not repeated.
  const onAddToCart = (request: AddToCartRequest) => {
    const commandId = newCommandId()
    const rankingAttribution = rankingAttributionFor(model.id)
    const add =
      model.variants.find(variant => variant.id === request.variantId)
        ?.availability.status === 'preorder' &&
      !hype?.some(
        launch =>
          launch.variantId === request.variantId && launch.kind === 'drop'
      )
        ? addPreorderToCart
        : addToCart
    runAdd(
      () =>
        retryOnce(() =>
          add({
            variantId: request.variantId,
            quantity: request.quantity,
            commandId,
            ...(rankingAttribution ? { rankingAttribution } : {}),
          })
        ),
      request
    )
  }

  /**
   * "Add selected" on the bought-together shelf. It receives the ticked
   * recommendations' **product** ids — a served recommendation has no variant
   * — so each is resolved to its own default variant on the server before it
   * reaches the cart, and the resulting line is composed from that product's
   * model, not the anchor's (whose variants could never contain it).
   */
  const onAddRecommendedProducts = (productIds: string[]) => {
    if (productIds.length === 0) return
    setBusy(true)
    void Promise.all(
      productIds.map(productId =>
        addRecommendedToCart({ productId, locale, quantity: 1 })
      )
    )
      .then(results => {
        const added = results.flatMap(result => (result.ok ? [result] : []))
        const failed = results.flatMap(result => (result.ok ? [] : [result]))
        // SF 6: a service or a gift card is bought on its own page.
        const refusal = (result: (typeof failed)[number] | undefined) =>
          result && 'reason' in result && result.reason === 'needs_own_page'
            ? tCommon('recommended.needsOwnPage').replace(
                '{title}',
                result.title
              )
            : (result?.message ?? l.failed)
        if (added.length === 0) {
          toast.error(refusal(failed[0]))
          return
        }
        const best = fullest(added)
        if (best) mini.replace(best.cart, best.itemCount)
        if (failed.length > 0) toast.error(refusal(failed[0]))
        else toast.success(l.added)
        setOpen(true)
      })
      .catch(() => toast.error(l.failed))
      .finally(() => setBusy(false))
  }

  /**
   * A launch or restock signup. `joinSignup` names the event for a launch
   * alert and the variant for a restock, because that is what `hype/v1`'s
   * `join_signup.subject_required` rule demands; the form only knows it has a
   * subject id, so the kind decides which field it becomes.
   */
  const onHypeNotify = async (
    kind: NotifyMeKind,
    subjectId: string,
    email: string
  ): Promise<NotifyMeResult> => {
    const result = await joinSignup({
      kind,
      email,
      ...(kind === 'launch_alert'
        ? { eventId: subjectId }
        : { variantId: subjectId }),
    })
    return result.status === 'success'
      ? { status: 'joined' }
      : { status: 'error', message: result.reason }
  }

  /**
   * SF 22 (W29): the buy box's alert for a sold-out variant — the restock list
   * of that variant, confirmed or refused in a toast.
   */
  const onNotifyMe = (variantId: string, email: string) => {
    void joinSignup({ kind: 'restock_alert', variantId, email })
      .then(result => {
        if (result.status === 'success') toast.success(l.notified)
        else toast.error(result.reason)
      })
      .catch(() => toast.error(l.failed))
  }

  // SF 22 (W30): whether this shopper is in the raffle — from the read for a
  // returning entrant, and from their own entry on this page.
  const [entered, setEntered] = React.useState(raffleEntered)
  React.useEffect(() => setEntered(raffleEntered), [raffleEntered])

  /** A raffle entry is the same signup with a third kind. */
  const onRaffleEnter = async (eventId: string, email: string) => {
    const result = await enterRaffle({ email, eventId })
    if (result.status !== 'success') {
      toast.error(
        result.reason === 'raffles_disabled'
          ? tCommon('productPage.rafflesUnavailable')
          : result.reason
      )
      return
    }
    setEntered(true)
    toast.success(l.entered)
  }

  // DS 15: the heart in the buy box. A refused save throws, so the button
  // takes it back and says so. SF 4: a kept one gives the header the list's
  // new count from the answer, without re-reading the page.
  // SF 9 task 03: "Compare" sits under the heart — a store write, never a
  // request (`../compare/product-compare-toggle.tsx`).
  const renderSave = (variantId: string | undefined) => (
    <div className="flex flex-col gap-3">
      <SaveButton
        saved={saved}
        productName={model.title}
        variant="labelled"
        labels={withoutMissing(saveButtonLabels(tCommon))}
        onToggle={async next => {
          const answer = next
            ? await saveProductToWishlist({
                productId: model.id,
                ...(variantId ? { variantId } : {}),
              })
            : await unsaveProduct(model.id)
          if (!answer.ok) throw new Error(answer.message)
          setWishlistCount(answer.count)
        }}
      />
      <ProductCompareToggle
        productId={model.id}
        title={model.title}
        image={model.variants[0]?.images[0]}
        lang={locale}
      />
    </div>
  )

  // SF 6 — the buy box follows what the product is. `standard` is the page as
  // it was before (the snapshot spec holds it to that); the other kinds build
  // theirs in `./buy-box/*` and ship nothing, so they get no delivery promise
  // and no store availability.
  const buyBoxContext: BuyBoxContext = {
    model,
    locale,
    addToCart: onAddToCart,
    ...(booking ? { booking } : {}),
    runAdd,
    t,
  }
  const buyBox = ((): BuyBoxSlots => {
    switch (model.kind) {
      case 'standard':
        return {
          ...((delivery && now)
            ? {
                renderDeliveryPromise: (variantId: string | undefined) => (
                  <>
                    {delivery && now ? (
                      <VariantDeliveryPromise
                        variantId={variantId}
                        initial={delivery}
                        now={now}
                        locale={locale}
                        labels={promiseLabels}
                      />
                    ) : null}
                    {/* SF 5: under the promise, and asked for only when a
                        shopper opens it (Baymard C17). */}
                    {collectInStore && delivery && now ? (
                      <VariantStoreAvailability
                        variantId={variantId}
                        locale={locale}
                        now={now}
                      />
                    ) : null}
                  </>
                ),
              }
            : {}),
          onAddToCart,
        }
      case 'service':
        return serviceBuyBox(buyBoxContext)
      case 'gift_card':
        return giftCardBuyBox(buyBoxContext)
      case 'digital':
        return digitalBuyBox(buyBoxContext)
    }
  })()

  return (
    <div data-testid="product-scene" onClick={navigateSizeGuide}>
      {giftCardPaused ? (
        <p role="status" className="mx-auto max-w-7xl px-4 pt-4">
          {t('giftCard.failed.kind_not_sellable')}
        </p>
      ) : null}
      <ProductDetail
        renderSave={renderSave}
        {...(extensionPlan
          ? {
              renderDetailsAfter: (variantId: string | undefined) => (
                <ExtensionUIHost
                  plan={extensionPlan}
                  target="product.details.after"
                  deferUntilNearViewport
                  context={{
                    cart: null,
                    delivery: null,
                    product: {
                      id: model.id,
                      selectedVariantId: variantId ?? null,
                    },
                    attributes: {},
                    attributesByExtension: extensionAttributes,
                  }}
                />
              ),
            }
          : {})}
        {...buyBox}
        reviewFilters={reviews.filters}
        onReviewFiltersChange={reviews.setFilters}
        reviewSort={{
          options: reviewSortOptions(tCommon),
          value: reviews.sort,
        }}
        onReviewSortChange={reviews.setSort}
        onSubmitReview={writes.onSubmitReview}
        onHelpfulVote={writes.onHelpfulVote}
        onDeleteReview={id => void writes.onDeleteReview(id)}
        {...(reviews.hasMore ? { onLoadMoreReviews: reviews.loadMore } : {})}
        model={page}
        locale={locale}
        busy={busy}
        labels={pageLabels}
        onAddRecommendedProducts={onAddRecommendedProducts}
        {...(sizeHelpHref ? { sizeHelpHref } : {})}
        {...(sizeAdvice
          ? {
              sizeAdvice: select => (
                <SizeAdvice
                  model={sizeAdvice}
                  labels={sizeAdviceLabels(tCommon)}
                  onSelect={sizeId => {
                    select(sizeId)
                    if (recommendationsAvailable) {
                      React.startTransition(() => {
                        void recordInteraction({
                          feedback: 'recommendation_click',
                          placement: 'pdp_size_advice',
                          requestId: sizeAdvice.requestId,
                          productId: model.id,
                          position: 1,
                        })
                      })
                    }
                  }}
                  onShown={requestId => {
                    if (recommendationsAvailable) {
                      React.startTransition(() => {
                        void recordImpressions({
                          placement: 'pdp_size_advice',
                          requestId,
                          productIds: [model.id],
                        })
                      })
                    }
                  }}
                />
              ),
            }
          : {})}
        {...(shelves
          ? {
              shelves,
              ...(recommendationsAvailable
                ? { telemetry: recommendationTelemetry }
                : {}),
            }
          : {})}
        {...(hype && hype.length > 0 ? { hype } : {})}
        onHypeNotify={onHypeNotify}
        onRaffleEnter={onRaffleEnter}
        raffleEntered={entered}
        {...(hypeClaimHref ? { hypeClaimHref } : {})}
        {...(restockAlerts ? { onNotifyMe } : {})}
        {...(family || tags?.length
          ? {
              // The block's one slot after the overview: the family, then
              // the tags (SF 23, W38).
              family: (
                <>
                  {family ? (
                    <ProductFamilyModels family={family} locale={locale} />
                  ) : null}
                  {tags?.length ? <ProductTags tags={tags} /> : null}
                </>
              ),
            }
          : {})}
        {...(questions
          ? { questions: <ProductQuestions {...questions} locale={locale} /> }
          : {})}
      />
      {stories ? <ProductStories stories={stories} locale={locale} /> : null}
      <MiniCart
        cart={mini.cart}
        open={open}
        onOpenChange={setOpen}
        onQuantityChange={(id, quantity) =>
          void mini.run(
            id,
            () => updateLine(id, quantity),
            quantity === 0 ? () => lineRemoved(mini.cart, id) : undefined
          )
        }
        onRemove={id =>
          void mini.run(
            id,
            () => removeLine(id),
            () => lineRemoved(mini.cart, id)
          )
        }
        locale={locale}
        cartHref={cartHref}
        checkoutHref={checkoutHref}
        checkoutAvailable={checkoutAvailable}
        checkoutUnavailableMessage={tCart('page.checkoutUnavailable')}
        labels={{ ...miniCartLabels(tCart), heading: l.cartHeading }}
        lineLabels={cartLineLabels(tCart)}
        summaryLabels={cartSummaryLabels(tCart)}
        freeShippingLabels={freeShippingLabels(tCart)}
        {...(freeShipping ? { freeShipping } : {})}
        {...(recommendationsAvailable && cartShelf
          ? { shelf: cartShelf, telemetry: recommendationTelemetry }
          : {})}
      />
      <Toaster />
    </div>
  )
}
