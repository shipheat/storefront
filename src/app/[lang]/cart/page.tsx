import { CodeHumanCheckProvider } from '@app/scenes/human-check/code-human-check'
import {
  existingCart,
  deliveryCountries,
  getGiftOptionOffer,
  getLoyaltyAccount,
  getMyStoreCredit,
  getCustomerSession,
  listWishlist,
  shippingOptionsForCart,
  getHumanCheckSiteKey,
} from '@paakd/actions'
import { bookedLineLabels } from '@app/scenes/booking/booked-line-labels'
import {
  BOOKING_HOLD_PARAM,
  bookingHoldTarget,
  rebookPath,
} from '@app/scenes/booking/booked-line-target'
import { readCartBookingPolicies } from '@app/scenes/booking/cart-booking-policies'
import { CartScene, type CartSceneBooking } from '@app/scenes/cart/cart-scene'
import { CART_NOTICE_PARAM, cartNoticeOf } from '@app/scenes/cart/stock-notice'
import {
  bookedLineRefs,
  toCartModel,
  type CartDelivery,
  type StorefrontCartLine,
  type WireCart,
} from '@app/scenes/cart/adapters'
import {
  GIFT_RECIPIENT_PARAM,
  giftRecipientTarget,
} from '@app/scenes/cart/gift-recipient-target'
import { creditIn } from '@app/scenes/cart/credit-in'
import { toWishlistModel } from '@app/scenes/wishlist/adapters'
import {
  Alert,
  AlertDescription,
  Container,
  type CartLineModel,
} from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { StorefrontEvent } from '@app/scenes/extensions/storefront-events'
import { checkoutEnabled, guestCheckoutEnabled } from '@app/lib/flags'
import { checkoutHandoff } from '@app/lib/checkout-handoff'

interface Props {
  params: Promise<{ lang: string }>
  /**
   * SF 6: `giftRecipient` names the gift-card line the checkout sent back;
   * `bookingHold` the booked line whose hold it refused.
   */
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

/**
 * `/[lang]/cart` — the storefront's cart (DS Phase 10, task 04).
 *
 * The first cart page this storefront has had. It reads the shopper's cart on
 * the server and hands it to the design package's `CartPage`. A browser with
 * no cart yet sees the empty cart: the page never creates one (B140) — a page
 * render may not write the cart cookie, and doing so made `/cart` fail for
 * every new visitor. Carts are created by the Server Actions that add to one
 * (`addToCart`, the raffle claim, "move to cart").
 *
 * Rendered dynamically: a cart is per-shopper by definition, and the cookie it
 * is read from would otherwise be baked into a static page.
 */
export const dynamic = 'force-dynamic'

/**
 * What the cart can say about delivery before checkout (DS Phase 13): the
 * estimator's countries, and the destination the basket remembers with its
 * options. Nothing when the countries cannot be read — the cart still renders,
 * without an estimator — and no options without a destination.
 */
async function loadDelivery(): Promise<CartDelivery | undefined> {
  const [countries, shipping] = await Promise.all([
    deliveryCountries(),
    shippingOptionsForCart(),
  ])
  if (!countries.ok || countries.countries.length === 0) return undefined
  if (!shipping.ok) return { countries: countries.countries }
  return {
    countries: countries.countries,
    ...(shipping.freeShipping ? { freeShipping: shipping.freeShipping } : {}),
    ...(shipping.destination
      ? { destination: shipping.destination, options: shipping.options }
      : {}),
  }
}

/**
 * SF 6 task 6 — the booked lines: where each is rebooked, how the visits are
 * paid (the menu's policy; the cart has no amounts to show), and the line the
 * checkout sent the shopper back for. Nothing for a cart without bookings —
 * and no menu read either.
 */
async function loadBooking(
  wire: WireCart,
  lines: Pick<CartLineModel, 'id' | 'booking'>[],
  lang: string,
  requested: string | undefined
): Promise<CartSceneBooking | undefined> {
  const refs = bookedLineRefs(wire)
  const ids = Object.keys(refs)
  if (ids.length === 0) return undefined
  const policies = await readCartBookingPolicies(refs)
  const { t } = createTranslation('bookings')
  const holdLapsedLineId = bookingHoldTarget(lines, requested, Date.now())
  return {
    rebookHrefs: Object.fromEntries(
      ids.map(id => [id, rebookPath(lang, refs[id]!.productId, id)])
    ),
    policies,
    labels: bookedLineLabels(t),
    ...(holdLapsedLineId ? { holdLapsedLineId } : {}),
  }
}

export default async function CartRoutePage({ params, searchParams }: Props) {
  const { lang } = await params
  const query = await searchParams
  const requested = query?.[GIFT_RECIPIENT_PARAM]
  const lapsedHold = query?.[BOOKING_HOLD_PARAM]
  // B728/B729: why the checkout sent the shopper back here.
  const notice = cartNoticeOf(query?.[CART_NOTICE_PARAM])
  // DS 15: the saved items are read beside the cart — the same list as the
  // wishlist (Baymard C24). A list that cannot be read hides the section.
  const [found, list, checkoutAvailable, guestsAllowed] = await Promise.all([
    existingCart(),
    listWishlist(),
    checkoutEnabled(),
    guestCheckoutEnabled(),
  ])
  const session =
    checkoutAvailable && !guestsAllowed ? await getCustomerSession() : undefined
  const signInFirst = !guestsAllowed && session?.status !== 'success'
  // No cart yet is an empty cart, not a failure.
  const cart = found ?? { ok: true as const, cartId: '', cart: {} }
  const saved = list.ok ? toWishlistModel(list, lang).items : []
  const model = cart.ok ? toCartModel(cart.cart as WireCart, lang) : undefined
  // Delivery is asked about only for a cart with something to deliver; the
  // express wallets (SF 2, Baymard C16) only for a cart with lines.
  // B225: what the shop sells on a gifted line, read only for a cart with a
  // physical line to gift (a wrap charge is a line with nothing to set).
  const giftable = model?.lines.some(
    line => line.kind === 'physical' && !line.isGiftWrap
  )
  const [delivery, booking, account, credit, gifts] =
    await Promise.all([
      model?.requiresShipping ? loadDelivery() : undefined,
      model && cart.ok
        ? loadBooking(
            cart.cart as WireCart,
            model.lines,
            lang,
            typeof lapsedHold === 'string' ? lapsedHold : undefined
          )
        : undefined,
      // SF 7 task 3: points, for a signed-in shopper with lines to spend them
      // on; a guest answers `not_signed_in`, which is "no points".
      model && model.lines.length > 0 ? getLoyaltyAccount() : undefined,
      // SF 7 task 4: likewise the store credit, in the cart's currency.
      model && model.lines.length > 0 ? getMyStoreCredit() : undefined,
      giftable ? getGiftOptionOffer() : undefined,
    ])
  const giftOffer = gifts?.ok ? gifts.offer : undefined
  const loyalty =
    account?.ok && account.account.enabled && account.account.pointsBalance > 0
      ? { balance: account.account.pointsBalance }
      : undefined
  const storeCredit =
    credit && model ? creditIn(credit, model.totals.currency) : undefined
  // SF 6 task 4: the line whose recipient field opens on arrival.
  const giftRecipientLineId = model
    ? giftRecipientTarget(
        model.lines,
        typeof requested === 'string' ? requested : undefined
      )
    : undefined

  // B856: the code fields' human check, after three wrong codes.
  const humanCheckSiteKey = await getHumanCheckSiteKey()
  return (
    // SF 16 task 8: no `cart-page` test id here — the block's root carries
    // it, and two made every `getByTestId('cart-page')` ambiguous.
    <div>
      {model ? (
        <StorefrontEvent
          name="cart_viewed"
          context={{
            lines: (model.lines as StorefrontCartLine[]).flatMap(line =>
              line.productId
                ? [
                    {
                      productId: line.productId,
                      variantId: line.variantId,
                      title: line.title,
                      quantity: line.quantity,
                      unitPrice: line.unitPrice,
                      lineTotal: line.lineTotal,
                    },
                  ]
                : []
            ),
            totals: model.totals,
          }}
        />
      ) : null}
      <CodeHumanCheckProvider siteKey={humanCheckSiteKey}>
        <main>
          {query?.checkout === 'unavailable' ? (
            <Container className="py-4">
              <Alert variant="destructive" role="alert">
                <AlertDescription>
                  {createTranslation('cart').t('page.checkoutLinkUnavailable')}
                </AlertDescription>
              </Alert>
            </Container>
          ) : null}
          {cart.ok ? (
            <CartScene
              checkoutAvailable={checkoutAvailable}
              {...(signInFirst
                ? { checkoutHref: `/${lang}/sign-in?next=${encodeURIComponent(`/${lang}/cart`)}` }
                : { checkoutAction: checkoutHandoff.bind(null, lang) })}
              {...(notice ? { notice } : {})}
              cart={model ?? toCartModel(cart.cart as WireCart, lang)}
              locale={lang}
              delivery={delivery}
              saved={saved}
                {...(giftRecipientLineId ? { giftRecipientLineId } : {})}
              {...(booking ? { booking } : {})}
              {...(loyalty ? { loyalty } : {})}
              {...(storeCredit ? { storeCredit } : {})}
              {...(giftOffer ? { giftOffer } : {})}
              />
          ) : (
            // A cart that could not be created is not an empty cart: saying so
            // is the difference between "you have not added anything" and "we
            // could not reach the shop".
            <Container className="py-8">
              <Alert variant="destructive" data-testid="cart-unavailable">
                <AlertDescription>{cart.message}</AlertDescription>
              </Alert>
            </Container>
          )}
        </main>
      </CodeHumanCheckProvider>
    </div>
  )
}
