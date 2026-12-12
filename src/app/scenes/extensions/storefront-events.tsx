'use client'

import type { StorefrontEventName } from '@paakd/checkout-extension'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

import {
  emitStorefrontEvent,
  routeTemplate,
  type StorefrontEventContext,
} from './events'

/** Emits one page_viewed for each App Router pathname. usePathname never
 * includes the query, and routeTemplate removes dynamic record values. */
export function StorefrontPageView() {
  const pathname = usePathname()
  useEffect(() => {
    emitStorefrontEvent('page_viewed', {
      route: routeTemplate(pathname),
    })
  }, [pathname])
  return null
}

/** Emits a page fact after the page carrying it has rendered. */
export function StorefrontEvent({
  name,
  context,
}: {
  name: StorefrontEventName
  context: StorefrontEventContext
}) {
  const key = JSON.stringify(context)
  useEffect(() => {
    emitStorefrontEvent(name, JSON.parse(key) as StorefrontEventContext)
  }, [key, name])
  return null
}
