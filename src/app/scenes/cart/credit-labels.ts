import type {
  GiftCardRedeemFailureReason,
  GiftOptionReason,
  StoreCreditFailureReason,
} from '@paakd/actions'
import type { CodeFieldStatus, RedeemPointsFieldLabels } from '@paakd/design'

/**
 * credit-labels.ts — the words for spending a gift card (SF Phase 7, task 2),
 * from the `fulfilment` namespace's `giftCard.redeem` block. Pure.
 *
 * The cart and the checkout both load `fulfilment`, so the field's words live
 * beside the recipient's (`gift-card-labels.ts`). `t` is next-translate's; a
 * key it cannot find comes back as the key itself, which is why
 * `credit-labels.spec.ts` asserts every one against the four locale files.
 */

/** next-translate's `t`, as much of it as these readers use. */
type Translate = (_key: string) => string

/** `GiftCardField`'s labels; `{code}` is the chip's own number. */
export const giftCardRedeemLabels = (t: Translate) => ({
  label: t('giftCard.redeem.label'),
  placeholder: t('giftCard.redeem.placeholder'),
  apply: t('giftCard.redeem.apply'),
  remove: t('giftCard.redeem.remove'),
})

/** The sentence under the field for a card the shop refused. */
export const giftCardRedeemMessage = (
  t: Translate,
  reason: GiftCardRedeemFailureReason
): string => t(`giftCard.redeem.failed.${reason}`)

/** The payment step's panel when the applied credit covers the order. */
export const nothingToPayLabels = (t: Translate) => ({
  heading: t('giftCard.redeem.nothingToPay.heading'),
  body: t('giftCard.redeem.nothingToPay.body'),
  review: t('giftCard.redeem.nothingToPay.review'),
})

/**
 * Integrate-tax-providers task 39 (PRD-Q38): why some credit stayed on the
 * card or account. `{kept}` and `{minimum}` are money.
 */
export const creditKeptBackLabel = (t: Translate): string =>
  t('giftCard.redeem.keptBack')

/**
 * Integrate-tax-providers task 45 (PRD-Q49): iDEAL has no minimum, so paying
 * with it uses all of the credit. `offer` invites it beside the kept-back
 * note, `full` says it happened, `other` goes back to every method.
 */
export const creditIdealLabels = (
  t: Translate
): { offer: string; full: string; other: string } => ({
  offer: t('giftCard.redeem.idealOffer'),
  full: t('giftCard.redeem.idealFull'),
  other: t('giftCard.redeem.payAnotherWay'),
})

/** Task 3: the points field's words, and the two sentences around it. */
export const pointsToCartLabels = (
  t: Translate
): {
  field: Partial<RedeemPointsFieldLabels>
  /** `{code}` is the voucher the points became. */
  applyFailed: string
  failed: string
} => ({
  field: {
    field: t('giftCard.points.field'),
    balance: t('giftCard.points.balance'),
    useAll: t('giftCard.points.useAll'),
    submit: t('giftCard.points.submit'),
    remove: t('giftCard.points.remove'),
    applied: t('giftCard.points.applied'),
    tooMany: t('giftCard.points.tooMany'),
  },
  applyFailed: t('giftCard.points.applyFailed'),
  failed: t('giftCard.points.failed'),
})

/** Task 4: the store-credit toggle's words; `{amount}` is money. */
export const storeCreditLabels = (t: Translate) => ({
  toggle: t('giftCard.storeCredit.toggle'),
  applied: t('giftCard.storeCredit.applied'),
})

/** The sentence under the toggle for credit the shop refused. */
export const storeCreditMessage = (
  t: Translate,
  reason: StoreCreditFailureReason
): string => t(`giftCard.storeCredit.failed.${reason}`)

/** Task 5: the "Earn N points" line's plural forms. */
export const earnLabels = (t: Translate) => ({
  earn: { one: t('giftCard.earn.one'), other: t('giftCard.earn.other') },
})

/** Task 6: `GiftOptionsField`'s words, and the shop's reasons for a no. */
export const giftOptionsLabels = (
  t: Translate
): {
  toggle: string
  message: string
  messagePlaceholder: string
  /** `{count}` characters left. */
  remaining: string
  /** `{price}` is the wrap's charge. */
  wrap: string
  wrapFree: string
  reasons: Record<GiftOptionReason, string>
} => ({
  toggle: t('giftCard.options.toggle'),
  message: t('giftCard.options.message'),
  messagePlaceholder: t('giftCard.options.messagePlaceholder'),
  remaining: t('giftCard.options.remaining'),
  wrap: t('giftCard.options.wrap'),
  wrapFree: t('giftCard.options.wrapFree'),
  reasons: {
    gift_options_unavailable: t(
      'giftCard.options.reasons.gift_options_unavailable'
    ),
    gift_options_not_marked: t(
      'giftCard.options.reasons.gift_options_not_marked'
    ),
    gift_options_kind: t('giftCard.options.reasons.gift_options_kind'),
    gift_message_unavailable: t(
      'giftCard.options.reasons.gift_message_unavailable'
    ),
    gift_message_too_long: t('giftCard.options.reasons.gift_message_too_long'),
    gift_wrap_unavailable: t('giftCard.options.reasons.gift_wrap_unavailable'),
    gift_wrap_excluded: t('giftCard.options.reasons.gift_wrap_excluded'),
  },
})

/** What the field shows: a call in flight beats a refusal beats a card. */
export function giftCardFieldStatus({
  pending,
  message,
  applied,
}: {
  pending: boolean
  message: string | undefined
  applied: number
}): CodeFieldStatus {
  if (pending) return 'pending'
  if (message) return 'error'
  return applied > 0 ? 'applied' : 'idle'
}
