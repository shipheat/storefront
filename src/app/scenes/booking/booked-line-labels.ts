import type {
  BookingCardLabels,
  CartLineLabels,
  HoldCountdownLabels,
  PaymentModeNoticeLabels,
} from '@paakd/design'

/**
 * booked-line-labels.ts — a booked line's words after the product page: the
 * cart line and its hold, the confirmation's visit, the waitlist claim page
 * (SF Phase 6, task 6). Pure.
 *
 * They live in the `bookings` namespace under `cart`, `confirmation` and
 * `claim` (the booking flow's are under `flow`). `t` is next-translate's; a
 * key it cannot find comes back as the key itself, which is why the spec
 * asserts every one against the four locale files. The `{count}`-style
 * placeholders are the design system's, filled by the component.
 */

/** next-translate's `t`, as much of it as these readers use. */
export type Translate = (_key: string) => string

/** What the cart says about a booked line. */
export interface BookedLineLabels {
  line: Pick<
    CartLineLabels,
    'booking' | 'bookingWith' | 'holdLapsed' | 'rebook'
  >
  hold: HoldCountdownLabels
  /** Above the lines, when the checkout sent the shopper back for one. */
  lapsedMessage: string
  paymentMode: PaymentModeNoticeLabels
}

export const bookedLineLabels = (t: Translate): BookedLineLabels => ({
  line: {
    booking: t('cart.booking'),
    bookingWith: t('cart.bookingWith'),
    holdLapsed: t('cart.holdLapsed'),
    rebook: t('cart.rebook'),
  },
  hold: {
    minutes: t('cart.hold.minutes'),
    seconds: t('cart.hold.seconds'),
    expired: t('cart.hold.expired'),
  },
  lapsedMessage: t('cart.lapsedMessage'),
  paymentMode: {
    deposit: t('cart.paymentMode.deposit'),
    depositPercent: t('cart.paymentMode.depositPercent'),
    prepay: t('cart.paymentMode.prepay'),
    prepayUnknown: t('cart.paymentMode.prepayUnknown'),
    atVenue: t('cart.paymentMode.atVenue'),
    atVenueCard: t('cart.paymentMode.atVenueCard'),
  },
})

/** The confirmation's visit block: its heading and the booking card's words. */
export interface VisitLabels {
  heading: string
  card: Pick<BookingCardLabels, 'held' | 'confirmed' | 'addToCalendar'>
}

export const visitLabels = (t: Translate): VisitLabels => ({
  heading: t('confirmation.heading'),
  card: {
    held: t('confirmation.held'),
    confirmed: t('confirmation.confirmed'),
    addToCalendar: t('confirmation.addToCalendar'),
  },
})

/** Why a claim did not land in the cart: each has its own page. */
export const CLAIM_PROBLEMS = [
  'offer_gone',
  'invalid',
  'failed',
  'sign_in_required',
] as const
export type ClaimProblem = (typeof CLAIM_PROBLEMS)[number]

export const isClaimProblem = (value: unknown): value is ClaimProblem =>
  (CLAIM_PROBLEMS as readonly unknown[]).includes(value)

const problemKey: Record<ClaimProblem, string> = {
  offer_gone: 'offerGone',
  invalid: 'invalid',
  failed: 'failed',
  sign_in_required: 'signIn',
}

export interface ClaimLabels {
  title: string
  intro: string
  submit: string
  continue: string
  signIn: string
  problems: Record<ClaimProblem, { title: string; body: string }>
}

export const claimLabels = (t: Translate): ClaimLabels => ({
  title: t('claim.title'),
  intro: t('claim.intro'),
  submit: t('claim.submit'),
  continue: t('claim.continue'),
  signIn: t('claim.signIn.action'),
  problems: Object.fromEntries(
    CLAIM_PROBLEMS.map(problem => [
      problem,
      {
        title: t(`claim.${problemKey[problem]}.title`),
        body: t(`claim.${problemKey[problem]}.body`),
      },
    ])
  ) as ClaimLabels['problems'],
})
