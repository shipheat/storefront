import { accountBookings } from '@app/lib/flags'
import {
  isOpenWaitlistEntry,
  toBookingModel,
  toWaitlistEntryModel,
} from '@app/scenes/account/account-models'
import { MyBookingsScene } from '@app/scenes/account/my-bookings-scene'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { bookingsOffered } from '@app/scenes/booking/services'
import {
  listMyBookings,
  listMyWaitlist,
  resolveCartContext,
} from '@paakd/actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound, redirect } from 'next/navigation'

interface PageProps {
  params: Promise<{ lang: string }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('nav.bookings'), robots: { index: false, follow: false } }
}

/**
 * The customer's appointments (SF 3 task 6): what is coming and what has
 * been, each with reschedule and cancel while it is still ahead. A booking's
 * price carries no currency on the wire, so the shopper's region's is used —
 * the same read the cart makes, memoised for the request. The page reads the
 * clock once and hands it down, so the fee a card states and the fee its
 * dialog states are worked out at the same instant.
 *
 * SF 20: the waitlist is read beside them. A waitlist that cannot be read is
 * an empty tab, not a failed page.
 */
export default async function BookingsPage({ params }: PageProps) {
  if (!(await accountBookings())) notFound()
  const { lang } = await params
  const [result, waitlist, context, offered] = await Promise.all([
    listMyBookings(),
    listMyWaitlist(),
    resolveCartContext(),
    // SF 28 (the Treatwell audit's 4.2): "Book again" on past visits, while
    // the shop offers bookings.
    bookingsOffered(),
  ])
  if (!result.ok && result.reason === 'not_signed_in') {
    redirect(loginWithReturnPath(lang, `/${lang}/account/bookings`))
  }
  const { t } = createTranslation('bookings')
  const currency = context.ok ? context.value.currencyCode.toUpperCase() : 'EUR'
  const now = Date.now()

  return (
    <section data-testid="account-bookings" className="flex flex-col gap-4">
      <h2 className="text-h4">{t('heading')}</h2>
      {result.ok ? (
        <MyBookingsScene
          bookings={result.bookings.map(booking => ({
            model: toBookingModel(booking, currency, now),
            offeringId: booking.offeringId,
            resourceId: booking.resourceId,
          }))}
          waitlist={
            waitlist.ok
              ? waitlist.entries.filter(isOpenWaitlistEntry).map(entry => ({
                  model: toWaitlistEntryModel(entry),
                  timezone: entry.timezone,
                }))
              : []
          }
          now={now}
          locale={lang}
          {...(offered ? { bookAgainHref: `/${lang}/book` } : {})}
          labels={{
            list: {
              upcoming: t('list.upcoming'),
              past: t('list.past'),
              waitlist: t('list.waitlist'),
              series: t('list.series'),
              noUpcoming: t('list.noUpcoming'),
              noPast: t('list.noPast'),
              noWaitlist: t('list.noWaitlist'),
              noSeries: t('list.noSeries'),
            },
            card: {
              held: t('card.held'),
              confirmed: t('card.confirmed'),
              completed: t('card.completed'),
              cancelled: t('card.cancelled'),
              noShow: t('card.noShow'),
              rescheduled: t('card.rescheduled'),
              reschedule: t('card.reschedule'),
              cancel: t('card.cancel'),
              cancelFee: t('card.cancelFee'),
              feeCharged: t('card.feeCharged'),
              addToCalendar: t('card.addToCalendar'),
              notCancellable: t('card.notCancellable'),
              holdMinutes: t('card.holdMinutes'),
              holdSeconds: t('card.holdSeconds'),
              holdExpired: t('card.holdExpired'),
              // SF 28 (the Treatwell audit's 4.2): on a visit that is over.
              bookAgain: t('card.bookAgain'),
            },
            series: {
              heading: t('seriesSummary.heading'),
              active: t('seriesSummary.active'),
              cancelled: t('seriesSummary.cancelled'),
              completed: t('seriesSummary.completed'),
              cancelSeries: t('seriesSummary.cancelSeries'),
            },
            waitlistCard: {
              waiting: t('waitlistCard.waiting'),
              offered: t('waitlistCard.offered'),
              claimed: t('waitlistCard.claimed'),
              expired: t('waitlistCard.expired'),
              left: t('waitlistCard.left'),
              anyProfessional: t('waitlistCard.anyProfessional'),
              claim: t('waitlistCard.claim'),
              leave: t('waitlistCard.leave'),
            },
            // SF 28 (4.6): the reschedule dialog's calendar and times.
            rescheduleParts: {
              calendar: { empty: t('flow.parts.calendarEmpty') },
              slotGrid: {
                morning: t('flow.parts.morning'),
                afternoon: t('flow.parts.afternoon'),
                evening: t('flow.parts.evening'),
                empty: t('flow.parts.noTimes'),
                seatsLeft: t('flow.parts.seatsLeft'),
                soldOut: t('flow.parts.soldOut'),
              },
            },
            cancel: {
              title: t('cancel.title'),
              description: t('cancel.description'),
              fee: t('cancel.fee'),
              free: t('cancel.free'),
              reason: t('cancel.reason'),
              confirm: t('cancel.confirm'),
              keep: t('cancel.keep'),
            },
            reschedule: {
              title: t('reschedule.title'),
              description: t('reschedule.description'),
              confirm: t('reschedule.confirm'),
              keep: t('reschedule.keep'),
            },
            cancelled: t('cancelled'),
            moved: t('moved'),
            failed: t('changeFailed'),
            left: t('left'),
            offerGone: t('offerGone'),
            cancelSeries: {
              title: t('cancelSeries.title'),
              description: t('cancelSeries.description'),
              confirm: t('cancelSeries.confirm'),
              keep: t('cancelSeries.keep'),
            },
            seriesRule: t('seriesRule'),
            seriesCancelled: t('seriesCancelled'),
          }}
        />
      ) : (
        <p role="alert" className="text-body-sm text-muted-foreground">
          {t('failed')}
        </p>
      )}
    </section>
  )
}
