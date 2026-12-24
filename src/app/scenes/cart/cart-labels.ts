/**
 * cart-labels.ts — the cart's lines and totals in the shop's words, from the
 * `cart` namespace (SF 17). Pure.
 *
 * The cart page, the mini-cart and the checkout's order summary draw the same
 * `CartLine` and `CartSummary`; each passes these, so a German shop shows a
 * German basket wherever it is shown. `t` is next-translate's
 * (`useTranslation('cart')`), which answers a missing key with the key itself —
 * `cart-labels.spec.ts` holds every key against the four locale files.
 */
import type {
  AvailabilityLabels,
  CartLineLabels,
  CartPageLabels,
  CartSummaryLabels,
  EditLineVariantDialogLabels,
  FreeShippingProgressLabels,
  MiniCartLabels,
  SavedForLaterLabels,
  ShippingEstimatorLabels,
} from '@paakd/design'

/** next-translate's `t`, as much of it as these readers use. */
type Translate = (_key: string) => string

export const cartSummaryLabels = (t: Translate): CartSummaryLabels => ({
  heading: t('totals.heading'),
  subtotal: t('totals.subtotal'),
  discount: t('totals.discount'),
  giftCard: t('totals.giftCard'),
  storeCredit: t('totals.storeCredit'),
  shipping: t('totals.shipping'),
  shippingFree: t('totals.shippingFree'),
  shippingUnknown: t('totals.shippingUnknown'),
  tax: t('totals.tax'),
  taxIncluded: t('totals.taxIncluded'),
  total: t('totals.total'),
  dueNow: t('totals.dueNow'),
  dueLater: t('totals.dueLater'),
  shippingEstimated: t('totals.shippingEstimated'),
  estimated: t('totals.estimated'),
  estimatedTotal: t('totals.estimatedTotal'),
  voucherCovers: t('totals.voucherCovers'),
  voucherRemove: t('totals.voucherRemove'),
  voucherRemoveShort: t('totals.voucherRemoveShort'),
  voucherDelivery: t('totals.voucherDelivery'),
})

export const cartLineLabels = (t: Translate): CartLineLabels => ({
  quantity: t('line.quantity'),
  remove: t('line.remove'),
  saveForLater: t('line.saveForLater'),
  giftTo: t('line.giftTo'),
  giftToEmail: t('line.giftToEmail'),
  bookingWith: t('line.bookingWith'),
  booking: t('line.booking'),
  removeServiceTitle: t('line.removeServiceTitle'),
  removeServiceDescription: t('line.removeServiceDescription'),
  removeServiceConfirm: t('line.removeServiceConfirm'),
  removeServiceCancel: t('line.removeServiceCancel'),
  claimHold: t('line.claimHold'),
  editGiftRecipient: t('line.editGiftRecipient'),
  addGiftRecipient: t('line.addGiftRecipient'),
  giftRecipientTitle: t('line.giftRecipientTitle'),
  giftSendOn: t('line.giftSendOn'),
  editVariant: t('line.editVariant'),
  editVariantName: t('line.editVariantName'),
  gift: t('line.gift'),
  giftMessage: t('line.giftMessage'),
  holdLapsed: t('line.holdLapsed'),
  rebook: t('line.rebook'),
  // B728: a line whose stock ran out.
  notForCheckout: t('line.notForCheckout'),
  notForCheckoutSoldOut: t('line.notForCheckoutSoldOut'),
  notForCheckoutShort: t('line.notForCheckoutShort'),
  // B731: few left.
  onlyLeft: t('line.onlyLeft'),
})

/** The cart page's own words (SF 17 task 4). */
export const cartPageLabels = (t: Translate): CartPageLabels => ({
  heading: t('page.heading'),
  checkout: t('page.checkout'),
  continueShopping: t('page.continueShopping'),
  empty: t('page.empty'),
  emptyHint: t('page.emptyHint'),
  upsell: t('page.upsell'),
  editVariantLoadFailed: t('page.editVariantLoadFailed'),
  editVariantSaveFailed: t('page.editVariantSaveFailed'),
  checkoutBlocked: t('page.checkoutBlocked'),
})

export const savedForLaterLabels = (t: Translate): SavedForLaterLabels => ({
  heading: t('saved.heading'),
  item: {
    moveToCart: t('saved.item.moveToCart'),
    removeText: t('saved.item.removeText'),
    remove: t('saved.item.remove'),
    unavailable: t('saved.item.unavailable'),
    unknownProduct: t('saved.item.unknownProduct'),
  },
})

export const editVariantLabels = (
  t: Translate
): EditLineVariantDialogLabels => ({
  title: t('editVariant.title'),
  loading: t('editVariant.loading'),
  onlyOne: t('editVariant.onlyOne'),
  update: t('editVariant.update'),
  cancel: t('editVariant.cancel'),
  close: t('editVariant.close'),
  colour: t('editVariant.colour'),
})

/**
 * B981: a stock state's words. `t` is the `common` namespace's: these are the
 * product page's own (`productPage.buyBox.availability`), so the basket's
 * change-option dialog says "Op voorraad" where the product page does.
 */
export const stockLabels = (t: Translate): AvailabilityLabels => ({
  in_stock: t('productPage.buyBox.availability.in_stock'),
  low_stock: t('productPage.buyBox.availability.low_stock'),
  low_stock_count: t('productPage.buyBox.availability.low_stock_count'),
  coming_soon: t('productPage.buyBox.availability.coming_soon'),
  sold_out: t('productPage.buyBox.availability.sold_out'),
  preorder: t('productPage.buyBox.availability.preorder'),
  notify: t('productPage.buyBox.availability.notify'),
})

export const freeShippingLabels = (
  t: Translate
): FreeShippingProgressLabels => ({
  remaining: t('freeShipping.remaining'),
  reached: t('freeShipping.reached'),
  progress: t('freeShipping.progress'),
})

export const shippingEstimatorLabels = (
  t: Translate
): ShippingEstimatorLabels => ({
  title: t('estimator.title'),
  country: t('estimator.country'),
  postalCode: t('estimator.postalCode'),
  optional: t('estimator.optional'),
  submit: t('estimator.submit'),
  loading: t('estimator.loading'),
  error: t('estimator.error'),
  invalidPostalCode: t('estimator.invalidPostalCode'),
  unserved: t('estimator.unserved'),
  free: t('estimator.free'),
})

/** The mini-cart's words but its heading, which the product page words
 * (`common`'s `productPage.scene.cartHeading`). */
export const miniCartLabels = (
  t: Translate
): Omit<MiniCartLabels, 'heading'> => ({
  checkout: t('mini.checkout'),
  viewCart: t('mini.viewCart'),
  empty: t('mini.empty'),
  emptyHint: t('mini.emptyHint'),
  popular: t('mini.popular'),
})
