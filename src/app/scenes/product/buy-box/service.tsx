import { productHref } from '../../../lib/product-href'
import { loginWithReturnPath } from '../../account/return-path'
import { ServiceBooking } from '../../booking/service-booking'
import type { BuyBoxContext, BuyBoxSlots } from './slots'

/**
 * SF 6 — a service's buy box. A service is bought by choosing a time, so it
 * has no plain cart row (the design system hides it for `service`) and never
 * `context.addToCart`: an add without a slot is one the cart would refuse.
 *
 * `bookingSlot` mounts the booking flow (`scenes/booking/service-booking.tsx`)
 * from the route's seed: option → professional or any → day → time, the
 * policy above the times, the add through `addBookingToCart`. The flow keeps
 * its own refusals (a slot gone reloads the day; the server's sentence for
 * any other); a booking that went in is handed to the scene's `runAdd`, which
 * puts the cart in the mini-cart and the header's count and says so.
 */
export function serviceBuyBox(context: BuyBoxContext): BuyBoxSlots {
  if (!context.booking) return {}
  return {
    bookingSlot: (
      <ServiceBooking
        booking={context.booking}
        productId={context.model.id}
        locale={context.locale}
        onCartChanged={(cart, itemCount) =>
          context.runAdd(() => Promise.resolve({ ok: true, cart, itemCount }))
        }
        signInHref={loginWithReturnPath(
          context.locale,
          productHref(
            context.locale,
            context.model.id,
            undefined,
            context.model.slug
          )
        )}
      />
    ),
  }
}
