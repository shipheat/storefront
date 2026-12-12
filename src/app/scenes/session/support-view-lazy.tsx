'use client'

import dynamic from 'next/dynamic'

import type { SupportViewBar } from './support-view'

/**
 * support-view-lazy.tsx — the support-view bar as the locale layout mounts it
 * (B713).
 *
 * The layout draws it only while staff are in a support view, which no
 * shopper ever is. Imported directly, its code (the bar, its banner and the
 * claim page beside it) was in every page's first load; split out, it is
 * rendered on the server as before and its code is fetched only when drawn.
 */
export const LazySupportViewBar = dynamic<Parameters<typeof SupportViewBar>[0]>(
  () => import('./support-view').then(module => module.SupportViewBar)
)
