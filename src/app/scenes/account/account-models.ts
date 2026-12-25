import type {
  DownloadGrantView,
  LoyaltyAccountView,
  LoyaltyTransactionView,
  MyBookingView,
  MyWaitlistEntryView,
} from '@paakd/actions'
import {
  currencyDigits,
  type BookingModel,
  type DownloadRowModel,
  type LoyaltyAccountModel,
  type LoyaltyTransactionModel,
  type PriceModel,
  type SeriesModel,
  type WaitlistEntryModel,
} from '@paakd/design'

import { visitIcsHref } from '../checkout/confirmation-scene-visit'
import { decimalToMinor } from './order-adapters'
import { cachedNumberFormat } from '@paakd/design/intl-cache'

/**
 * account-models.ts — the account's downloads, points and appointments, from
 * the actions' views to the DS models (SF 3 task 6). Pure: the clock and the
 * shop's currency are handed in.
 */

/**
 * A grant as `DownloadRow` shows it, named by its order's number (B205; the id
 * only when an older API sent no number). An unlimited grant keeps
 * `maxDownloads` 0, which the row reads as unlimited.
 */
export function toDownloadRow(grant: DownloadGrantView): DownloadRowModel {
  return {
    grantId: grant.grantId,
    assetName: grant.assetName || grant.grantId,
    orderNumber: grant.orderNumber || grant.orderId || '—',
    downloadsUsed: grant.downloadsUsed,
    maxDownloads: grant.maxDownloads,
    ...(grant.expiresAt ? { expiresAt: grant.expiresAt } : {}),
    status: grant.status,
  }
}

export function toLoyaltyAccount(
  account: LoyaltyAccountView
): LoyaltyAccountModel {
  return {
    pointsBalance: account.pointsBalance,
    pointsEarnedTotal: account.pointsEarnedTotal,
    pointsRedeemedTotal: account.pointsRedeemedTotal,
    enabled: account.enabled,
    ...(account.expiresAt ? { expiresAt: account.expiresAt } : {}),
  }
}

export function toLoyaltyTransaction(
  row: LoyaltyTransactionView
): LoyaltyTransactionModel {
  return {
    id: row.id,
    points: row.points,
    type: row.type,
    status: row.status,
    description: row.description,
    at: row.at,
  }
}

const HOUR = 3_600_000

/**
 * What cancelling `booking` at `now` costs, in minor units of `currency`: the
 * policy's `lateCancelFeePercent` of the price once inside `freeCancelHours`
 * of the start, rounded half up the way the backend's `percentOf` does;
 * `undefined` when it is free or no policy was read.
 */
export function cancelFee(
  booking: MyBookingView,
  currency: string,
  now: number
): PriceModel | undefined {
  const policy = booking.policy
  const starts = Date.parse(booking.startsAt)
  if (!policy || !Number.isFinite(starts)) return undefined
  if (now <= starts - policy.freeCancelHours * HOUR) return undefined
  const digits = currencyDigits(currency)
  const price = decimalToMinor(booking.unitPrice, digits)
  const amountMinor = Math.round((price * policy.lateCancelFeePercent) / 100)
  return amountMinor > 0 ? { amountMinor, currency } : undefined
}

/**
 * A booking's calendar file as a `data:` link (SF 20 W17), built from what
 * the card shows with the same builder the confirmation and the order page
 * use: `GetBookingICS` needs a signed token no storefront read carries.
 * Stamped with the page's clock.
 */
export function bookingIcsHref(booking: BookingModel, now: number): string {
  return visitIcsHref(
    {
      bookingId: booking.id,
      variantId: '',
      serviceTitle: booking.serviceTitle,
      resourceName: booking.resourceName,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      timezone: booking.timezone,
      priceMinor: booking.price.amountMinor,
      currency: booking.price.currency,
    },
    new Date(now).toISOString()
  )
}

/** Upcoming and still changeable: held or confirmed, and not started. */
const changeable = (booking: MyBookingView, now: number) =>
  (booking.status === 'confirmed' || booking.status === 'held') &&
  Date.parse(booking.startsAt) > now

export function toBookingModel(
  booking: MyBookingView,
  currency: string,
  now: number
): BookingModel {
  const digits = currencyDigits(currency)
  const open = changeable(booking, now)
  // B453: a service set as not cancellable (B427) is refused by the server;
  // offer no Cancel and say why. It can still be moved.
  const locked = open && booking.cancellable === false
  const fee = open && !locked ? cancelFee(booking, currency, now) : undefined
  const charged = booking.feeCharged
    ? decimalToMinor(booking.feeCharged, digits)
    : 0
  const model: BookingModel = {
    id: booking.id,
    ...(booking.appointmentId ? { appointmentId: booking.appointmentId } : {}),
    serviceTitle: booking.serviceTitle,
    resourceName: booking.resourceName,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    timezone: booking.timezone,
    status: booking.status,
    price: {
      amountMinor: decimalToMinor(booking.unitPrice, digits),
      currency,
    },
    ...(charged > 0 ? { feeCharged: { amountMinor: charged, currency } } : {}),
    canReschedule: open,
    canCancel: open && !locked,
    ...(locked ? { notCancellable: true } : {}),
    ...(fee ? { cancelFeePreview: fee } : {}),
    ...(booking.holdExpiresAt ? { holdExpiresAt: booking.holdExpiresAt } : {}),
    ...(booking.seriesId ? { seriesId: booking.seriesId } : {}),
  }
  // Only a visit still ahead goes in a calendar.
  return open ? { ...model, icsHref: bookingIcsHref(model, now) } : model
}

/** Soonest first for what is coming; most recent first for what has been. */
export function splitBookings(
  bookings: BookingModel[],
  now: number
): { upcoming: BookingModel[]; past: BookingModel[] } {
  const upcoming = bookings.filter(
    one =>
      Date.parse(one.startsAt) > now &&
      (one.status === 'confirmed' || one.status === 'held')
  )
  const past = bookings
    .filter(one => !upcoming.includes(one))
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
  return { upcoming, past }
}

/**
 * A waitlist entry as the card shows it (SF 20). The account lists only the
 * ones still open — waiting, or offered a time — because a claimed, expired
 * or left entry is nothing the customer can act on.
 */
export const isOpenWaitlistEntry = (entry: MyWaitlistEntryView): boolean =>
  entry.status === 'waiting' || entry.status === 'offered'

export function toWaitlistEntryModel(
  entry: MyWaitlistEntryView
): WaitlistEntryModel {
  return {
    id: entry.id,
    offeringTitle: entry.offeringTitle,
    ...(entry.resourceName ? { resourceName: entry.resourceName } : {}),
    window: entry.window,
    status: entry.status,
    ...(entry.offerExpiresAt ? { offerExpiresAt: entry.offerExpiresAt } : {}),
    ...(entry.offeredStartsAt
      ? { offeredStartsAt: entry.offeredStartsAt }
      : {}),
  }
}

/** Held or confirmed and still ahead: a visit the customer can still lose. */
const live = (booking: BookingModel, now: number) =>
  (booking.status === 'held' || booking.status === 'confirmed') &&
  Date.parse(booking.startsAt) > now

/**
 * The customer's repeating bookings, one entry per series (SF 20), from the
 * visits that carry its id: in date order, active while one is still ahead,
 * cancelled when every visit was, completed otherwise. `rule` is the label
 * with `{count}` for the number of visits.
 */
export function toSeries(
  bookings: BookingModel[],
  now: number,
  rule: string,
  locale: string
): SeriesModel[] {
  const bySeries = new Map<string, BookingModel[]>()
  for (const booking of bookings) {
    if (!booking.seriesId || booking.status === 'rescheduled') continue
    const visits = bySeries.get(booking.seriesId) ?? []
    visits.push(booking)
    bySeries.set(booking.seriesId, visits)
  }
  return Array.from(bySeries, ([id, visits]) => {
    const ordered = [...visits].sort(
      (a, b) =>
        Date.parse(a.startsAt) - Date.parse(b.startsAt) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    )
    const status: SeriesModel['status'] = ordered.some(one => live(one, now))
      ? 'active'
      : ordered.every(one => one.status === 'cancelled')
        ? 'cancelled'
        : 'completed'
    return {
      id,
      rule: rule.replace(
        '{count}',
        cachedNumberFormat(locale).format(ordered.length)
      ),
      bookings: ordered,
      status,
    }
  }).sort(
    (a, b) =>
      Date.parse(a.bookings[0]!.startsAt) - Date.parse(b.bookings[0]!.startsAt)
  )
}

/**
 * Where "cancel the rest" starts: the position (from one, among every visit
 * of the series in date order — the server's numbering) of the first visit
 * still ahead, and the visits from there that cancelling takes. `undefined`
 * when nothing is left to cancel.
 */
export function seriesCancelFrom(
  series: SeriesModel,
  now: number
): { fromOccurrence: number; remaining: BookingModel[] } | undefined {
  const first = series.bookings.findIndex(one => live(one, now))
  if (first < 0) return undefined
  return {
    fromOccurrence: first + 1,
    remaining: series.bookings.slice(first).filter(one => live(one, now)),
  }
}
