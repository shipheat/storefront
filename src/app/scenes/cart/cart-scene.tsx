'use client'

import {
  CartPage,
  Container,
  FreeShippingProgress,
  PaymentModeNotice,
  ShippingEstimator,
  readyLine,
  type CartModel,
  type ShippingEstimateDestination,
  type ShippingEstimatorStatus,
  type WishlistItemModel,
  EarnPreview,
} from '@paakd/design'
import type {
  BookingPolicyView,
  GiftOptionOffer,
} from '@paakd/actions'
import { useRouter } from 'next/navigation'
import useTranslation from 'next-translate/useTranslation'
import { useEffect, useState } from 'react'

import type { BookedLineLabels } from '../booking/booked-line-labels'
import { useAccess } from '../session/access'
import { useStorefrontStoreApi } from '../store/use-storefront-store'
import { saveCartLineForLater } from '../wishlist/actions'
import { useSavedItems } from '../wishlist/use-saved-items'
import {
  collectionOffer,
  toShippingEstimate,
  type CartDelivery,
  type StorefrontCartLine,
  type StorefrontCartModel,
} from './adapters'
import { estimateDelivery } from './estimate-delivery'
import { VoucherPickerScene } from './voucher-picker-scene'
import {
  voucherDroppedMessage,
  voucherNoteLabels,
  voucherPromoLabels,
  voucherRefusalMessage,
  voucherSummaryLabels,
  voucherShippingLabels,
} from './voucher-labels'
import {
  cartLineLabels,
  cartPageLabels,
  cartSummaryLabels,
  editVariantLabels,
  stockLabels,
  freeShippingLabels,
  savedForLaterLabels,
  shippingEstimatorLabels,
} from './cart-labels'
import {
  giftCardCartLabels,
  giftRecipientFieldLabels,
} from './gift-card-labels'
import {
  applyCode,
  holdStock,
  removeCode,
  removeLine,
  setRecipient,
  updateLine,
} from './line-actions'
import { alertShown, lineRemoved } from '../extensions/checkout-events'
import { changeCartLineVariant, lineVariantOptions } from './line-options'
import { useCartModel } from './use-cart-model'
import type { CartSceneNotice } from './stock-notice'
import { useCartStockHold } from './use-cart-stock-hold'
import { applyCredit, removeCredit } from './credit-actions'
import {
  applyWithCodeHumanCheck,
  useCodeHumanCheck,
} from '../human-check/code-human-check'
import { CreditKeptBackNote } from './credit-kept-back-note'
import {
  creditKeptBackLabel,
  earnLabels,
  giftCardFieldStatus,
  giftCardRedeemLabels,
  giftCardRedeemMessage,
  giftOptionsLabels,
  pointsToCartLabels,
  storeCreditLabels,
  storeCreditMessage,
} from './credit-labels'
import { RedeemPointsToCart } from './redeem-points-to-cart'
import { StoreCreditToggle } from './store-credit-toggle'
import { GiftOptionsLine } from './gift-options-line'

/**
 * SF 6 task 6 — what the cart page read about its booked lines: where each is
 * rebooked, how the appointments are paid, and the line the checkout sent the
 * shopper back for (its hold ran out).
 */
export interface CartSceneBooking {
  /** The booked line whose hold the checkout refused (`?bookingHold=`). */
  holdLapsedLineId?: string
  /** By line id: the product's slot picker, told which line it replaces. */
  rebookHrefs: Record<string, string>
  /** One per distinct payment policy among the booked options. */
  policies: BookingPolicyView[]
  labels: BookedLineLabels
}

/**
 * cart-scene.tsx — the cart page's client half (DS Phase 10, task 04).
 *
 * It exists for one reason: `onClaimExpired`. A raffle claim holds a unit for a
 * few minutes, the line shows the countdown, and the moment it lapses the cart
 * is no longer what the server thinks it is — the hold is released and the line
 * may be gone. `router.refresh()` re-reads the server component rather than
 * mutating a local copy, so what the shopper sees after the clock runs out is
 * what the cart actually contains.
 *
 * DS Phase 13 adds the delivery estimate under the summary: the estimator and
 * the free-shipping progress, and the estimated delivery row they produce.
 * The estimate is kept here, not re-read: storing it does not change the
 * cart's totals, only what the summary can say about delivery.
 *
 * DS Phase 17 adds "Change option" (Baymard C23): the dialog reads the line's
 * product on the server and, once the line is replaced, the page is re-read.
 *
 * SF 2 makes the cart editable (Baymard C1): quantity, remove and promo codes
 * go to `cart/v1` and the page shows the cart each one answers with
 * (`use-cart-model.ts`) — no `router.refresh()` after a line edit. A refused
 * edit keeps the cart and says why: under the code field for a promo code,
 * above the lines for a line.
 *
 * SF 6 task 6: a booked line shows its slot and the time left on its hold.
 * When the hold runs out — on the clock here, or refused at "Place order" —
 * the line says so and links back to its product's slot picker; nothing else
 * in the bag changes. The cart states how its appointments are paid, never an
 * amount: `CartTotals` has no due-now figure to show.
 */
export function CartScene({
  cart,
  locale,
  checkoutAvailable = true,
  checkoutHref,
  checkoutAction,
  hypeNow,
  delivery,
  saved,
  giftRecipientLineId,
  booking,
  loyalty,
  storeCredit,
  giftOffer,
  notice,
}: {
  /**
   * B728/B729: why the shopper was sent back to the cart — their checkout
   * session timed out, or the checkout found a line no longer available.
   */
  notice?: CartSceneNotice
  cart: StorefrontCartModel
  locale: string
  checkoutAvailable?: boolean
  checkoutHref?: string
  checkoutAction?: () => Promise<void>
  /** Freezes every claim countdown; only a story or a spec passes it. */
  hypeNow?: string | number
  /** Absent for an empty cart, or when delivery cannot be estimated. */
  delivery?: CartDelivery
  /** DS 15: the shopper's saved items, shown under the lines (C24). */
  saved?: WishlistItemModel[]
  /**
   * SF 6 task 4: the gift-card line the checkout sent the shopper back to —
   * it has nobody to send the card to. Its recipient field opens on arrival.
   */
  giftRecipientLineId?: string
  /** SF 6 task 6: the booked lines' links, policies and words. */
  booking?: CartSceneBooking
  /** SF 7 task 3: the signed-in shopper's points, when they have any. */
  loyalty?: { balance: number }
  /** SF 7 task 4: the shopper's store credit in the cart's currency. */
  storeCredit?: { balanceMinor: number }
  /**
   * B225: what the shop sells on a gifted line. Absent — not read, or the
   * read failed — shows the field as before, and a refusal says what is not
   * sold.
   */
  giftOffer?: GiftOptionOffer
}) {
  const router = useRouter()
  // SF 17: the page's own words, its lines' and its totals'.
  const { t: tCart } = useTranslation('cart')
  const { t: tCommon } = useTranslation('common')
  const savedItems = useSavedItems()
  const [lineMessage, setLineMessage] = useState<string>()
  // SF 2 — the cart as the service last answered it.
  const model = useCartModel(cart)
  const cartStore = useStorefrontStoreApi()
  // B730: opening the cart puts its units aside for the shopper; B728: the
  // page refreshes on activity, and says so when the session had timed out.
  const { expired, status: stockStatus } = useCartStockHold({
    enabled: model.cart.lines.length > 0,
    cartId: model.cart.id,
    readCartSnapshot: () => cartStore.getState().cart.model,
    hold: holdStock,
    replace: model.replace,
  })
  useEffect(() => {
    if (notice === 'stock_changed') alertShown('stock_changed', 'cart')
  }, [notice])
  // B1028: what happened to the shopper's money is said first.
  const noticeText =
    notice === 'payment_released'
      ? tCart('page.paymentReleased')
      : expired || notice === 'session_expired'
        ? tCart('page.sessionExpired')
        : notice === 'stock_changed'
          ? tCart('page.stockChanged')
          : undefined
  const {
    promoCode: promoMessage,
    giftCard: giftCardMessage,
    ...lineMessages
  } = model.messages
  const promoPending = model.pending.includes('promoCode')
  // SF 7 task 2: a gift card is spent from the cart's own field. A refusal
  // keeps its reason and gets the shop's words here, never the code.
  const giftCardPending = model.pending.includes('giftCard')
  // B856: after three wrong codes, a human check under the field typed in.
  const promoCheck = useCodeHumanCheck(locale)
  const giftCheck = useCodeHumanCheck(locale)
  const spendGiftCard = (edit: () => ReturnType<typeof applyCredit>) =>
    model.run('giftCard', async () => {
      const answer = await edit()
      return answer.ok
        ? answer
        : { ...answer, message: giftCardRedeemMessage(t, answer.reason) }
    })

  // DS 15: a line saved for later leaves the cart for the saved section; the
  // page is re-read so both show what the server now holds.
  const onSaveForLater = async (lineId: string) => {
    setLineMessage(undefined)
    try {
      const answer = await saveCartLineForLater(lineId)
      if (answer.ok) {
        lineRemoved(model.cart, lineId)
        router.refresh()
      } else setLineMessage(answer.message)
    } catch {
      setLineMessage(tCart('lineFailed'))
    }
  }
  // SF 5: the one sentence this scene writes itself. SF 6: and a gift
  // card's.
  const { t } = useTranslation('fulfilment')
  const giftLabels = giftCardCartLabels(t)
  // Both the typed field and the account picker use the same cart edit.
  const applyVoucherCode = (code: string) =>
    model.run('promoCode', async () => {
      const answer = await applyWithCodeHumanCheck(promoCheck, token =>
        token ? applyCode(code, token) : applyCode(code)
      )
      if (answer.ok || !answer.reason) return answer
      return {
        ...answer,
        message: voucherRefusalMessage(
          t,
          { reason: answer.reason, code: answer.code, limit: answer.limit },
          code
        ),
      }
    })
  const removeVoucherCode = (code: string) =>
    model.run('promoCode', () => removeCode(code))
  const access = useAccess()
  const cartVersion = [
    model.cart.lines.map(line => `${line.id}:${line.quantity}`).join(','),
    model.cart.promoCodes.map(promo => promo.code).join(','),
    model.cart.totals.total.amountMinor,
    model.cart.totals.shipping?.amountMinor ?? '',
  ].join('|')
  const voucherSlot =
    access.kind === 'customer' && model.cart.lines.length > 0 ? (
      <VoucherPickerScene
        locale={locale}
        cartVersion={cartVersion}
        onApply={applyVoucherCode}
        onRemove={removeVoucherCode}
      />
    ) : undefined

  // SF 6 task 4: why the shopper is here, until that line has a recipient.
  const giftMissing =
    giftRecipientLineId !== undefined &&
    model.cart.lines.some(
      line => line.id === giftRecipientLineId && !line.giftRecipient
    )
  // SF 6 task 6: the lapsed holds — the one the checkout named, and any whose
  // clock runs out while the page is open.
  const [lapsed, setLapsed] = useState<string[]>(() =>
    booking?.holdLapsedLineId ? [booking.holdLapsedLineId] : []
  )
  const holdMissing =
    booking?.holdLapsedLineId !== undefined &&
    model.cart.lines.some(line => line.id === booking.holdLapsedLineId)
  const message =
    lineMessage ??
    Object.values(lineMessages)[0] ??
    savedItems.message ??
    (giftMissing ? giftLabels.required : undefined) ??
    (holdMissing ? booking?.labels.lapsedMessage : undefined) ??
    (stockStatus === 'failed' ? tCart('lineFailed') : undefined)
  const [estimate, setEstimate] = useState(delivery)
  const [status, setStatus] = useState<ShippingEstimatorStatus>('idle')
  // `router.refresh()` (a lapsed claim) re-renders the server page with a new
  // delivery column — a removed line changes the free-shipping remainder.
  // Adopt it during render, not in an effect, so the stale one never paints.
  const [serverDelivery, setServerDelivery] = useState(delivery)
  if (serverDelivery !== delivery) {
    setServerDelivery(delivery)
    setEstimate(delivery)
    setStatus('idle')
  }

  const onEstimate = async (destination: ShippingEstimateDestination) => {
    setStatus('loading')
    let result: Awaited<ReturnType<typeof estimateDelivery>>
    try {
      result = await estimateDelivery(destination)
    } catch {
      // The action never throws, but the request carrying it can: the
      // network drops, or a deploy retires the action's id. That is a failed
      // estimate, not a spinner that never stops.
      setStatus('error')
      return
    }
    if (!result.ok) {
      setStatus('error')
      return
    }
    // The answer is the cart re-read for this destination, so it replaces
    // everything it decides: no free-shipping line means this destination
    // has no free option, not "keep the previous one".
    setEstimate(current => ({
      countries: current?.countries ?? [],
      destination: result.destination ?? destination,
      options: result.options,
      freeShipping: result.freeShipping,
    }))
    setStatus('idle')
  }

  const destination = estimate?.destination
  // SF 5: there is another way to get this cart — one line, from the store
  // that could have it ready first (Baymard C17's cart half).
  const collect = collectionOffer(estimate?.options)
  const collectLine = collect
    ? readyLine(collect.readyFrom, {
        timezone: collect.timezone,
        now: new Date().toISOString(),
        locale,
      })
    : undefined
  const paymentNotices =
    booking && booking.policies.length > 0 ? (
      <div className="flex flex-col gap-1" data-testid="cart-booking-payment">
        {booking.policies.map(policy => (
          <PaymentModeNotice
            key={`${policy.mode}:${policy.depositPercent}:${policy.cardRequiredAtVenue}`}
            policy={policy}
            locale={locale}
            labels={booking.labels.paymentMode}
            className="text-muted-foreground"
          />
        ))}
      </div>
    ) : null
  const deliveryExtras =
    estimate && (estimate.freeShipping || estimate.countries.length > 0) ? (
      <>
        {estimate.freeShipping ? (
          <FreeShippingProgress
            freeShipping={estimate.freeShipping}
            locale={locale}
            labels={freeShippingLabels(tCart)}
          />
        ) : null}
        {estimate.countries.length > 0 ? (
          <ShippingEstimator
            countries={estimate.countries}
            value={destination}
            // A collection is not an estimate for a destination: it is the
            // shopper coming to the goods, and it has no dates to list.
            result={
              destination
                ? estimate.options?.filter(
                    option => (option.kind ?? 'delivery') === 'delivery'
                  )
                : undefined
            }
            status={status}
            onEstimate={onEstimate}
            locale={locale}
            labels={shippingEstimatorLabels(tCart)}
          />
        ) : null}
        {collect ? (
          <p
            data-testid="cart-collection-line"
            className="text-body-sm text-muted-foreground"
          >
            {t('cartLine', { store: collect.storeName })}
            {collectLine ? ` — ${collectLine}` : ''}
          </p>
        ) : null}
      </>
    ) : null
  // SF 7 task 3: points into a voucher, for a shopper who has some.
  const pointsField =
    loyalty && loyalty.balance > 0 && model.cart.lines.length > 0 ? (
      <RedeemPointsToCart
        balance={loyalty.balance}
        currency={model.cart.totals.currency}
        locale={locale}
        labels={pointsToCartLabels(t)}
        onApplied={model.replace}
      />
    ) : null
  // SF 7 task 4: store credit on or off, for a shopper who has some.
  const appliedCredit = (model.cart as StorefrontCartModel).storeCredit
  // SF 15: a refusal about the code just entered takes precedence.
  const voucherCart = model.cart as StorefrontCartModel
  const droppedMessage = promoMessage
    ? undefined
    : voucherDroppedMessage(t, voucherCart.droppedVouchers, locale)
  const promoNotice =
    promoMessage || droppedMessage ? undefined : voucherCart.promoNotice
  const promoText = promoMessage ?? droppedMessage
  const creditToggle =
    storeCredit &&
    storeCredit.balanceMinor > 0 &&
    model.cart.lines.length > 0 ? (
      <StoreCreditToggle
        balance={{
          amountMinor: storeCredit.balanceMinor,
          currency: model.cart.totals.currency,
        }}
        {...(appliedCredit ? { applied: appliedCredit } : {})}
        locale={locale}
        labels={{
          ...storeCreditLabels(t),
          failed: reason => storeCreditMessage(t, reason),
        }}
        onChange={model.replace}
      />
    ) : null
  // SF 7 task 5: what this cart would earn — the server's figure for a
  // signed-in shopper (`Cart.points_preview`), so a guest sees nothing.
  const pointsPreview = (model.cart as StorefrontCartModel).pointsPreview ?? 0
  const earnLine =
    pointsPreview > 0 ? (
      <EarnPreview
        amountMinor={pointsPreview}
        pointsPerMinorUnit={1}
        locale={locale}
        labels={earnLabels(t)}
      />
    ) : null
  // Integrate-tax-providers task 39 (PRD-Q38): why a gift card or store
  // credit covers a little less than it could.
  const keptBack = (model.cart as StorefrontCartModel).creditKeptBack
  const creditNote = keptBack ? (
    <CreditKeptBackNote
      keptBack={keptBack}
      locale={locale}
      label={creditKeptBackLabel(t)}
    />
  ) : null
  const summaryExtras =
    paymentNotices ||
    deliveryExtras ||
    pointsField ||
    creditToggle ||
    creditNote ||
    earnLine ? (
      <>
        {paymentNotices}
        {deliveryExtras}
        {earnLine}
        {creditToggle}
        {creditNote}
        {pointsField}
      </>
    ) : undefined

  return (
    <>
      {message ? (
        <Container>
          <p
            data-testid="cart-scene-message"
            // SF 16 task 7 (plan V10): every one of these asks the shopper to
            // act (a refusal, a missing gift recipient, a lapsed hold), so it
            // reads as one, not as muted small print.
            role="alert"
            className="pt-6 text-body-sm text-destructive"
          >
            {message}
          </p>
        </Container>
      ) : null}
      <CartPage
        aria-busy={stockStatus === 'pending'}
        cart={model.cart}
        locale={locale}
        labels={cartPageLabels(tCart)}
        {...(noticeText ? { notice: noticeText } : {})}
        savedLabels={savedForLaterLabels(tCart)}
        editVariantLabels={{
          ...editVariantLabels(tCart),
          // B981: the chosen option's stock, in the product page's words.
          availability: stockLabels(tCommon),
        }}
        // A booked line's words win over the cart's (SF 6 task 6).
        lineLabels={{
          ...cartLineLabels(tCart),
          ...(booking ? booking.labels.line : {}),
        }}
        hypeNow={hypeNow}
        checkoutHref={checkoutHref ?? `/${locale}/cart`}
        checkoutAction={checkoutAction}
        checkoutAvailable={checkoutAvailable}
        checkoutUnavailableMessage={tCart('page.checkoutUnavailable')}
        continueHref={`/${locale}`}
        onClaimExpired={() => router.refresh()}
        summaryExtras={summaryExtras}
        shippingEstimate={toShippingEstimate(
          estimate?.options,
          destination?.countryCode
        )}
        onSaveForLater={onSaveForLater}
        savedForLater={saved}
        onMoveSavedToCart={savedItems.onMoveToCart}
        onRemoveSaved={savedItems.onRemove}
        savedBusyId={savedItems.busyId}
        loadLineOptions={lineId => lineVariantOptions(lineId, locale)}
        onChangeLineVariant={async (lineId, variantId) => {
          const result = await changeCartLineVariant(lineId, variantId)
          if (result.ok) router.refresh()
          return result
        }}
        // SF 2 — line edits and promo codes.
        onQuantityChange={(lineId, quantity) =>
          void model.run(
            lineId,
            () => updateLine(lineId, quantity),
            quantity === 0 ? () => lineRemoved(model.cart, lineId) : undefined
          )
        }
        onRemove={lineId =>
          void model.run(
            lineId,
            () => removeLine(lineId),
            () => lineRemoved(model.cart, lineId)
          )
        }
        // SF 6 task 4 — who a gift card is for, and the day it is sent.
        onGiftRecipientChange={(lineId, recipient) =>
          void model.run(lineId, async () => {
            const answer = await setRecipient(lineId, recipient)
            return answer.ok
              ? answer
              : { ...answer, message: giftLabels.saveFailed }
          })
        }
        giftRecipientSchedulable
        giftRecipientLabels={giftRecipientFieldLabels(t)}
        {...(giftRecipientLineId ? { giftRecipientLineId } : {})}
        // SF 6 task 6 — booked lines: the hold, and a way back when it lapses.
        {...(booking
          ? {
              holdLabels: booking.labels.hold,
              holdLapsedLineIds: lapsed,
              rebookHref: (lineId: string) => booking.rebookHrefs[lineId],
              onHoldExpired: (lineId: string) =>
                setLapsed(current =>
                  current.includes(lineId) ? current : [...current, lineId]
                ),
            }
          : {})}
        onApplyPromoCode={code => void applyVoucherCode(code)}
        onRemovePromoCode={code => void removeVoucherCode(code)}
        {...(voucherSlot ? { voucherSlot } : {})}
        promoStatus={
          promoPending
            ? 'pending'
            : promoMessage
              ? 'error'
              : model.cart.promoCodes.length > 0
                ? 'applied'
                : 'idle'
        }
        {...(promoText ? { promoMessage: promoText } : {})}
        {...(promoNotice ? { promoNotice } : {})}
        promoLabels={voucherPromoLabels(t)}
        voucherNoteLabels={voucherNoteLabels(t)}
        summaryLabels={{
          ...cartSummaryLabels(tCart),
          ...voucherSummaryLabels(t),
        }}
        voucherShippingLabels={voucherShippingLabels(t)}
        onApplyGiftCard={code =>
          void spendGiftCard(() =>
            applyWithCodeHumanCheck(giftCheck, token =>
              token ? applyCredit(code, token) : applyCredit(code)
            )
          )
        }
        {...(promoCheck.field ? { promoHumanCheckSlot: promoCheck.field } : {})}
        {...(giftCheck.field
          ? { giftCardHumanCheckSlot: giftCheck.field }
          : {})}
        onRemoveGiftCard={code => void spendGiftCard(() => removeCredit(code))}
        giftCardStatus={giftCardFieldStatus({
          pending: giftCardPending,
          message: giftCardMessage,
          applied: model.cart.giftCards.length,
        })}
        {...(giftCardMessage ? { giftCardMessage } : {})}
        giftCardLabels={giftCardRedeemLabels(t)}
        // SF 7 task 6: gift options under each physical line (Phase 93). A
        // wrap charge is a line too, with nothing of its own to set. B225: a
        // shop that sells neither a note nor wrap shows no field at all.
        lineExtras={line =>
          line.kind === 'physical' &&
          !line.isGiftWrap &&
          offersGiftOptions(giftOffer) ? (
            <GiftOptionsLine
              line={line as StorefrontCartLine}
              {...wrapPriceProp(
                wrapPriceFor(model.cart.lines, line.id) ??
                  offeredWrapPrice(giftOffer, model.cart.totals.currency)
              )}
              {...(giftOffer
                ? {
                    messagesEnabled: giftOffer.messagesEnabled,
                    wrapEnabled: giftOffer.wrapEnabled,
                    maxLength: giftOffer.messageMaxLength,
                  }
                : {})}
              locale={locale}
              labels={giftOptionsLabels(t)}
              onChange={model.replace}
            />
          ) : null
        }
      />
    </>
  )
}

/** B225: an unread offer offers everything; a read one, what it says. */
function offersGiftOptions(offer: GiftOptionOffer | undefined): boolean {
  return !offer || offer.messagesEnabled || offer.wrapEnabled
}

/**
 * B225: the wrap's price from the shop's offer, in the cart's currency — the
 * cart prices wrap with the same number. Free wrap has no price to print.
 */
function offeredWrapPrice(
  offer: GiftOptionOffer | undefined,
  currency: string
): { amountMinor: number; currency: string } | undefined {
  return offer?.wrapEnabled && offer.wrapPriceMinor > 0
    ? { amountMinor: offer.wrapPriceMinor, currency }
    : undefined
}

const wrapPriceProp = (
  wrapPrice: { amountMinor: number; currency: string } | undefined
) => (wrapPrice ? { wrapPrice } : {})

/** The wrap charge the cart carries for `lineId`, priced by its own line. */
function wrapPriceFor(
  lines: CartModel['lines'],
  lineId: string
): { amountMinor: number; currency: string } | undefined {
  const charge = lines.find(
    line => line.isGiftWrap && line.giftWrapParentId === lineId
  )
  return charge ? charge.lineTotal : undefined
}
