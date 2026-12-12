/**
 * fulfilment-labels.ts — the collection's words, from the `fulfilment`
 * namespace (SF Phase 5, task 7). Pure.
 *
 * The design system ships English defaults for every one of these; what the
 * app owns is the translation, so each surface passes the labels it mounts and
 * a shop in Dutch or German never shows a mixed screen. `t` is next-translate's
 * (`useTranslation('fulfilment')`), and a key it cannot find comes back as the
 * key itself — which is why every one of them is asserted against the four
 * locale files in `fulfilment-labels.spec.ts`.
 */

/** next-translate's `t`, as much of it as these readers use. */
type Translate = (_key: string) => string

export const methodLabels = (t: Translate) => ({
  group: t('methods.group'),
  delivery: t('methods.delivery'),
  pickup: t('methods.pickup'),
  pickupPoint: t('methods.pickupPoint'),
})

export const storePickerLabels = (t: Translate) => ({
  group: t('stores.group'),
  empty: t('stores.empty'),
  free: t('stores.free'),
  distance: t('stores.distance'),
  openUntil: t('stores.openUntil'),
  closed: t('stores.closed'),
  hoursNotSet: t('stores.hoursNotSet'),
  showHours: t('stores.showHours'),
  instructions: t('stores.instructions'),
  inStock: t('stores.inStock'),
  shipToStore: t('stores.shipToStore'),
  unavailable: t('stores.unavailable'),
  reasonOutOfStock: t('stores.reasonOutOfStock'),
  reasonPreorder: t('stores.reasonPreorder'),
  reasonClosed: t('stores.reasonClosed'),
})

export const pickupPointLabels = (t: Translate) => ({
  search: t('points.search'),
  queryLabel: t('points.queryLabel'),
  queryPlaceholder: t('points.queryPlaceholder'),
  submit: t('points.submit'),
  idle: t('points.idle'),
  loading: t('points.loading'),
  empty: t('points.empty'),
  unavailable: t('points.unavailable'),
  group: t('points.group'),
  distance: t('points.distance'),
  openUntil: t('points.openUntil'),
  closed: t('points.closed'),
  locker: t('points.locker'),
  shop: t('points.shop'),
})

/**
 * The map beside the store picker (SF 5 task 6). `show`/`hide` and `failed`
 * are shared with the point map below: the same button, the same apology.
 */
export const storeMapLabels = (t: Translate) => ({
  show: t('map.show'),
  hide: t('map.hide'),
  mapLabel: t('map.storesLabel'),
  listIsAuthoritative: t('map.storesList'),
  failed: t('map.failed'),
})

/** The same map beside the carrier's points, which are a different list. */
export const pointMapLabels = (t: Translate) => ({
  show: t('map.show'),
  hide: t('map.hide'),
  mapLabel: t('map.pointsLabel'),
  listIsAuthoritative: t('map.pointsList'),
  failed: t('map.failed'),
})

export const storeAvailabilityLabels = (t: Translate) => ({
  title: t('availability.title'),
  loading: t('availability.loading'),
  error: t('availability.error'),
  empty: t('availability.empty'),
  inStock: t('availability.inStock'),
  low: t('availability.low'),
  out: t('availability.out'),
  unknown: t('availability.unknown'),
  distance: t('availability.distance'),
})
