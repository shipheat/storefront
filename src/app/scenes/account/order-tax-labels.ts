import type { TaxBreakdownLabels } from '@paakd/design'

type Translate = (key: string) => string

/**
 * Integrate-tax-providers task 28: the tax breakdown's words (`TaxBreakdown`
 * in the order summary). `{amount}`, `{total}`, `{label}` and `{rate}`
 * are filled by the partial.
 */
export const taxBreakdownLabels = (
  t: Translate,
  /** Task 38: a refused mixed basket says what to do instead. */
  detail?: 'mixed_basket'
): TaxBreakdownLabels => ({
  heading: t('checkout.tax.heading'),
  included: t('checkout.tax.included'),
  added: t('checkout.tax.added'),
  noTax: t('checkout.tax.noTax'),
  estimated: t('checkout.tax.estimated'),
  pending: t('checkout.tax.pending'),
  pendingInput: t('checkout.tax.pendingInput'),
  pendingValue: t('checkout.tax.pendingValue'),
  unavailable: t('checkout.tax.unavailable'),
  unsupported:
    detail === 'mixed_basket'
      ? t('checkout.tax.mixedBasket')
      : t('checkout.tax.unsupported'),
  retry: t('checkout.tax.retry'),
  total: t('checkout.tax.total'),
  totalPending: t('checkout.tax.totalPending'),
  giftCard: t('checkout.tax.giftCard'),
  storeCredit: t('checkout.tax.storeCredit'),
  deposit: t('checkout.tax.deposit'),
  amountDue: t('checkout.tax.amountDue'),
  showDetails: t('checkout.tax.showDetails'),
  hideDetails: t('checkout.tax.hideDetails'),
  rate: t('checkout.tax.rate'),
  rateOn: t('checkout.tax.rateOn'),
  treatmentZeroRated: t('checkout.tax.treatmentZeroRated'),
  treatmentExempt: t('checkout.tax.treatmentExempt'),
  treatmentOutsideScope: t('checkout.tax.treatmentOutsideScope'),
  treatmentReverseCharge: t('checkout.tax.treatmentReverseCharge'),
  treatmentNotCalculated: t('checkout.tax.treatmentNotCalculated'),
  kindShipping: t('checkout.tax.kindShipping'),
  kindWrap: t('checkout.tax.kindWrap'),
  kindFee: t('checkout.tax.kindFee'),
  kindVoucher: t('checkout.tax.kindVoucher'),
  kindOther: t('checkout.tax.kindOther'),
  announceTotal: t('checkout.tax.announceTotal'),
  announceDue: t('checkout.tax.announceDue'),
  announcePending: t('checkout.tax.announcePending'),
  announceUnavailable: t('checkout.tax.announceUnavailable'),
})
