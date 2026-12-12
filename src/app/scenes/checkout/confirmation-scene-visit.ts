import type { PlacedVisit } from '@paakd/actions'
import type { BookingCardLabels, BookingModel } from '@paakd/design'

/**
 * confirmation-scene-visit.ts — what the confirmation says about a booked
 * visit (SF 6 task 6, design §3 "Confirmation"). Worked out on the server by
 * the confirmation route and handed to `ConfirmationScene` whole, the way the
 * download block is (`confirmation-scene-digital.ts`, D9).
 *
 * The visits come from the checkout's record of the cart it completed
 * (`placedOrder().placedLines`): once a cart becomes an order its holds point
 * at the order's lines, and no read a guest can make returns them.
 *
 * The calendar file. `GetBookingICS` serves a booking's ICS for a signed
 * link — `booking_id` plus an HMAC of it that only the backend can make and
 * that no storefront read carries (it goes out in the confirmation email). So
 * the page cannot call it for the booking it has just made; `AddToCalendar`
 * gets the same one-event file built from the visit on screen instead, as a
 * `data:` link — nothing is fetched and nothing is signed. (DEVIATIONS, task 6.)
 */

export interface VisitConfirmationLabels {
  heading: string
  card: Pick<BookingCardLabels, 'held' | 'confirmed' | 'addToCalendar'>
}

export interface VisitConfirmation {
  /** The order's visits, soonest first, as `OrderConfirmation` lists them. */
  bookings: BookingModel[]
  heading: string
  cardLabels: VisitConfirmationLabels['card']
}

/** An ICS date-time in UTC: `20261025T090000Z`. */
const icsInstant = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')

/** RFC 5545 §3.3.11 text: backslash, semicolon, comma and newlines escaped. */
const icsText = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')

/** One visit as a calendar file, lines joined with CRLF as RFC 5545 asks. */
export function visitIcs(visit: PlacedVisit, stampedAt: string): string {
  const summary = visit.resourceName
    ? `${visit.serviceTitle} — ${visit.resourceName}`
    : visit.serviceTitle
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//paakd//storefront//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${icsText(visit.bookingId)}@paakd`,
    `DTSTAMP:${icsInstant(stampedAt)}`,
    `DTSTART:${icsInstant(visit.startsAt)}`,
    `DTEND:${icsInstant(visit.endsAt)}`,
    `SUMMARY:${icsText(summary)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

/** The file as a link `AddToCalendar` can download. */
export const visitIcsHref = (visit: PlacedVisit, stampedAt: string) =>
  `data:text/calendar;charset=utf-8,${encodeURIComponent(visitIcs(visit, stampedAt))}`

const validInstant = (value: string) => !Number.isNaN(Date.parse(value))

export function readVisitConfirmation({
  visits,
  labels,
  now,
}: {
  visits: readonly PlacedVisit[] | undefined
  labels: VisitConfirmationLabels
  /** The render's instant, stamped on the calendar file. */
  now: string
}): VisitConfirmation | undefined {
  const bookings = (visits ?? [])
    .filter(visit => validInstant(visit.startsAt) && validInstant(visit.endsAt))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((visit): BookingModel => ({
      id: visit.bookingId,
      serviceTitle: visit.serviceTitle,
      resourceName: visit.resourceName,
      startsAt: visit.startsAt,
      endsAt: visit.endsAt,
      timezone: visit.timezone,
      // The checkout confirms the holds inside the order's own transaction.
      status: 'confirmed',
      price: { amountMinor: visit.priceMinor, currency: visit.currency },
      // Changing a visit is the account's (`/account/bookings`), signed in.
      canReschedule: false,
      canCancel: false,
      icsHref: visitIcsHref(visit, now),
    }))
  if (bookings.length === 0) return undefined
  return { bookings, heading: labels.heading, cardLabels: labels.card }
}
