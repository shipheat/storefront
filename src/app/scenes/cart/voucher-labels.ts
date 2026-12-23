import type { RemoveMyVoucherResult, SaveMyVoucherResult } from '@paakd/actions'
import { cachedListFormat } from '@paakd/design/intl-cache'

/**
 * voucher-labels.ts — the words of the voucher components (SF 15), from the
 * `fulfilment` namespace's `vouchers` block. Pure.
 *
 * The cart and the checkout both load `fulfilment`. `t` is next-translate's;
 * a key it cannot find comes back as the key itself, which is why
 * `voucher-labels.spec.ts` asserts every one against the four locale files.
 * Placeholders are single-braced (`{code}`): next-translate leaves them, and
 * the design package, or `fill` here, puts the value in.
 */

/** next-translate's `t`, as much of it as these readers use. */
type Translate = (_key: string) => string

const fill = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, value),
    template
  )

/** `CartLineVoucherNote`'s labels. */
export const voucherNoteLabels = (t: Translate) => ({
  reasons: {
    not_targeted: t('vouchers.note.not_targeted'),
    voucher_codes_excluded: t('vouchers.note.voucher_codes_excluded'),
    promotions_not_allowed: t('vouchers.note.promotions_not_allowed'),
    gift_card: t('vouchers.note.gift_card'),
  },
  other: t('vouchers.note.other'),
})

/** The voucher rows of `CartSummary`. */
export const voucherSummaryLabels = (t: Translate) => ({
  voucherCovers: t('vouchers.summary.covers'),
  voucherRemove: t('vouchers.summary.remove'),
  voucherRemoveShort: t('vouchers.summary.removeShort'),
  voucherDelivery: t('vouchers.summary.delivery'),
})

/** `PromoCodeField`'s words: the field itself (B982) and its notices. */
export const voucherPromoLabels = (t: Translate) => ({
  // B982: the field's own words, not only its notices.
  collapsed: t('vouchers.field.collapsed'),
  label: t('vouchers.field.label'),
  placeholder: t('vouchers.field.placeholder'),
  apply: t('vouchers.field.apply'),
  remove: t('vouchers.field.remove'),
  noticeReplaced: t('vouchers.notice.replaced'),
  noticeDroppedOne: t('vouchers.notice.droppedOne'),
  noticeDroppedMany: t('vouchers.notice.droppedMany'),
  noticeNothing: t('vouchers.notice.nothing'),
  noticeLimitHint: t('vouchers.notice.limitHint'),
  limitOne: t('vouchers.notice.limitOne'),
  limitMany: t('vouchers.notice.limitMany'),
})

/** `VoucherPicker`'s labels. */
export const voucherPickerLabels = (t: Translate) => ({
  trigger: t('vouchers.picker.trigger'),
  triggerCount: t('vouchers.picker.triggerCount'),
  title: t('vouchers.picker.title'),
  description: t('vouchers.picker.description'),
  limitOne: t('vouchers.notice.limitOne'),
  limitMany: t('vouchers.notice.limitMany'),
  empty: t('vouchers.picker.empty'),
  loading: t('vouchers.picker.loading'),
  error: t('vouchers.picker.error'),
  retry: t('vouchers.picker.retry'),
  saveLabel: t('vouchers.picker.saveLabel'),
  savePlaceholder: t('vouchers.picker.savePlaceholder'),
  save: t('vouchers.picker.save'),
})

/** `VoucherCard`'s labels. */
export const voucherCardLabels = (t: Translate) => ({
  percentOff: t('vouchers.card.percentOff'),
  amountOff: t('vouchers.card.amountOff'),
  validUntil: t('vouchers.card.validUntil'),
  applied: t('vouchers.card.applied'),
  apply: t('vouchers.card.apply'),
  useInstead: t('vouchers.card.useInstead'),
  remove: t('vouchers.card.remove'),
  applyName: t('vouchers.card.applyName'),
  useInsteadName: t('vouchers.card.useInsteadName'),
  removeName: t('vouchers.card.removeName'),
  takesOff: t('vouchers.card.takesOff'),
  coversAll: t('vouchers.card.coversAll'),
  coversSome: t('vouchers.card.coversSome'),
  notCovered: t('vouchers.card.notCovered'),
  replaces: t('vouchers.card.replaces'),
  shippingPending: t('vouchers.card.shippingPending'),
  blockedLimit: t('vouchers.card.blockedLimit'),
  blockedOther: t('vouchers.card.blockedOther'),
  sources: {
    staff: t('vouchers.card.source.staff'),
    saved: t('vouchers.card.source.saved'),
    welcome: t('vouchers.card.source.welcome'),
    birthday: t('vouchers.card.source.birthday'),
  },
  blocked: {
    voucher_limit_reached: t('vouchers.card.blocked.voucher_limit_reached'),
    voucher_covers_nothing: t('vouchers.card.blocked.voucher_covers_nothing'),
    not_eligible: t('vouchers.card.blocked.not_eligible'),
    expired: t('vouchers.card.blocked.expired'),
  },
  forget: t('vouchers.card.forget'),
  forgetName: t('vouchers.card.forgetName'),
  forgetTitle: t('vouchers.card.forgetTitle'),
  forgetDescription: t('vouchers.card.forgetDescription'),
  forgetConfirm: t('vouchers.card.forgetConfirm'),
  forgetCancel: t('vouchers.card.forgetCancel'),
})

/** The checkout summary's footnote; `{amount}` is money. */
export const voucherCheckoutLabels = (t: Translate) => ({
  deliveryDiscount: t('vouchers.checkout.deliveryDiscount'),
})

/** `VoucherShippingBadge`'s labels. */
export const voucherShippingLabels = (t: Translate) => ({
  items: t('vouchers.shipping.items'),
  itemsAndShipping: t('vouchers.shipping.itemsAndShipping'),
  shipping: t('vouchers.shipping.shipping'),
  pending: t('vouchers.shipping.pending'),
})

const REFUSALS = new Set([
  'voucher_limit_reached',
  'voucher_covers_nothing',
  'not_eligible',
  'invalid',
  'too_many_attempts',
  'human_check_required',
  'failed',
])

/**
 * The sentence under the code field for a code the cart refused. `typed` is
 * what the shopper entered, for a refusal that names no code. An unknown
 * code is not repeated back.
 */
export function voucherRefusalMessage(
  t: Translate,
  refusal: { reason: string; code?: string; limit?: number },
  typed = ''
): string {
  const reason = REFUSALS.has(refusal.reason) ? refusal.reason : 'failed'
  if (reason === 'voucher_limit_reached' && refusal.limit === undefined) {
    return t('vouchers.refused.limit_unknown')
  }
  return fill(t(`vouchers.refused.${reason}`), {
    code: refusal.code ?? typed,
    limit: String(refusal.limit ?? ''),
  })
}

/** Why a code could not be saved to the account. */
export type VoucherSaveFailure = Extract<
  SaveMyVoucherResult,
  { ok: false }
>['reason']

export const SAVE_FAILURES: VoucherSaveFailure[] = [
  'signed-out',
  'invalid',
  'already-saved',
  'not-allowed',
  'too-many-attempts',
  'human-check-required',
  'failed',
]

export const voucherSaveMessage = (
  t: Translate,
  reason: VoucherSaveFailure
): string =>
  t(
    `vouchers.picker.saveFailed.${SAVE_FAILURES.includes(reason) ? reason : 'failed'}`
  )

/** Why a saved voucher could not be taken off the account. */
export type VoucherForgetFailure = Extract<
  RemoveMyVoucherResult,
  { ok: false }
>['reason']

export const FORGET_FAILURES: VoucherForgetFailure[] = [
  'signed-out',
  'not-allowed',
  'failed',
]

/** The sentence over the vouchers when one could not be removed. */
export const voucherForgetMessage = (
  t: Translate,
  reason: VoucherForgetFailure,
  code: string
): string =>
  fill(
    t(
      `vouchers.picker.forgetFailed.${FORGET_FAILURES.includes(reason) ? reason : 'failed'}`
    ),
    { code }
  )

/** The confirmation after a code was saved. */
export const voucherSavedMessage = (t: Translate, code: string): string =>
  fill(t('vouchers.picker.saved'), { code })

const DROPPED_WITH_WORDS = new Set(['voucher_covers_nothing', 'not_eligible'])

/**
 * The sentence for codes the cart's last change took off because they
 * stopped applying. Nothing when the limit did it, or when the reasons
 * differ: the code field's notice then says which codes went.
 */
export function voucherDroppedMessage(
  t: Translate,
  dropped: { code: string; reason: string }[] | undefined,
  locale = 'en-GB'
): string | undefined {
  if (!dropped || dropped.length === 0) return undefined
  const reason = dropped[0]!.reason
  if (!DROPPED_WITH_WORDS.has(reason)) return undefined
  if (dropped.some(entry => entry.reason !== reason)) return undefined
  const codes = cachedListFormat(locale, {
    style: 'long',
    type: 'conjunction',
  }).format(dropped.map(entry => entry.code))
  return fill(t(`vouchers.dropped.${reason}`), { codes })
}
