import { accountBookings } from '@app/lib/flags'
import { FIRST_WINDOW_DAYS } from './booking-window'
export { FIRST_WINDOW_DAYS } from './booking-window'
import {
  availableDates,
  bookedLine,
  offeringModels,
  performersFor,
  searchAvailability,
  serviceMenu,
  toSchemaUuid,
  venueMonth,
  venueWindow,
  type ServiceMenuView,
} from '@paakd/actions'
import type {
  BookingPolicyModel,
  OfferingModel,
  PriceModel,
  ProfessionalModel,
  SlotModel,
} from '@paakd/design'

/**
 * load-service-booking.ts — a service product's first render (SF 6 task 3).
 *
 * The product route calls this only for a `service` product (every other
 * kind makes no booking call at all). It reads the menu, then one fortnight
 * of availability for the default option with "any professional", so the
 * first paint has slots without a request from the browser (spec "First
 * render"). Every later read is `searchAvailability` from the booking flow's
 * callbacks (task 5) — never an effect on mount.
 *
 * The answer is already in `@paakd/design`'s models (`OfferingModel`,
 * `ProfessionalModel`, `BookingPolicyModel`, `SlotModel`), so the flow mounts
 * it as it stands; `menu` keeps what the design system has no field for
 * (each option's variant, lead time, horizon, cutoffs).
 */

/** What the product route hands the scene for a service. */
export interface ServiceBookingSeed {
  /** The menu as the action answered it (variant ids, cutoffs, horizon). */
  menu: ServiceMenuView
  /** IANA zone every time on the page is read and labelled in. */
  timezone: string
  /** The options `OfferingMenu` lists, priced from their variants. */
  offerings: OfferingModel[]
  /** Everyone on the menu, without per-option terms. */
  professionals: ProfessionalModel[]
  /**
   * Per offering id: who performs it, in "any professional" order, each with
   * their price and duration for that option — `ProfessionalPicker`'s list.
   */
  performers: Record<string, ProfessionalModel[]>
  /**
   * Per offering id: the policy in force — `BookingFlow.policyFor`,
   * `PaymentModeNotice`, `CancellationPolicyNote`. No `dueNow`/`dueLater`:
   * the storefront never works those out (design §3).
   */
  policies: Record<string, BookingPolicyModel>
  /** The option the page opens on: the default variant's, else the first. */
  defaultOfferingId: string
  /** The fortnight the server read. */
  first: {
    offeringId: string
    /**
     * "Any professional" (null) — or, when rebooking a lapsed line, the
     * line's professional if they still perform its option.
     */
    professionalId: string | null
    partySize: 1
    /** The instants searched, `to` exclusive. */
    from: string
    to: string
    /** The venue's today, "YYYY-MM-DD". */
    firstDate: string
    /** `BookingCalendar`'s opening month, "YYYY-MM". */
    month: string
    slots: SlotModel[]
    /** Venue days with at least one slot — `BookingCalendar.availableDates`. */
    availableDates: string[]
    /** The search failed; `slots` is empty for that reason, not for none. */
    failed: boolean
  }
  /**
   * SF 6 task 8 (D29): the page was opened with `?rebook=<line>` for a
   * booked line of the shopper's cart — the flow opens on that line's option
   * and professional, says which booking it is replacing, and its add takes
   * the lapsed line out. Absent when the line is not in the cart.
   */
  rebook?: { lineItemId: string; serviceTitle: string; startsAt: string }
  /**
   * SF 6 task 8 (D32): the shopper is signed out, so the waitlist asks for
   * the address its offer is mailed to. Absent or false: not asked, unless
   * `joinWaitlist` answers `email_required`.
   */
  guest?: boolean
}

export type ServiceBookingLoad =
  | { ok: true; seed: ServiceBookingSeed }
  /**
   * `empty` — the product has no option that can be booked online (or none
   * the page can price); the rest are the menu read's own reasons.
   */
  | { ok: false; reason: 'invalid' | 'not_found' | 'failed' | 'empty' }

export interface LoadServiceBookingInput {
  productId: string
  /** The product page's variants: id and price (minor units, page currency). */
  variants: readonly { id: string; price: PriceModel }[]
  /** The variant the page opens on (`selectedVariant(model)`). */
  defaultVariantId?: string
  /** The product's title: what a lone placeholder option is called by (B1042). */
  productTitle?: string
  /** The render's instant, which the page also hands the scene. */
  now: string
  /** `?rebook=<line>`: a booked line of the cart whose hold lapsed (D29). */
  rebook?: string
  /** The shopper is signed out (the page knows it from its own reads). */
  guest?: boolean
}

/** Two spellings of one id (`var_…`, a bare ULID, a UUID) compare equal. */
function sameId(a: string, b: string): boolean {
  if (a === b) return true
  try {
    return toSchemaUuid(a) === toSchemaUuid(b)
  } catch {
    return false
  }
}

export async function loadServiceBooking({
  productId,
  variants,
  defaultVariantId,
  productTitle,
  now,
  rebook,
  guest,
}: LoadServiceBookingInput): Promise<ServiceBookingLoad> {
  try {
    if (!(await accountBookings())) return { ok: false, reason: 'empty' }
  } catch {
    return { ok: false, reason: 'failed' }
  }
  // The cart read never creates a cart (`existingCart`), so a render may
  // make it; it runs beside the menu read, not after it.
  const [read, lapsed] = await Promise.all([
    serviceMenu(productId),
    rebook ? bookedLine(rebook) : undefined,
  ])
  if (!read.ok) return { ok: false, reason: read.reason }
  const { menu } = read

  const priceOf = (variantId: string) =>
    variants.find(variant => sameId(variant.id, variantId))?.price
  const offerings: OfferingModel[] = offeringModels(menu, priceOf, productTitle)
  const first = offerings[0]
  if (!first) return { ok: false, reason: 'empty' }
  const currency = first.price.currency

  // D29: the lapsed line's option, if this product still offers it priced.
  const rebooked =
    lapsed?.ok && offerings.some(one => one.id === lapsed.line.offeringId)
      ? lapsed.line
      : undefined
  const chosen =
    rebooked?.offeringId ??
    (defaultVariantId
      ? menu.offerings.find(
          offering =>
            sameId(offering.variantId, defaultVariantId) &&
            offerings.some(priced => priced.id === offering.id)
        )?.id
      : undefined) ??
    first.id

  // The professional the shopper asked for on that line, while they still
  // perform the option; else any (the venue chose last time too).
  const professionalId =
    rebooked?.resourceWasRequested &&
    rebooked.resourceId &&
    menu.offerings
      .find(offering => offering.id === chosen)
      ?.performers.some(one => one.resourceId === rebooked.resourceId)
      ? rebooked.resourceId
      : null

  const window = venueWindow(now, FIRST_WINDOW_DAYS, menu.timezone)
  const found = await searchAvailability({
    services: [chosen],
    from: window.from,
    to: window.to,
    partySize: 1,
    ...(professionalId ? { professionalId } : {}),
  })
  const slots: SlotModel[] = found.ok ? found.slots : []

  const professionals: ProfessionalModel[] = menu.professionals.map(one => ({
    id: one.id,
    name: one.name,
    ...(one.title ? { title: one.title } : {}),
    ...(one.imageUrl
      ? {
          image: { src: one.imageUrl, alt: one.name, width: 96, height: 96 },
        }
      : {}),
  }))

  return {
    ok: true,
    seed: {
      menu,
      timezone: menu.timezone,
      offerings,
      professionals,
      performers: Object.fromEntries(
        offerings.map(offering => [
          offering.id,
          performersFor(menu, offering.id, currency),
        ])
      ),
      policies: Object.fromEntries(
        menu.offerings.map(offering => [offering.id, offering.policy])
      ),
      defaultOfferingId: chosen,
      first: {
        offeringId: chosen,
        professionalId,
        partySize: 1,
        from: window.from,
        to: window.to,
        firstDate: window.firstDate,
        month: venueMonth(window.firstDate),
        slots,
        availableDates: availableDates(slots, menu.timezone),
        failed: !found.ok,
      },
      ...(rebooked
        ? {
            rebook: {
              lineItemId: rebooked.lineItemId,
              serviceTitle: rebooked.serviceTitle,
              startsAt: rebooked.startsAt,
            },
          }
        : {}),
      ...(guest ? { guest: true } : {}),
    },
  }
}
