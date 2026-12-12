import type {
  AddToCartRequest,
  CartModel,
  ProductDetailModel,
  ProductDetailProps,
} from '@paakd/design'
import type { ServiceBookingLoad } from '../../booking/load-service-booking'

/**
 * SF 6 — what the scene hands `ProductDetail`'s buy box for one kind of
 * product. `product-scene.tsx` chooses these with one `switch` on
 * `model.kind`; each non-standard kind builds its own in a sibling module
 * (`service.tsx`, `gift-card.tsx`, `digital.tsx`), so the task that fills one
 * kind never edits another's.
 *
 * - `onAddToCart` — the buy box's cart row (and the quick-add bar). The design
 *   system shows no cart row for `gift_card` (its form calls this with the
 *   amount and recipient instead) nor for `service`.
 * - `bookingSlot` — mounted in the buy box above the cart row.
 * - `renderDeliveryPromise` — mounted under the cart row, per selected variant.
 *   Shipped products only: the `standard` branch owns it.
 */
export type BuyBoxSlots = Pick<
  ProductDetailProps,
  'onAddToCart' | 'bookingSlot' | 'renderDeliveryPromise'
>

/** What the scene lends a kind's buy box. */
export interface BuyBoxContext {
  model: ProductDetailModel
  locale: string
  /**
   * The scene's plain add: `cart/v1` with the variant and quantity, then the
   * toast and the mini-cart. A kind that needs more on its line (a recipient,
   * a booking) brings its own action and does not call this.
   */
  addToCart: (_request: AddToCartRequest) => void
  // SF 6 — a service's first render (task 3).
  /**
   * What the route read on the server for a `service` product: the menu and
   * a fortnight of times for the default option and "any professional"
   * (`scenes/booking/load-service-booking.ts`). Absent for every other kind,
   * which makes no booking call. The flow mounts from it without a request
   * from the browser; later reads are the `@paakd/actions` booking actions,
   * called from the flow's callbacks.
   */
  booking?: ServiceBookingLoad
  /**
   * SF 6 task 4 — the scene's add plumbing around a kind's own action: busy
   * while it runs, then the cart it answered with into the mini-cart and the
   * "added" toast, or its message as an error toast. A kind that refuses
   * before calling anything passes an answered promise.
   */
  runAdd: (_add: () => Promise<BuyBoxAddResult>) => void
  /** next-translate's `t` over the `fulfilment` namespace the page loads. */
  t: (_key: string) => string
}

/** What a kind's add action answers `runAdd` with. */
export type BuyBoxAddResult =
  | { ok: true; cart: CartModel; itemCount: number }
  | { ok: false; message: string }
