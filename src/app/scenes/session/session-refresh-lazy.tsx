'use client'

import dynamic from 'next/dynamic'

/**
 * session-refresh-lazy.tsx — the session's background refresh as the locale
 * layout mounts it (B713).
 *
 * `SessionRefresh` draws nothing: it schedules the next refresh three minutes
 * before the session expires. Its code need not be in any page's first load,
 * so it is fetched after hydration, as the cookie banner's is.
 */
export const LazySessionRefresh = dynamic(
  () => import('./session-refresh').then(module => module.SessionRefresh),
  { ssr: false }
)
