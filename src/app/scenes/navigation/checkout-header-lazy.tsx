'use client'

import dynamic from 'next/dynamic'

import type { CheckoutHeaderClient } from './checkout-header-client'

/**
 * checkout-header-lazy.tsx — the checkout's header as the locale layout mounts
 * it (B713).
 *
 * The layout hands `SiteChrome` both headers on every page, and `SiteChrome`
 * draws this one on the checkout's routes only (B694). Imported directly, its
 * code (`CheckoutHeader` and the cart count it reads) was in every page's
 * first load, about 0.9 kB (gzip) that put four route groups over their
 * budgets. Split out, it is rendered on the server as before and its code is
 * fetched only where it is drawn.
 */
export const LazyCheckoutHeaderClient = dynamic<
  Parameters<typeof CheckoutHeaderClient>[0]
>(() => import('./checkout-header-client').then(m => m.CheckoutHeaderClient))
