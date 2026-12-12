'use client'

import { useSelectedLayoutSegments } from 'next/navigation'
import type { ReactNode } from 'react'

/**
 * The `[lang]` routes that render no site header or footer. `*` matches any
 * one segment. An intercepted sheet (`@auth`, `@manage`, `@dialog`, …) leaves
 * the page underneath in `children`, so that page keeps its chrome.
 */
export const CHROMELESS: readonly (readonly string[])[] = [
  ['(auth)'],
  ['account', 'address'],
  ['design'],
  ['product', '*', '(internal)'],
]

/**
 * B694: the checkout's routes, which draw the checkout's own header and footer
 * (logo, cart and the legal links) instead of the shop's. The confirmation is
 * not one of them: the order is placed, and the full header (account, search,
 * order tracking) is where the shopper goes next.
 */
export const ENCLOSED: readonly (readonly string[])[] = [['checkout']]
const OPEN_AGAIN: readonly (readonly string[])[] = [
  ['checkout', 'confirmation'],
]

const matches = (segments: string[], pattern: readonly string[]): boolean =>
  pattern.every(
    (part, index) =>
      segments[index] !== undefined &&
      (part === '*' || segments[index] === part)
  )

/**
 * SF 4: the header and footer are mounted once, by the locale layout, around
 * every page — except the routes that never had them (`CHROMELESS`).
 *
 * The page keeps one position whichever way it goes (SF 3): a chromeless
 * route renders `null` where the header and footer would be, rather than a
 * shorter fragment. Otherwise crossing between the two — signing in at
 * `/sign-in` and being sent back to `/account` — moved the page's slot, React
 * remounted the whole route tree while Next swapped segments, and lost a
 * node doing it ("removeChild … not a child of this node").
 */
export function SiteChrome({
  header,
  footer,
  checkoutHeader = null,
  checkoutFooter = null,
  children,
}: {
  header: ReactNode
  footer: ReactNode
  /** B694: drawn instead of `header` on the checkout's routes (`ENCLOSED`). */
  checkoutHeader?: ReactNode
  checkoutFooter?: ReactNode
  children: ReactNode
}) {
  const segments = useSelectedLayoutSegments()
  const at = (patterns: readonly (readonly string[])[]) =>
    patterns.some(pattern => matches(segments, pattern))
  const chrome = at(CHROMELESS)
    ? 'none'
    : at(ENCLOSED) && !at(OPEN_AGAIN)
      ? 'checkout'
      : 'shop'
  // One slot each, whichever is drawn, so the page keeps its position (SF 3).
  return (
    <>
      {chrome === 'shop'
        ? header
        : chrome === 'checkout'
          ? checkoutHeader
          : null}
      {children}
      {chrome === 'shop'
        ? footer
        : chrome === 'checkout'
          ? checkoutFooter
          : null}
    </>
  )
}
