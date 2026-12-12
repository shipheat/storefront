/**
 * inventory.ts — every origin the checkout's content security policy names
 * (Phase 131, design §11), with who it belongs to, why the checkout needs it
 * and the phase that added it. `policy.ts` builds the header from this list
 * alone, and `inventory.spec.ts` fails when the two differ: adding a host is
 * a reviewed change here, never a string in the builder.
 *
 * The shop's own values — its assets domain and its pixel sandbox — are
 * placeholders the builder fills from config.
 */

export type CspDirective =
  | 'script-src'
  | 'frame-src'
  | 'connect-src'
  | 'img-src'

export interface CspSource {
  directive: CspDirective
  /** An origin, a wildcard origin, or a placeholder for the shop's own. */
  source: string
  owner: string
  why: string
  phase: string
  /** Listed, but not in the header. */
  inactive?: string
}

/** The shop's assets domain (`Shared.build.getAssetsURL()`). */
export const ASSETS = '{assets}'
/** The shop's pixel sandbox, `https://<shop>.<sandbox-domain>`. */
export const SANDBOX = '{sandbox}'

export const CHECKOUT_SOURCES: readonly CspSource[] = [
  {
    directive: 'frame-src',
    source: 'https://js.stripe.com',
    owner: 'Stripe',
    why: 'Stripe Elements renders the card fields in its own frame',
    phase: 'SF 10',
  },
  {
    directive: 'frame-src',
    source: 'https://hooks.stripe.com',
    owner: 'Stripe',
    why: '3-D Secure challenges open in a Stripe frame',
    phase: 'SF 10',
  },
  {
    directive: 'frame-src',
    source: 'https://www.paypal.com',
    owner: 'PayPal',
    why: 'the PayPal buttons and their pop-up flow',
    phase: 'SF 10',
  },
  {
    directive: 'frame-src',
    source: 'https://challenges.cloudflare.com',
    owner: 'Cloudflare Turnstile',
    why: 'the human check on a guest checkout',
    phase: 'Phase 98',
  },
  {
    directive: 'frame-src',
    source: SANDBOX,
    owner: 'the shop (its pixels)',
    why: 'each consented pixel runs in a sealed frame on the sandbox origin',
    phase: 'Phase 131',
  },
  {
    directive: 'frame-src',
    source: 'https://pay.amazon.eu',
    owner: 'Amazon Pay',
    why: 'the Amazon Pay button (SF 10 D2)',
    phase: 'SF 10',
    inactive: 'not used by the pilot (IP-Q4)',
  },
  {
    directive: 'connect-src',
    source: 'https://api.stripe.com',
    owner: 'Stripe',
    why: 'Stripe.js confirms the payment',
    phase: 'SF 10',
  },
  {
    directive: 'connect-src',
    source: 'https://www.paypal.com',
    owner: 'PayPal',
    why: 'the PayPal SDK creates and captures the order',
    phase: 'SF 10',
  },
  {
    directive: 'connect-src',
    source: 'https://api.mapbox.com',
    owner: 'Mapbox',
    why: 'the store and pick-up point map',
    phase: 'SF 5 task 6',
  },
  {
    directive: 'connect-src',
    source: 'https://events.mapbox.com',
    owner: 'Mapbox',
    why: 'the map library reports its tile loads',
    phase: 'SF 5 task 6',
  },
  {
    directive: 'connect-src',
    source: 'https://payments.amazon.eu',
    owner: 'Amazon Pay',
    why: 'the Amazon Pay checkout session (SF 10 D2)',
    phase: 'SF 10',
    inactive: 'not used by the pilot (IP-Q4)',
  },
  {
    directive: 'img-src',
    source: ASSETS,
    owner: 'the shop',
    why: 'product images on the summary and the confirmation',
    phase: 'before Phase 131',
  },
  {
    directive: 'img-src',
    source: 'https://*.stripe.com',
    owner: 'Stripe',
    why: 'card brand marks Stripe.js draws',
    phase: 'SF 10',
  },
  {
    directive: 'img-src',
    source: 'https://www.paypalobjects.com',
    owner: 'PayPal',
    why: 'the PayPal buttons’ marks',
    phase: 'SF 10',
  },
  {
    directive: 'img-src',
    source: 'https://api.mapbox.com',
    owner: 'Mapbox',
    why: 'map tiles',
    phase: 'SF 5 task 6',
  },
]
