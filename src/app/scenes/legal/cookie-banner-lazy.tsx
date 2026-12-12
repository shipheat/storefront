'use client'

import dynamic from 'next/dynamic'

import type { CookieBannerSceneProps } from './cookie-banner-scene'

/**
 * cookie-banner-lazy.tsx — the cookie notice and the footer's Cookie settings
 * link as the pages mount them (Phase 131 task 20).
 *
 * Both render nothing on the server and nothing on the first client render
 * (the banner waits for the cookie, the link for the banner), so their code
 * need not be in any page's first load: it is fetched after hydration. Loaded
 * eagerly, the banner's two layers and their switches put 2.7–6.2 kB (gzip)
 * on every storefront route, over the budgets of five more of them.
 */
export const LazyCookieBannerScene = dynamic<CookieBannerSceneProps>(
  () => import('./cookie-banner-scene').then(scene => scene.CookieBannerScene),
  { ssr: false }
)

export const LazyCookieSettingsLink = dynamic<{ className?: string }>(
  () => import('./cookie-settings-link').then(link => link.CookieSettingsLink),
  { ssr: false }
)
