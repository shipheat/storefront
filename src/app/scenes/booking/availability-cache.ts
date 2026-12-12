/**
 * availability-cache.ts — what a service page already knows about free times
 * (SF 6 task 5). Pure, and deliberately not in a `'use server'` module.
 *
 * Every read after the first render is `searchAvailability` from the booking
 * flow's callbacks (design §3). Its answers are kept per selection — option,
 * professional, party size — as the windows they were asked for, so going
 * back to a day, a month or a professional already seen costs nothing. The
 * route's fortnight is the first window (`load-service-booking.ts`).
 *
 * Days are "YYYY-MM-DD" in the venue's calendar; windows are ISO instants,
 * `to` exclusive (`venueDayWindow`).
 */

import {
  availableDates,
  slotsOn,
  venueDate,
  venueDayWindow,
} from '@paakd/actions'
import type { SlotModel } from '@paakd/design'

/** What changes which times are free. */
export interface AvailabilitySelection {
  offeringIds: string[]
  /** `null` or `undefined` is "any professional". */
  professionalId: string | null | undefined
  partySize: number
}

export interface SlotWindow {
  from: string
  to: string
  slots: SlotModel[]
}

export interface AvailabilityCache {
  windows: Map<string, SlotWindow[]>
}

export function createAvailabilityCache(): AvailabilityCache {
  return { windows: new Map() }
}

export function selectionKey(selection: AvailabilitySelection): string {
  return [
    selection.offeringIds.join('+'),
    selection.professionalId ?? 'any',
    String(selection.partySize),
  ].join('|')
}

/** "2026-09" → "2026-10". */
function nextMonth(month: string): string {
  const [year, number] = month.split('-').map(Number)
  const next = new Date(Date.UTC(year ?? 1970, number ?? 1, 1))
  return next.toISOString().slice(0, 7)
}

/**
 * The instants to search for a whole venue month, starting no earlier than
 * `floor` (the venue's today, from the route's window). Null for a month that
 * is already over.
 */
export function monthWindow(
  month: string,
  timeZone: string,
  floor: string
): { from: string; to: string } | null {
  const start = venueDayWindow(`${month}-01`, timeZone).from
  const to = venueDayWindow(`${nextMonth(month)}-01`, timeZone).from
  const from = start > floor ? start : floor
  return from < to ? { from, to } : null
}

const covering = (
  cache: AvailabilityCache,
  key: string,
  from: string,
  to: string
): SlotWindow | undefined =>
  (cache.windows.get(key) ?? []).find(
    window => window.from <= from && window.to >= to
  )

export function putWindow(
  cache: AvailabilityCache,
  key: string,
  from: string,
  to: string,
  slots: SlotModel[]
): void {
  const held = cache.windows.get(key) ?? []
  cache.windows.set(key, [{ from, to, slots }, ...held])
}

/**
 * One day read again (a slot went while the shopper looked): its slots are
 * replaced in every window that holds it, or kept as a window of their own.
 */
export function putDay(
  cache: AvailabilityCache,
  key: string,
  date: string,
  timeZone: string,
  slots: SlotModel[]
): void {
  const day = venueDayWindow(date, timeZone)
  const held = cache.windows.get(key) ?? []
  const holding = held.filter(
    window => window.from <= day.from && window.to >= day.to
  )
  if (holding.length === 0) {
    putWindow(cache, key, day.from, day.to, slots)
    return
  }
  for (const window of holding) {
    window.slots = [
      ...window.slots.filter(
        one => !(one.startsAt >= day.from && one.startsAt < day.to)
      ),
      ...slots,
    ]
  }
}

/** The day's slots if a window holds the whole day; undefined to ask. */
export function dayFromCache(
  cache: AvailabilityCache,
  key: string,
  date: string,
  timeZone: string
): SlotModel[] | undefined {
  const day = venueDayWindow(date, timeZone)
  const window = covering(cache, key, day.from, day.to)
  return window ? slotsOn(window.slots, date, timeZone) : undefined
}

/**
 * The month's days with a free slot, if a window holds the month from `floor`
 * on; undefined to ask.
 */
export function monthDatesFromCache(
  cache: AvailabilityCache,
  key: string,
  month: string,
  timeZone: string,
  floor: string
): string[] | undefined {
  const range = monthWindow(month, timeZone, floor)
  if (!range) return []
  const window = covering(cache, key, range.from, range.to)
  if (!window) return undefined
  return availableDates(window.slots, timeZone).filter(date =>
    date.startsWith(`${month}-`)
  )
}

/** The repeats a service page offers; any offering takes one (D6). */
export interface RepeatOption {
  id: string
  everyWeeks: number
  count: number
  /** `BookingRequest.recurrence`, the RFC 5545 subset the series expands. */
  rule: string
}

const repeat = (id: string, everyWeeks: number, count: number) => ({
  id,
  everyWeeks,
  count,
  rule: `FREQ=WEEKLY;INTERVAL=${everyWeeks};COUNT=${count}`,
})

export const REPEAT_OPTIONS: readonly RepeatOption[] = [
  repeat('weekly4', 1, 4),
  repeat('fortnightly4', 2, 4),
  repeat('fourWeekly6', 4, 6),
]

/**
 * The starts of a weekly series from `first`, the way the series expands it
 * (`domain/booking/recurrence.go` `Expand`): whole weeks in the venue's
 * calendar at the same wall-clock time, so 09:00 stays 09:00 when the clocks
 * change. The time is kept as time since the venue's midnight — exact on
 * every day except one whose own clock change falls before the slot.
 */
export function seriesStarts(
  first: string,
  everyWeeks: number,
  count: number,
  timeZone: string
): string[] {
  const date = venueDate(first, timeZone)
  const sinceMidnight =
    Date.parse(first) - Date.parse(venueDayWindow(date, timeZone).from)
  const base = Date.parse(`${date}T00:00:00Z`)
  return Array.from({ length: Math.max(0, count) }, (_, index) => {
    const day = new Date(base + index * everyWeeks * 7 * 86_400_000)
      .toISOString()
      .slice(0, 10)
    return new Date(
      Date.parse(venueDayWindow(day, timeZone).from) + sinceMidnight
    ).toISOString()
  })
}
