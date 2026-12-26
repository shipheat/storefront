'use client'

import {
  slotsOn,
  venueDate,
  venueDayWindow,
  venueZoneNote,
  type BookedLineView,
} from '@paakd/actions'
import {
  Alert,
  AlertDescription,
  BookingFlow,
  Button,
  CancellationPolicyNote,
  OfferingMenu,
  PatchTestNotice,
  PaymentModeNotice,
  SeriesSummary,
  type BookingFlowBookOutcome,
  type BookingFlowSelection,
  type BookingModel,
  type BookingPolicyModel,
  type BookingWaitlistRequest,
  type CartModel,
  type SeriesModel,
  type ServiceRequestModel,
  type SlotModel,
} from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import * as React from 'react'

import { joinWaitlist, searchAvailability as searchSlots } from './actions'
import { FIRST_WINDOW_DAYS } from './booking-window'
import { rankingAttributionFor } from '../ranking/ranking-grid-events'
import { bookingAdded } from '../extensions/checkout-events'
import { addServiceBooking } from './add-service-booking'
import {
  REPEAT_OPTIONS,
  createAvailabilityCache,
  dayFromCache,
  monthDatesFromCache,
  monthWindow,
  putDay,
  putWindow,
  selectionKey,
  seriesStarts,
  type AvailabilityCache,
  type AvailabilitySelection,
} from './availability-cache'
import {
  type ServiceBookingLoad,
  type ServiceBookingSeed,
} from './load-service-booking'
import { cachedDateTimeFormat } from '@paakd/design/intl-cache'

/**
 * service-booking.tsx — a service's buy box (SF 6 task 5): option →
 * professional or any → day → time, the policy above the times, and the add.
 *
 * The first paint is the route's seed (`load-service-booking.ts`): the
 * default option, "any professional", the fortnight it searched — no request
 * from the browser. Every later read is `searchAvailability`, called from
 * `BookingFlow`'s callbacks (a day picked, a month turned, a new option,
 * professional or party size), never from an effect; its answers are kept per
 * selection (`availability-cache.ts`), so going back costs nothing.
 *
 * Every time is the venue's, and the zone is named once, above the grid.
 */

export interface ServiceBookingProps {
  productId?: string
  booking: ServiceBookingLoad
  locale: string
  /** The page's write-through: the mini-cart and the header's count. */
  onCartChanged: (_cart: CartModel, _itemCount: number) => void
  /** Where a guest signs in to join the waitlist. */
  signInHref: string
}

type Notice =
  | {
      kind:
        | 'slotGone'
        | 'searchFailed'
        | 'failed'
        | 'chainNoRoom'
        | 'emailRequired'
        | 'rebookKept'
    }
  | { kind: 'refused'; message?: string }
  | { kind: 'waitlist'; outcome: 'joined' | 'duplicate' | 'failed' }
  | { kind: 'signIn' }

/** What is in the cart from this page, for "add another service". */
interface Visit {
  lines: BookedLineView[]
  professionalId: string | null
  partySize: number
  series?: SeriesModel
}

export function ServiceBooking({
  productId,
  booking,
  locale,
  onCartChanged,
  signInHref,
}: ServiceBookingProps) {
  const { t } = useTranslation('bookings')
  if (!booking.ok) {
    return (
      <Alert role="note" data-testid="service-booking-unavailable">
        <AlertDescription>{t('flow.unavailable')}</AlertDescription>
      </Alert>
    )
  }
  return (
    <ServiceBookingFlow
      seed={booking.seed}
      {...(productId ? { productId } : {})}
      locale={locale}
      onCartChanged={onCartChanged}
      signInHref={signInHref}
    />
  )
}

function ServiceBookingFlow({
  seed,
  productId,
  locale,
  onCartChanged,
  signInHref,
}: Omit<ServiceBookingProps, 'booking'> & { seed: ServiceBookingSeed }) {
  const { t } = useTranslation('bookings')
  const zone = seed.timezone
  // The venue's today: nothing before it is ever searched.
  const floor = seed.first.from

  const seedKey = selectionKey({
    offeringIds: [seed.first.offeringId],
    professionalId: seed.first.professionalId,
    partySize: 1,
  })
  const cache = React.useRef<AvailabilityCache | null>(null)
  if (cache.current === null) {
    cache.current = createAvailabilityCache()
    putWindow(
      cache.current,
      seedKey,
      seed.first.from,
      seed.first.to,
      seed.first.failed ? [] : seed.first.slots
    )
  }
  const selection = React.useRef<AvailabilitySelection>({
    offeringIds: [seed.first.offeringId],
    professionalId: seed.first.professionalId,
    partySize: 1,
  })
  // A day whose slot went: the next search for it goes to the server.
  const staleDay = React.useRef<string | null>(null)
  const monthShown = React.useRef(seed.first.month)

  const [offeringId, setOfferingId] = React.useState(seed.first.offeringId)
  const [month, setMonth] = React.useState(seed.first.month)
  const [dates, setDates] = React.useState(seed.first.availableDates)
  const [notice, setNotice] = React.useState<Notice | null>(
    seed.first.failed ? { kind: 'searchFailed' } : null
  )
  const [repeatId, setRepeatId] = React.useState('')
  const [visit, setVisit] = React.useState<Visit | null>(null)
  const [attempt, setAttempt] = React.useState(0)
  // SF 6 task 8 (D29): the lapsed line this page's first add replaces.
  const [rebook, setRebook] = React.useState(seed.rebook)
  // SF 6 task 8 (D32): a guest leaves the address the waitlist offer goes to.
  const [askEmail, setAskEmail] = React.useState(Boolean(seed.guest))

  // The day the flow opens on: the first with a time, else the venue's today.
  const [openingDate] = React.useState(
    seed.first.availableDates[0] ?? seed.first.firstDate
  )

  const offeringOf = (id: string) =>
    seed.menu.offerings.find(offering => offering.id === id)

  // A window already being read: the calendar and the grid ask for the same
  // month at once when the professional changes, and share one read.
  const reading = React.useRef(new Map<string, Promise<SlotModel[] | null>>())

  /** Reads a window for `wanted`; null when the search failed. */
  const readWindow = (
    wanted: AvailabilitySelection,
    from: string,
    to: string
  ): Promise<SlotModel[] | null> => {
    const id = `${selectionKey(wanted)}@${from}/${to}`
    const pending = reading.current.get(id)
    if (pending) return pending
    const read = searchSlots({
      services: wanted.offeringIds,
      from,
      to,
      partySize: wanted.partySize,
      professionalId: wanted.professionalId ?? null,
    })
      .then(found => {
        if (found.ok) return found.slots
        setNotice({ kind: 'searchFailed' })
        return null
      })
      .catch(() => {
        setNotice({ kind: 'searchFailed' })
        return null
      })
      .finally(() => reading.current.delete(id))
    reading.current.set(id, read)
    return read
  }

  /** The calendar's days for `wanted` in `forMonth`, from the cache or read. */
  const showMonth = async (wanted: AvailabilitySelection, forMonth: string) => {
    const store = cache.current!
    const key = selectionKey(wanted)
    const current = () =>
      selectionKey(selection.current) === key && monthShown.current === forMonth
    // Back on what the route read: its days, as the first paint had them.
    if (key === seedKey && forMonth === seed.first.month) {
      if (current()) setDates(seed.first.availableDates)
      return
    }
    const known = monthDatesFromCache(store, key, forMonth, zone, floor)
    if (known) {
      if (current()) setDates(known)
      return
    }
    const range = monthWindow(forMonth, zone, floor)
    if (!range) return
    const slots = await readWindow(wanted, range.from, range.to)
    if (!slots) return
    putWindow(store, key, range.from, range.to, slots)
    if (current()) {
      setDates(monthDatesFromCache(store, key, forMonth, zone, floor) ?? [])
    }
  }

  /** `BookingFlow.searchAvailability`: one day, from the cache or read. */
  const searchDay = async (
    date: string,
    offeringIds: string[]
  ): Promise<SlotModel[]> => {
    const wanted = { ...selection.current, offeringIds }
    const store = cache.current!
    const key = selectionKey(wanted)
    if (staleDay.current === date) {
      staleDay.current = null
      const day = venueDayWindow(date, zone)
      const slots = await readWindow(wanted, day.from, day.to)
      if (!slots) return []
      putDay(store, key, date, zone, slots)
      const known = monthDatesFromCache(
        store,
        key,
        monthShown.current,
        zone,
        floor
      )
      if (known) setDates(known)
      return slotsOn(slots, date, zone)
    }
    const held = dayFromCache(store, key, date, zone)
    if (held) return held
    const range =
      monthWindow(date.slice(0, 7), zone, floor) ?? venueDayWindow(date, zone)
    const slots = await readWindow(wanted, range.from, range.to)
    if (!slots) return []
    putWindow(store, key, range.from, range.to, slots)
    return dayFromCache(store, key, date, zone) ?? []
  }

  const onSelectionChange = (next: BookingFlowSelection) => {
    const wanted: AvailabilitySelection = {
      offeringIds: next.offeringIds,
      professionalId: next.professionalId ?? null,
      partySize: next.partySize,
    }
    selection.current = wanted
    setNotice(null)
    const first = next.offeringIds[0]
    if (!first) return
    setOfferingId(first)
    void showMonth(wanted, monthShown.current)
  }

  const onMonthChange = (next: string) => {
    monthShown.current = next
    setMonth(next)
    void showMonth(selection.current, next)
  }

  const repeat = REPEAT_OPTIONS.find(option => option.id === repeatId)

  /** The series the cart now holds, as `SeriesSummary` shows it. */
  const seriesOf = (
    line: BookedLineView,
    held: number,
    partySize: number
  ): SeriesModel | undefined => {
    if (!repeat) return undefined
    // Every occurrence is held or none is (`BookingRequest.recurrence`), so
    // the line's quantity is the party times the occurrences accepted.
    const count = Math.floor(held / Math.max(1, partySize)) || repeat.count
    const offering = seed.offerings.find(one => one.id === line.offeringId)
    const minutes =
      Date.parse(line.endsAt) - Date.parse(line.startsAt) || 3_600_000
    const bookings: BookingModel[] = seriesStarts(
      line.startsAt,
      repeat.everyWeeks,
      count,
      zone
    ).map((startsAt, index) => ({
      id: `${line.bookingId}-${index + 1}`,
      serviceTitle: line.serviceTitle,
      resourceName: line.resourceName,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + minutes).toISOString(),
      timezone: zone,
      status: 'held',
      price: (offering ?? seed.offerings[0])!.price,
      canReschedule: false,
      canCancel: false,
    }))
    return {
      id: line.bookingId,
      rule: t(`flow.repeat.${repeat.id}`),
      bookings,
      status: 'active',
    }
  }

  const onBook = async (
    requests: ServiceRequestModel[]
  ): Promise<BookingFlowBookOutcome | void> => {
    const request = requests[0]
    const offering = request ? offeringOf(request.offeringId) : undefined
    if (!request || !offering) return
    setNotice(null)
    const partySize = request.partySize ?? 1
    const rankingAttribution =
      productId && !rebook ? rankingAttributionFor(productId) : undefined
    const result = await addServiceBooking({
      variantId: offering.variantId,
      booking: {
        offeringId: request.offeringId,
        professionalId: request.resourceId ?? null,
        startsAt: request.startsAt,
        partySize,
        ...(repeat ? { recurrence: repeat.rule } : {}),
      },
      ...(rebook ? { replacesLineItemId: rebook.lineItemId } : {}),
      ...(rankingAttribution ? { rankingAttribution } : {}),
    }).catch(() => ({ ok: false as const, reason: 'failed' as const }))
    if (!result.ok) {
      if (result.reason === 'slot_gone') {
        staleDay.current = venueDate(request.startsAt, zone)
        setNotice({ kind: 'slotGone' })
        return { slotGone: true }
      }
      setNotice(
        result.reason === 'refused'
          ? {
              kind: 'refused',
              ...('message' in result && result.message
                ? { message: result.message }
                : {}),
            }
          : { kind: 'failed' }
      )
      return
    }
    onCartChanged(result.cart, result.itemCount)
    // A new time that replaced a lapsed line added nothing to the cart.
    if (result.line && result.replaced !== true)
      bookingAdded(result.cart, result.line.lineItemId)
    if (rebook) {
      setRebook(undefined)
      if (result.replaced === false) setNotice({ kind: 'rebookKept' })
    }
    const series = result.line
      ? seriesOf(result.line, result.quantity, partySize)
      : undefined
    setVisit({
      lines: result.line ? [result.line] : [],
      professionalId: request.resourceId ?? null,
      partySize,
      ...(series ? { series } : {}),
    })
  }

  const onJoinWaitlist = (request: BookingWaitlistRequest) => {
    setNotice(null)
    void joinWaitlist({
      offeringId: request.offeringId,
      professionalId: request.resourceId ?? null,
      from: request.from,
      to: request.to,
      timezone: zone,
      partySize: selection.current.partySize,
      ...(request.email ? { email: request.email } : {}),
    })
      .then(result => {
        if (result.ok) {
          setNotice({ kind: 'waitlist', outcome: 'joined' })
        } else if (result.reason === 'email_required') {
          // A guest the page took for signed in (a session that lapsed
          // meanwhile): ask for the address and let them join again.
          setAskEmail(true)
          setNotice({ kind: 'emailRequired' })
        } else if (result.reason === 'sign_in_required') {
          // A session was sent and refused.
          setNotice({ kind: 'signIn' })
        } else {
          setNotice({
            kind: 'waitlist',
            outcome: result.reason === 'duplicate' ? 'duplicate' : 'failed',
          })
        }
      })
      .catch(() => setNotice({ kind: 'waitlist', outcome: 'failed' }))
  }

  const policy = seed.policies[offeringId]
  const chosenOffering = seed.offerings.find(one => one.id === offeringId)
  const patchTest = seed.offerings.find(
    one => one.id === offeringId && one.requiresPatchTest
  )

  // Open days with nothing free, from the venue's today to the option's
  // horizon: choosable, for the waitlist. A closed day cannot be told from a
  // full one — the search answers no slots for both.
  // An option that names no horizon: the fortnight the route read.
  const horizon = offeringOf(offeringId)?.horizonDays || FIRST_WINDOW_DAYS
  const lastDay = venueDate(
    new Date(Date.parse(floor) + horizon * 86_400_000).toISOString(),
    zone
  )
  const fullDates = React.useMemo(() => {
    const out: string[] = []
    const available = new Set(dates)
    const [year, number] = month.split('-').map(Number)
    const length = new Date(Date.UTC(year ?? 1970, number ?? 1, 0)).getUTCDate()
    for (let day = 1; day <= length; day += 1) {
      const date = `${month}-${String(day).padStart(2, '0')}`
      if (date < seed.first.firstDate || date > lastDay) continue
      if (!available.has(date)) out.push(date)
    }
    return out
  }, [dates, month, lastDay, seed.first.firstDate])

  const noticeText = (shown: Notice): React.ReactNode => {
    switch (shown.kind) {
      case 'slotGone':
        return t('flow.slotGone')
      case 'searchFailed':
        return t('flow.searchFailed')
      case 'failed':
        return t('flow.failed')
      case 'chainNoRoom':
        return t('flow.visit.chainNoRoom')
      case 'emailRequired':
        return t('flow.waitlist.emailRequired')
      case 'rebookKept':
        return t('flow.rebook.kept')
      case 'refused':
        return shown.message || t('flow.refused')
      case 'waitlist':
        return t(`flow.waitlist.${shown.outcome}`)
      case 'signIn':
        return (
          <>
            {t('flow.waitlist.signIn')}{' '}
            <a href={signInHref} className="font-medium underline">
              {t('flow.waitlist.signInLink')}
            </a>
          </>
        )
    }
  }

  const noticeBlock = notice ? (
    <Alert
      role={
        notice.kind === 'waitlist' && notice.outcome === 'joined'
          ? 'status'
          : 'alert'
      }
      data-testid="service-booking-notice"
      data-kind={notice.kind}
      variant={
        notice.kind === 'signIn' ||
        notice.kind === 'emailRequired' ||
        (notice.kind === 'waitlist' && notice.outcome === 'joined')
          ? 'default'
          : 'destructive'
      }
    >
      <AlertDescription>{noticeText(notice)}</AlertDescription>
    </Alert>
  ) : null

  if (visit) {
    return (
      <div data-testid="service-booking" className="flex flex-col gap-4">
        {noticeBlock}
        <VisitPanel
          seed={seed}
          visit={visit}
          locale={locale}
          onChain={async chainedId => {
            const last = visit.lines[visit.lines.length - 1]
            const offering = offeringOf(chainedId)
            if (!last || !offering) return false
            setNotice(null)
            const rankingAttribution = productId
              ? rankingAttributionFor(productId)
              : undefined
            const result = await addServiceBooking({
              variantId: offering.variantId,
              booking: {
                offeringId: chainedId,
                professionalId: visit.professionalId,
                appointmentId: last.appointmentId,
                partySize: visit.partySize,
              },
              ...(rankingAttribution ? { rankingAttribution } : {}),
            }).catch(() => ({ ok: false as const, reason: 'failed' as const }))
            if (!result.ok) {
              setNotice(
                result.reason === 'slot_gone'
                  ? { kind: 'chainNoRoom' }
                  : result.reason === 'refused'
                    ? {
                        kind: 'refused',
                        ...('message' in result && result.message
                          ? { message: result.message }
                          : {}),
                      }
                    : { kind: 'failed' }
              )
              return false
            }
            onCartChanged(result.cart, result.itemCount)
            const line = result.line
            if (line) {
              bookingAdded(result.cart, line.lineItemId)
              setVisit(current =>
                current
                  ? { ...current, lines: [...current.lines, line] }
                  : current
              )
            }
            return true
          }}
          onAgain={() => {
            setVisit(null)
            setNotice(null)
            setRepeatId('')
            setAttempt(count => count + 1)
          }}
        />
      </div>
    )
  }

  const rebookBlock = rebook ? (
    <Alert role="note" data-testid="service-booking-rebook">
      <AlertDescription>
        {t('flow.rebook.notice')
          .replace('{service}', rebook.serviceTitle)
          .replace(
            '{time}',
            cachedDateTimeFormat(locale, {
              timeZone: zone,
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              hour: '2-digit',
              minute: '2-digit',
            }).format(Date.parse(rebook.startsAt))
          )}
      </AlertDescription>
    </Alert>
  ) : null

  return (
    <div data-testid="service-booking" className="flex flex-col gap-4">
      {rebookBlock}
      {noticeBlock}
      <BookingFlow
        key={attempt}
        offerings={seed.offerings}
        professionals={seed.performers[offeringId] ?? []}
        policyFor={id => seed.policies[id] ?? FALLBACK_POLICY}
        searchAvailability={searchDay}
        availableDates={dates}
        fullDates={fullDates}
        month={month}
        onMonthChange={onMonthChange}
        timezone={zone}
        locale={locale}
        initial={{
          offeringIds: [seed.first.offeringId],
          professionalId: seed.first.professionalId,
          date: openingDate,
          slots: slotsOn(seed.first.slots, openingDate, zone),
        }}
        onSelectionChange={onSelectionChange}
        maxPartySize={chosenOffering?.capacity ?? 1}
        renderSlotNotices={() => (
          <>
            {policy ? (
              <>
                <PaymentModeNotice
                  policy={policy}
                  locale={locale}
                  labels={{
                    deposit: t('flow.policy.deposit'),
                    depositPercent: t('flow.policy.depositPercent'),
                    prepay: t('flow.policy.prepay'),
                    prepayUnknown: t('flow.policy.prepayUnknown'),
                    atVenue: t('flow.policy.atVenue'),
                    atVenueCard: t('flow.policy.atVenueCard'),
                  }}
                />
                <CancellationPolicyNote
                  policy={policy}
                  locale={locale}
                  labels={cancellationLabels(t)}
                />
              </>
            ) : null}
            {patchTest ? (
              <PatchTestNotice
                offeringTitle={patchTest.title}
                {...(patchTest.patchTestLeadHours
                  ? { leadHours: patchTest.patchTestLeadHours }
                  : {})}
                locale={locale}
                labels={patchTestLabels(t)}
              />
            ) : null}
            <p
              data-testid="service-booking-zone"
              className="text-caption text-muted-foreground"
            >
              {venueZoneNote(zone, t('flow.zoneNote'))}
            </p>
          </>
        )}
        summaryExtra={
          <label className="flex flex-col gap-1 text-body-sm">
            <span className="font-medium">{t('flow.repeat.label')}</span>
            <select
              data-testid="service-booking-repeat"
              value={repeatId}
              onChange={event => setRepeatId(event.target.value)}
              className="h-11 rounded-md border border-input bg-background px-3"
            >
              <option value="">{t('flow.repeat.none')}</option>
              {REPEAT_OPTIONS.map(option => (
                <option key={option.id} value={option.id}>
                  {t(`flow.repeat.${option.id}`)}
                </option>
              ))}
            </select>
          </label>
        }
        onBook={onBook}
        onJoinWaitlist={onJoinWaitlist}
        askWaitlistEmail={askEmail}
        labels={{
          service: t('flow.steps.service'),
          professional: t('flow.steps.professional'),
          time: t('flow.steps.time'),
          confirm: t('flow.steps.confirm'),
          serviceHeading: t('flow.steps.serviceHeading'),
          professionalHeading: t('flow.steps.professionalHeading'),
          timeHeading: t('flow.steps.timeHeading'),
          confirmHeading: t('flow.steps.confirmHeading'),
          back: t('flow.steps.back'),
          next: t('flow.steps.next'),
          book: t('flow.steps.book'),
          partySize: t('flow.steps.partySize'),
          fewerPeople: t('flow.steps.fewerPeople'),
          morePeople: t('flow.steps.morePeople'),
          choiceWith: t('flow.steps.choiceWith'),
          choiceAny: t('flow.steps.choiceAny'),
          change: t('flow.steps.change'),
          nextFreeDay: t('flow.steps.nextFreeDay'),
        }}
        partLabels={{
          offeringMenu: offeringMenuLabels(t),
          professionalPicker: {
            legend: t('flow.parts.legend'),
            any: t('flow.parts.any'),
            anyDescription: t('flow.parts.anyDescription'),
          },
          calendar: { empty: t('flow.parts.calendarEmpty') },
          slotGrid: {
            morning: t('flow.parts.morning'),
            afternoon: t('flow.parts.afternoon'),
            evening: t('flow.parts.evening'),
            empty: t('flow.parts.noTimes'),
            seatsLeft: t('flow.parts.seatsLeft'),
            soldOut: t('flow.parts.soldOut'),
          },
          waitlist: {
            heading: t('flow.parts.waitlistHeading'),
            from: t('flow.parts.from'),
            to: t('flow.parts.to'),
            join: t('flow.parts.join'),
            invalidWindow: t('flow.parts.invalidWindow'),
            email: t('flow.parts.email'),
            invalidEmail: t('flow.parts.invalidEmail'),
          },
          summary: {
            heading: t('flow.parts.summaryHeading'),
            anyProfessional: t('flow.parts.any'),
            totalDuration: t('flow.parts.totalDuration'),
            total: t('flow.parts.total'),
          },
          summaryNotices: {
            payment: {
              deposit: t('flow.policy.deposit'),
              depositPercent: t('flow.policy.depositPercent'),
              prepay: t('flow.policy.prepay'),
              prepayUnknown: t('flow.policy.prepayUnknown'),
              atVenue: t('flow.policy.atVenue'),
              atVenueCard: t('flow.policy.atVenueCard'),
            },
            cancellation: cancellationLabels(t),
            patchTest: patchTestLabels(t),
          },
        }}
      />
    </div>
  )
}

type T = (_key: string) => string

/** Only for an option the menu gave no policy — the loader maps one for each. */
const FALLBACK_POLICY: BookingPolicyModel = {
  mode: 'prepay',
  depositPercent: 0,
  cardRequiredAtVenue: false,
  freeCancelHours: 0,
  lateCancelFeePercent: 0,
  noShowFeePercent: 0,
}

const cancellationLabels = (t: T) => ({
  free: t('flow.policy.free'),
  noFreeWindow: t('flow.policy.noFreeWindow'),
  notCancellable: t('flow.policy.notCancellable'),
  late: t('flow.policy.late'),
  noShow: t('flow.policy.noShow'),
})

const patchTestLabels = (t: T) => ({
  title: t('flow.policy.patchTestTitle'),
  body: t('flow.policy.patchTestBody'),
  bodyNoLead: t('flow.policy.patchTestBodyNoLead'),
  confirm: t('flow.policy.patchTestConfirm'),
  confirmedTitle: t('flow.policy.patchTestConfirmed'),
})

const offeringMenuLabels = (t: T) => ({
  choose: t('flow.parts.choose'),
  add: t('flow.parts.add'),
  processing: t('flow.parts.processing'),
  patchTest: t('flow.parts.patchTestTag'),
  consultation: t('flow.parts.consultation'),
})

/**
 * After the add: what is in the cart from this page, the series it made, and
 * "add another service to this visit" — the next service starts where the
 * last one ends (`appointmentId`).
 */
function VisitPanel({
  seed,
  visit,
  locale,
  onChain,
  onAgain,
}: {
  seed: ServiceBookingSeed
  visit: Visit
  locale: string
  onChain: (_offeringId: string) => Promise<boolean>
  onAgain: () => void
}) {
  const { t } = useTranslation('bookings')
  const [choosing, setChoosing] = React.useState(false)
  const [chosen, setChosen] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const zone = seed.timezone
  const last = visit.lines[visit.lines.length - 1]

  const when = (iso: string) =>
    t('flow.visit.when')
      .replace(
        '{date}',
        cachedDateTimeFormat(locale, {
          timeZone: zone,
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }).format(Date.parse(iso))
      )
      .replace(
        '{time}',
        cachedDateTimeFormat(locale, {
          timeZone: zone,
          hour: '2-digit',
          minute: '2-digit',
        }).format(Date.parse(iso))
      )

  return (
    <section
      data-testid="service-booking-visit"
      className="flex flex-col gap-4 rounded-md border border-border p-4"
    >
      <h2 className="text-h5 font-semibold">{t('flow.visit.heading')}</h2>
      <ol className="flex flex-col gap-2">
        {visit.lines.map(line => (
          <li
            key={line.lineItemId}
            data-testid="service-booking-visit-line"
            className="flex flex-col"
          >
            <span className="text-body-sm font-medium">
              {line.serviceTitle}
            </span>
            <span className="text-body-sm text-muted-foreground">
              {when(line.startsAt)}
              {line.resourceName ? ` · ${line.resourceName}` : ''}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-caption text-muted-foreground">
        {venueZoneNote(zone, t('flow.zoneNote'))}
      </p>

      {visit.series ? (
        <SeriesSummary
          series={visit.series}
          locale={locale}
          labels={{
            heading: t('flow.visit.seriesHeading'),
            active: t('flow.visit.seriesActive'),
            upcoming: t('list.upcoming'),
            past: t('list.past'),
            held: t('flow.visit.held'),
          }}
        />
      ) : null}

      {last?.appointmentId && choosing ? (
        <div
          data-testid="service-booking-chain"
          className="flex flex-col gap-3"
        >
          <h3 className="text-body font-medium">
            {t('flow.visit.chainHeading')}
          </h3>
          <OfferingMenu
            offerings={seed.offerings}
            selectedIds={chosen ? [chosen] : []}
            onToggle={id => setChosen(current => (current === id ? null : id))}
            locale={locale}
            labels={offeringMenuLabels(t)}
          />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              disabled={!chosen || busy}
              aria-busy={busy || undefined}
              onClick={() => {
                if (!chosen) return
                setBusy(true)
                void onChain(chosen)
                  .then(added => {
                    if (added) {
                      setChoosing(false)
                      setChosen(null)
                    }
                  })
                  .finally(() => setBusy(false))
              }}
            >
              {t('flow.visit.chainAdd')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setChoosing(false)
                setChosen(null)
              }}
            >
              {t('flow.visit.chainCancel')}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {last?.appointmentId && !choosing ? (
          <Button type="button" onClick={() => setChoosing(true)}>
            {t('flow.visit.chain')}
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={onAgain}>
          {t('flow.visit.again')}
        </Button>
      </div>
    </section>
  )
}
