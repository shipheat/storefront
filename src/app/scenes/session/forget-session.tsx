'use client'

import { forgetSession } from '@paakd/actions'
import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { useStorefrontStoreApi } from '../store/use-storefront-store'

/**
 * Forgets a session nothing can refresh — a sealed cookie that no longer
 * unseals (B203) — and re-reads the page for a visitor. Not a refresher: it
 * never presents the refresh token, so it is safe beside `SessionRefresh`.
 *
 * If the cookies could not be cleared the page is NOT re-read: the proxy would
 * send the same navigation straight back here.
 */
export function ForgetSession(): null {
  const router = useRouter()
  const api = useStorefrontStoreApi()
  const asked = useRef(false)

  useEffect(() => {
    if (asked.current) return
    asked.current = true
    void forgetSession().then(result => {
      if (!result.ok) return
      api.getState().clearSession()
      router.refresh()
    })
  }, [api, router])

  return null
}
