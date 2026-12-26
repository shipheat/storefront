import type { OrderDetailLabels, OrderListLabels } from '@paakd/design'

/**
 * order-labels.ts — the `orders` namespace, shaped as the DS order blocks'
 * labels (SF 3 task 4). The blocks own their English defaults; this hands
 * them the shop's language. `{number}`, `{window}` and `{date}` stay single-
 * braced: the blocks fill them, next-translate leaves them alone.
 */

type Translate = (_key: string, _query?: Record<string, unknown>) => string

const ROW_KEYS = [
  'order',
  'open',
  'completed',
  'cancelled',
  'archived',
  'awaiting',
  'authorized',
  'paid',
  'partially_refunded',
  'refunded',
  'unfulfilled',
  'partially_fulfilled',
  'fulfilled',
  'returned',
  'appointmentHeld',
  'appointmentConfirmed',
  'appointmentNoShow',
  'cancellationRequested',
  'arriving',
  'delivered',
] as const

const DETAIL_KEYS = [
  'heading',
  'history',
  'items',
  'total',
  'shipping',
  'billing',
  'shipments',
  'downloads',
  'bookings',
  'cancel',
  'return',
  'exchange',
  'claim',
  'reorder',
  'cancelTitle',
  'cancelDescription',
  'cancelKeep',
  'cancellationRequested',
  'declinedTitle',
  'arriving',
  'delivered',
  'requestTitle',
  'requestDescription',
  'requestReason',
  'requestSubmit',
  'requestPending',
  'refundPendingTitle',
  'refundPendingBody',
  'collectFrom',
] as const

export function orderListLabels(t: Translate): Partial<OrderListLabels> {
  const labels: Partial<OrderListLabels> = { empty: t('list.empty') }
  for (const key of ROW_KEYS) labels[key] = t(`list.${key}`)
  // `failed` is the list's own message; the payment state has its own key.
  labels.failed = t('list.failed_payment')
  return labels
}

export function orderDetailLabels(t: Translate): Partial<OrderDetailLabels> {
  const labels: Partial<OrderDetailLabels> = {}
  for (const key of DETAIL_KEYS) labels[key] = t(`detail.${key}`)
  return labels
}
