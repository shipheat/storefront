'use client'

import { useLayoutEffect } from 'react'
import { useStorefrontStoreApi } from '../store/use-storefront-store'

/**
 * Tells the layout's header which nav world this page belongs to (SF 4). The
 * header is rendered by the locale layout, so a page can no longer pass
 * `activeId` to it; it names the world here instead, and clears it on leaving.
 */
export function HeaderActive({ id }: { id: string | undefined }) {
  const api = useStorefrontStoreApi()
  useLayoutEffect(() => {
    api.getState().setActiveNav(id)
    return () => api.getState().setActiveNav(undefined)
  }, [api, id])
  return null
}
