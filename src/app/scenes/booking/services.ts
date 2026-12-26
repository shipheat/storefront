import { Code } from '@connectrpc/connect'
import {
  getProductsByIds,
  listServices,
  offeringModels,
  resolveCartContext,
  toSchemaUuid,
  type ServiceListing,
} from '@paakd/actions'
import type { GetProductResponse } from '@paakd/api'
import type { ServiceLinkModel } from '@paakd/design'
import { cache } from 'react'

import { accountBookings } from '../../lib/flags'
import { productHref } from '../../lib/product-href'
import { toProductDetailModel } from '../product/adapters'

/**
 * services.ts — the storefront's side of the salon's menu (SF 28).
 *
 * `storefront.module.bookings` is the storefront's bookings switch (design
 * §1): off, the services page answers 404 and nothing points to it. On, the
 * header's "Book an appointment" and the home page's booking band appear only
 * while the shop has a service to book — a shop that sells none shows no
 * entry that leads nowhere.
 */

/** Whether the shop has switched the storefront's bookings on. */
export async function bookingsSwitchedOn(): Promise<boolean> {
  return await accountBookings()
}

/**
 * Bookings are offered: the switch is on and the menu lists a service. A menu
 * that cannot be read counts as nothing offered — the header and the home
 * page must not break for it. Memoised for the request.
 */
export const bookingsOffered = cache(async (): Promise<boolean> => {
  if (!(await bookingsSwitchedOn())) return false
  const read = await listServices()
  return read.status === 'success' && read.value.length > 0
})

/** Two spellings of one id (`var_…`, a bare ULID, a UUID) compare equal. */
function sameId(a: string, b: string): boolean {
  if (a === b) return true
  try {
    return toSchemaUuid(a) === toSchemaUuid(b)
  } catch {
    return false
  }
}

/**
 * The menu's rows: each service priced in the shopper's region from its own
 * product read, its length spanning its options and who performs them. A
 * service the region cannot price — the product was not answered, or no
 * option has a price — is left out.
 */
export function toServiceLinks(
  listings: readonly ServiceListing[],
  products: Readonly<Record<string, GetProductResponse>>,
  lang: string,
  currency?: string
): ServiceLinkModel[] {
  return listings.flatMap(listing => {
    const response = products[listing.productId]
    if (!response) return []
    const model = toProductDetailModel(
      response,
      lang,
      currency ? { currency } : {}
    )
    if (!model) return []
    const priced = offeringModels(
      listing.menu,
      variantId =>
        model.variants.find(variant => sameId(variant.id, variantId))?.price,
      listing.title
    )
    if (priced.length === 0) return []
    const ids = new Set(priced.map(offering => offering.id))
    const minutes = listing.menu.offerings
      .filter(offering => ids.has(offering.id))
      .flatMap(offering => [
        offering.durationMinutes,
        ...offering.performers.flatMap(performer =>
          performer.durationMinutes ? [performer.durationMinutes] : []
        ),
      ])
    const cheapest = priced.reduce((low, offering) =>
      offering.price.amountMinor < low.price.amountMinor ? offering : low
    )
    const varies = priced.some(
      offering =>
        offering.price.isFrom ||
        offering.price.amountMinor !== cheapest.price.amountMinor
    )
    return [
      {
        id: listing.productId,
        title: listing.title,
        href: productHref(lang, listing.productId, undefined, model.slug),
        ...(listing.subtitle ? { description: listing.subtitle } : {}),
        durationMinutes: {
          min: Math.min(...minutes),
          max: Math.max(...minutes),
        },
        price: {
          amountMinor: cheapest.price.amountMinor,
          currency: cheapest.price.currency,
          ...(varies ? { isFrom: true } : {}),
        },
        ...(listing.thumbnail
          ? {
              image: {
                src: listing.thumbnail,
                alt: '',
                width: 128,
                height: 128,
              },
            }
          : {}),
      },
    ]
  })
}

export type ServiceLinksRead =
  | { ok: true; services: ServiceLinkModel[] }
  | { ok: false; reason: string }

/**
 * The menu as the shopper sees it: the services (cached across requests),
 * then their products in one batch read (`GetProducts`) in the shopper's
 * region. `limit`
 * keeps the first services only (the home page's band).
 */
export async function loadServiceLinks(
  lang: string,
  options: { limit?: number } = {}
): Promise<ServiceLinksRead> {
  const [read, context] = await Promise.all([
    listServices(),
    resolveCartContext(),
  ])
  if (read.status !== 'success') return { ok: false, reason: read.reason }
  const listings =
    options.limit === undefined
      ? read.value
      : read.value.slice(0, options.limit)
  if (listings.length === 0) return { ok: true, services: [] }
  // A price is the region's: without the shopper's context nothing can be
  // priced, which is a failure to read, not an empty menu.
  if (!context.ok) return { ok: false, reason: 'no cart context' }
  const batch = await getProductsByIds(
    listings.map(listing => listing.productId),
    {
      currencyCode: context.value.currencyCode,
      regionId: context.value.regionId,
    }
  )
  // A product that is gone is left off the menu; one that could not be read
  // is a failure to read (design §1), not a shorter menu.
  const failed = Object.values(batch.errors).find(
    failure => failure.code !== Code.NotFound
  )
  if (failed) return { ok: false, reason: failed.reason }
  return {
    ok: true,
    services: toServiceLinks(
      listings,
      batch.values,
      lang,
      context.value.currencyCode
    ),
  }
}
