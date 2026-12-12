import type { GiftCardFailureReason } from '@paakd/actions'

/**
 * gift-card-labels.ts — a gift card's words, from the `fulfilment`
 * namespace's `giftCard` block (SF Phase 6, task 4). Pure.
 *
 * The product page, the cart and the checkout all load `fulfilment`, so the
 * gift card's words live there under their own key. `t` is next-translate's;
 * a key it cannot find comes back as the key itself, which is why
 * `gift-card-labels.spec.ts` asserts every one against the four locale files.
 */

/** next-translate's `t`, as much of it as these readers use. */
type Translate = (_key: string) => string

/** Every reason `@paakd/actions`' gift-card actions refuse with. */
export const GIFT_CARD_FAILURE_REASONS: readonly GiftCardFailureReason[] = [
  'invalid_recipient',
  'invalid_quantity',
  'recipient_conflict',
  'not_added',
  'recipient_not_saved',
  'rollback_failed',
  'unreachable',
]

/** The sentence for a refused gift-card add or edit. */
export const giftCardFailureMessage = (
  t: Translate,
  reason: GiftCardFailureReason
): string => t(`giftCard.failed.${reason}`)

/** An "other amount" that is none of the gift card's denominations. */
export const giftCardNotADenomination = (t: Translate): string =>
  t('giftCard.notADenomination')

/** The cart's own sentences about a gift-card line. */
export const giftCardCartLabels = (t: Translate) => ({
  required: t('giftCard.cart.required'),
  saveFailed: t('giftCard.cart.saveFailed'),
})

/** `GiftRecipientField`'s labels, for the cart line's recipient dialog. */
export const giftRecipientFieldLabels = (t: Translate) => ({
  heading: t('giftCard.recipient.heading'),
  email: t('giftCard.recipient.email'),
  name: t('giftCard.recipient.name'),
  message: t('giftCard.recipient.message'),
  deliverAt: t('giftCard.recipient.deliverAt'),
  submit: t('giftCard.recipient.submit'),
  busy: t('giftCard.recipient.busy'),
  invalidEmail: t('giftCard.recipient.invalidEmail'),
})
