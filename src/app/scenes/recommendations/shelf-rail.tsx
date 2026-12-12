'use client'

import {
  RecommendationRail,
  type RecommendationShelfModel,
} from '@paakd/design'
import { ClientLink } from '../../../lib/client-link'
import { recommendationTelemetry } from './telemetry'

export interface ShelfRailProps {
  shelf: RecommendationShelfModel
  heading: string
  locale: string
  className?: string
}

/**
 * shelf-rail.tsx — a served shelf on a page the server renders (SF 24): a
 * category's `category_top`, the home page's `home_personalized`.
 *
 * The telemetry is a client object (its callbacks call server actions), and
 * a Server Component cannot hand a function to a client one, so the page
 * passes the shelf and this wraps the design system's rail with the
 * storefront's `recommendationTelemetry` — the same object every other rail
 * reports through.
 */
export function ShelfRail({
  shelf,
  heading,
  locale,
  className,
}: ShelfRailProps) {
  return (
    <RecommendationRail
      shelf={shelf}
      heading={heading}
      telemetry={recommendationTelemetry}
      locale={locale}
      linkComponent={ClientLink}
      {...(className ? { className } : {})}
    />
  )
}
