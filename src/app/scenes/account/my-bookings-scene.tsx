'use client'

import {
  cancelMyBooking,
  cancelMySeries,
  claimMyWaitlistOffer,
  leaveMyWaitlist,
  rescheduleMyBooking,
  searchRescheduleSlots,
} from '../booking/actions'
import type { RescheduleSlotView } from '@paakd/actions'
import {
  CancelBookingDialog,
  CancelSeriesDialog,
  MyBookings,
  RescheduleDialog,
  type BookingCardLabels,
  type BookingModel,
  type CancelBookingDialogLabels,
  type CancelSeriesDialogLabels,
  type MyBookingsLabels,
  type RescheduleDialogLabels,
  type RescheduleDialogPartLabels,
  type SeriesModel,
  type SeriesSummaryLabels,
  type SlotModel,
  type WaitlistCardLabels,
  type WaitlistEntryModel,
} from '@paakd/design'
import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { ClientLink } from '../../../lib/client-link'

import {
  bookingIcsHref,
  seriesCancelFrom,
  splitBookings,
  toSeries,
} from './account-models'
import { cachedDateTimeFormat } from '@paakd/design/intl-cache'

export interface MyBookingsSceneLabels {
  list: Partial<MyBookingsLabels>
  /** B461: each booking card's statuses, actions, fees and hold. */
  card?: Partial<BookingCardLabels>
  /** B461: a repeating appointment's heading, statuses and action. */
  series?: Partial<SeriesSummaryLabels>
  /** B461: a waitlist entry's statuses and actions. */
  waitlistCard?: Partial<WaitlistCardLabels>
  /** SF 28: the reschedule dialog's calendar and times. */
  rescheduleParts?: RescheduleDialogPartLabels
  cancel: Partial<CancelBookingDialogLabels>
  reschedule: Partial<RescheduleDialogLabels>
  cancelled: string
  moved: string
  failed: string
  /** SF 20: the customer left a waitlist. */
  left: string
  /** SF 20: the offered time went before the claim. */
  offerGone: string
  /** SF 20: the dialog that cancels the rest of a series. */
  cancelSeries: Partial<CancelSeriesDialogLabels>
  /** SF 20: a series in words, with `{count}` for its visits. */
  seriesRule: string
  /** SF 20: the rest of a series was cancelled. */
  seriesCancelled: string
}

/** Booking ids are the service's; the offering and professional ride along. */
export interface SceneBooking {
  model: BookingModel
  offeringId: string
  resourceId: string
}

/** A waitlist entry and the zone its offered time is read in (SF 20). */
export interface SceneWaitlistEntry {
  model: WaitlistEntryModel
  timezone: string
}

/** `YYYY-MM-DD` of an instant, read in `timeZone`. */
const localDate = (at: string, timeZone: string): string =>
  cachedDateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(at))

const daysIn = (month: string): number => {
  const [year, index] = month.split('-').map(Number)
  return new Date(Date.UTC(year!, index!, 0)).getUTCDate()
}

const toSlot = (slot: RescheduleSlotView): SlotModel => ({
  startsAt: slot.startsAt,
  endsAt: slot.endsAt,
  seatsLeft: slot.seatsLeft,
  resourceIds: slot.resourceIds,
})

/**
 * The account's appointments (SF 3 task 6): DS 5b's `MyBookings`, with
 * `CancelBookingDialog` and `RescheduleDialog`.
 *
 * Cancelling states the fee the policy will take before the button that
 * takes it (`cancelFeePreview`, worked out on the server from the policy the
 * booking was made under). Moving a booking asks for one month of free times
 * when the customer opens the dialog or turns the month — never on render —
 * and the days and times both come from that one answer. Every answer is
 * written into the list here; nothing re-reads the page.
 *
 * The waitlist (SF 20) lists the customer's open entries. Leaving one takes it
 * off; claiming an offered time puts the held seat in the cart — the login
 * and the entry stand in for the mailed link — and goes there. A repeating
 * booking is one series entry, built from the visits that carry its id;
 * cancelling it says how many visits go before it sends them, and cancels
 * from the first one still ahead.
 */
export function MyBookingsScene({
  bookings: initial,
  waitlist: initialWaitlist = [],
  now,
  locale,
  labels,
  bookAgainHref,
}: {
  bookings: SceneBooking[]
  waitlist?: SceneWaitlistEntry[]
  now: number
  locale: string
  labels: MyBookingsSceneLabels
  /** SF 28 (4.2): "Book again" on past visits, while bookings are offered. */
  bookAgainHref?: string
}) {
  const router = useRouter()
  const [bookings, setBookings] = useState(initial)
  const [waitlist, setWaitlist] = useState(initialWaitlist)
  const [cancellingSeries, setCancellingSeries] = useState<SeriesModel>()
  const [cancelling, setCancelling] = useState<SceneBooking>()
  const [moving, setMoving] = useState<SceneBooking>()
  const [month, setMonth] = useState('')
  const [monthSlots, setMonthSlots] = useState<SlotModel[]>([])
  const [daySlots, setDaySlots] = useState<SlotModel[]>([])
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>()

  const find = (id: string) => bookings.find(one => one.model.id === id)
  const replace = (id: string, next: SceneBooking) =>
    setBookings(current =>
      current.map(one => (one.model.id === id ? next : one))
    )

  const loadMonth = async (target: SceneBooking, nextMonth: string) => {
    setMonth(nextMonth)
    setMonthSlots([])
    setDaySlots([])
    const answer = await searchRescheduleSlots({
      offeringId: target.offeringId,
      ...(target.resourceId ? { resourceId: target.resourceId } : {}),
      from: `${nextMonth}-01`,
      days: daysIn(nextMonth),
    })
    if (answer.ok) setMonthSlots(answer.slots.map(toSlot))
    else setNotice({ ok: false, text: labels.failed })
  }

  const onCancelConfirm = async (reason?: string) => {
    const target = cancelling
    if (!target) return
    const answer = await cancelMyBooking({
      bookingId: target.model.id,
      ...(reason ? { reason } : {}),
    })
    setCancelling(undefined)
    if (!answer.ok) {
      setNotice({ ok: false, text: answer.message || labels.failed })
      return
    }
    replace(target.model.id, {
      ...target,
      model: {
        ...target.model,
        status: 'cancelled',
        canCancel: false,
        canReschedule: false,
      },
    })
    setNotice({ ok: true, text: labels.cancelled })
  }

  const onMoveConfirm = async (startsAt: string) => {
    const target = moving
    if (!target) return
    const slot = daySlots.find(one => one.startsAt === startsAt)
    const resourceId = slot?.resourceIds.includes(target.resourceId)
      ? target.resourceId
      : slot?.resourceIds[0]
    const answer = await rescheduleMyBooking({
      bookingId: target.model.id,
      startsAt,
      ...(resourceId ? { resourceId } : {}),
    })
    setMoving(undefined)
    if (!answer.ok) {
      setNotice({ ok: false, text: answer.message || labels.failed })
      return
    }
    const length =
      Date.parse(target.model.endsAt) - Date.parse(target.model.startsAt)
    const moved = answer.booking.startsAt || startsAt
    // The fee window moved with it; the next page load prices it again.
    const { cancelFeePreview: _stale, icsHref: _old, ...model } = target.model
    const next: BookingModel = {
      ...model,
      id: answer.booking.id,
      startsAt: moved,
      endsAt: new Date(Date.parse(moved) + length).toISOString(),
    }
    replace(target.model.id, {
      ...target,
      resourceId: resourceId ?? target.resourceId,
      // The calendar file follows the visit to its new time (SF 20).
      model: { ...next, icsHref: bookingIcsHref(next, now) },
    })
    setNotice({ ok: true, text: labels.moved })
  }

  const dropEntry = (id: string) =>
    setWaitlist(current => current.filter(one => one.model.id !== id))

  const onLeave = async (id: string) => {
    setNotice(undefined)
    const answer = await leaveMyWaitlist(id)
    if (!answer.ok) {
      setNotice({ ok: false, text: labels.failed })
      return
    }
    dropEntry(id)
    setNotice({ ok: true, text: labels.left })
  }

  const onClaim = async (id: string) => {
    setNotice(undefined)
    const answer = await claimMyWaitlistOffer(id)
    if (answer.ok) {
      router.push(`/${locale}/cart` as Route)
      return
    }
    if (answer.reason === 'offer_gone') {
      dropEntry(id)
      setNotice({ ok: false, text: labels.offerGone })
      return
    }
    setNotice({ ok: false, text: labels.failed })
  }

  // The card reads an offered time in one zone; the offer's is the one that
  // matters.
  const waitlistZone = (
    waitlist.find(one => one.model.status === 'offered') ?? waitlist[0]
  )?.timezone

  const series = toSeries(
    bookings.map(one => one.model),
    now,
    labels.seriesRule,
    locale
  )

  const onCancelSeriesConfirm = async () => {
    const target = cancellingSeries
    setCancellingSeries(undefined)
    const from = target ? seriesCancelFrom(target, now) : undefined
    if (!target || !from) return
    const answer = await cancelMySeries({
      seriesId: target.id,
      fromOccurrence: from.fromOccurrence,
    })
    if (!answer.ok) {
      setNotice({ ok: false, text: answer.message || labels.failed })
      return
    }
    const gone = new Set(answer.cancelledIds)
    setBookings(current =>
      current.map(one =>
        gone.has(one.model.id)
          ? {
              ...one,
              model: {
                ...one.model,
                status: 'cancelled',
                canCancel: false,
                canReschedule: false,
              },
            }
          : one
      )
    )
    setNotice({ ok: true, text: labels.seriesCancelled })
  }

  const { upcoming, past } = splitBookings(
    bookings.map(one => one.model),
    now
  )

  return (
    <div data-testid="my-bookings-scene" className="flex flex-col gap-4">
      {notice ? (
        <p
          role={notice.ok ? 'status' : 'alert'}
          className={
            notice.ok ? 'text-body-sm' : 'text-body-sm text-destructive'
          }
        >
          {notice.text}
        </p>
      ) : null}
      <MyBookings
        upcoming={upcoming}
        past={past}
        waitlist={waitlist.map(one => one.model)}
        series={series}
        onCancelSeries={id => {
          setNotice(undefined)
          setCancellingSeries(series.find(one => one.id === id))
        }}
        {...(waitlistZone ? { timezone: waitlistZone } : {})}
        onLeave={id => void onLeave(id)}
        onClaim={id => void onClaim(id)}
        locale={locale}
        now={now}
        labels={labels.list}
        {...(labels.card ? { bookingLabels: labels.card } : {})}
        {...(labels.series ? { seriesLabels: labels.series } : {})}
        {...(labels.waitlistCard
          ? { waitlistLabels: labels.waitlistCard }
          : {})}
        {...(bookAgainHref !== undefined ? { bookAgainHref } : {})}
        linkComponent={ClientLink}
        onCancel={id => {
          setNotice(undefined)
          setCancelling(find(id))
        }}
        onReschedule={id => {
          const target = find(id)
          if (!target) return
          setNotice(undefined)
          setMoving(target)
          void loadMonth(target, target.model.startsAt.slice(0, 7))
        }}
      />
      {cancelling ? (
        <CancelBookingDialog
          booking={cancelling.model}
          open
          onOpenChange={open => {
            if (!open) setCancelling(undefined)
          }}
          onConfirm={reason => void onCancelConfirm(reason)}
          locale={locale}
          labels={labels.cancel}
        />
      ) : null}
      {cancellingSeries ? (
        <CancelSeriesDialog
          // Only the visits that cancelling takes, so the count it states
          // is the count that goes.
          series={{
            ...cancellingSeries,
            bookings: seriesCancelFrom(cancellingSeries, now)?.remaining ?? [],
          }}
          open
          onOpenChange={open => {
            if (!open) setCancellingSeries(undefined)
          }}
          onConfirm={() => void onCancelSeriesConfirm()}
          locale={locale}
          labels={labels.cancelSeries}
        />
      ) : null}
      {moving ? (
        <RescheduleDialog
          booking={moving.model}
          slots={daySlots}
          availableDates={Array.from(
            new Set(
              monthSlots.map(slot =>
                localDate(slot.startsAt, moving.model.timezone)
              )
            )
          )}
          month={month}
          onMonthChange={next => void loadMonth(moving, next)}
          onSearch={date =>
            setDaySlots(
              monthSlots.filter(
                slot => localDate(slot.startsAt, moving.model.timezone) === date
              )
            )
          }
          onConfirm={startsAt => void onMoveConfirm(startsAt)}
          open
          onOpenChange={open => {
            if (!open) setMoving(undefined)
          }}
          locale={locale}
          labels={labels.reschedule}
          {...(labels.rescheduleParts
            ? { partLabels: labels.rescheduleParts }
            : {})}
        />
      ) : null}
    </div>
  )
}
