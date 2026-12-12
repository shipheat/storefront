'use client'

import { forgetSession } from '@app/lib/standalone-session'
import { SESSION_EXPIRY_COOKIE, sessionHintIsStale } from '@paakd/core'
import { checkToken } from '@app/lib/standalone-session'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import {
  useStorefrontStore,
  useStorefrontStoreApi,
} from '../store/use-storefront-store'

const REFRESH_BEFORE_EXPIRY_MS = 3 * 60_000

/** One name for every tab of this origin: the lock is what makes them one. */
export const SESSION_REFRESH_LOCK = 'paakd-session-refresh'

/** `setTimeout` takes a 32-bit delay; a longer one fires at once. */
const MAX_TIMER_MS = 2 ** 31 - 1

/** The plain expiry hint written beside the sealed session (B203). */
function expiryHint(): string | undefined {
  const prefix = `${SESSION_EXPIRY_COOKIE}=`
  return document.cookie
    .split('; ')
    .find(one => one.startsWith(prefix))
    ?.slice(prefix.length)
}

/** Runs `work` alone among this origin's tabs, where the browser can. */
async function alone(work: () => Promise<void>): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    await navigator.locks.request(SESSION_REFRESH_LOCK, work)
    return
  }
  await work()
}

/**
 * Refreshes the customer's access token before it expires (SF 4).
 *
 * `SWRProvider` did this from the root layout, but it learned the expiry in a
 * layout effect, so its refresh effect ran once before and once after — two
 * `RefreshToken` calls per signed-in page. The expiry now arrives with the
 * store's seed, so the check runs once, and only asks when it is due.
 *
 * B203 — the API refuses an expired token, and this is the ONLY place the
 * storefront refreshes: refresh tokens rotate, and one presented twice revokes
 * every session the customer holds (B24). Mount it once (the locale layout
 * does); the restore page relies on that one and mounts none.
 *
 * - **Due** three minutes before the expiry — on a timer, so a tab left open
 *   refreshes without a navigation, and again whenever the tab becomes visible
 *   or focused, because a laptop that slept through the timer wakes up late.
 * - **Also due when the expiry HINT is missing or past.** The proxy sends a
 *   navigation to the restore page on that hint; acting on the same signal is
 *   what gets the shopper off it again — a session older than the hint has
 *   none, however long its token has left. Once per mount: if the cookies did
 *   not take, asking again presents the same token.
 * - **Alone.** Every tab comes due at the same moment, holding the same refresh
 *   token. They queue on one lock, and each re-reads the hint once it is in: a
 *   hint newer than the expiry this tab knew means another tab already
 *   refreshed, and this one adopts it without asking.
 * - **A refresh that is refused forgets the session** (locally — never through
 *   `Logout`) and re-reads the page for a visitor. Leaving the sealed cookie
 *   would put every later navigation on the restore page for good.
 */
export function SessionRefresh(): null {
  const router = useRouter()
  const { lang } = useParams<{ lang: string }>()
  const api = useStorefrontStoreApi()
  const expiry = useStorefrontStore(s => s.sessionTokenExpTime)
  const askedForTheHint = useRef(false)
  const running = useRef(false)

  useEffect(() => {
    if (!expiry) return
    const knownExpiry = expiry.getTime()
    let timer: ReturnType<typeof setTimeout> | undefined
    let unmounted = false

    const dueAt = (expiresAt: number) => expiresAt - REFRESH_BEFORE_EXPIRY_MS

    const isDue = () => {
      if (Date.now() >= dueAt(knownExpiry)) return true
      if (askedForTheHint.current) return false
      if (!sessionHintIsStale(expiryHint(), Date.now())) return false
      askedForTheHint.current = true
      return true
    }

    const refresh = async () => {
      // Another tab may have refreshed while this one waited for the lock.
      const hint = expiryHint()
      const hinted = sessionHintIsStale(hint, Date.now()) ? 0 : Number(hint)
      if (hinted > knownExpiry && Date.now() < dueAt(hinted)) {
        api.getState().setSessionTokenExpTime(new Date(hinted))
        router.refresh()
        return
      }
      try {
        const next = await checkToken(lang)
        api
          .getState()
          .setSessionTokenExpTime(new Date(next.accessToken.expiresAt))
      } catch {
        await forgetSession()
        api.getState().clearSession()
      }
      router.refresh()
    }

    const schedule = () => {
      const wait = Math.max(0, dueAt(knownExpiry) - Date.now())
      timer = setTimeout(check, Math.min(wait, MAX_TIMER_MS))
    }

    function check() {
      if (unmounted) return
      // Not due — or a refresh is in flight: its new expiry re-runs this
      // effect BEFORE it settles, and returning here without a timer would
      // leave the next expiry with nobody watching it.
      if (running.current || !isDue()) {
        clearTimeout(timer)
        schedule()
        return
      }
      running.current = true
      void alone(refresh).finally(() => {
        running.current = false
      })
    }

    const onWake = () => {
      if (document.visibilityState === 'visible') check()
    }

    check()
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('focus', onWake)
    return () => {
      unmounted = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('focus', onWake)
    }
  }, [api, expiry, router])

  return null
}
