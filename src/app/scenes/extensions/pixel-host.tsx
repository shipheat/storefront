'use client'

import { useEffect, useRef } from 'react'

import { lastConsent, onConsent } from '../legal/consent-store'
import { onCheckoutEvent, onStorefrontEvent } from './events'
import type { PixelPlan } from './plan'

/**
 * pixel-host.tsx — mounts the pixel host on the checkout and confirmation
 * pages (Phase 131, design §12). Renders nothing. The host's code is a
 * dynamic import fetched after `load` and idle (2 s at most), so a checkout
 * with no live pixel ships none of it and a checkout with some waits for
 * nothing. Any failure ends every pixel on the page, never the checkout.
 */

const COOKIE_DAY_SECONDS = 86_400

function readCookie(name: string): string | null {
  for (const part of document.cookie.split(';')) {
    const at = part.indexOf('=')
    if (at > 0 && part.slice(0, at).trim() === name) {
      return decodeURIComponent(part.slice(at + 1).trim())
    }
  }
  return null
}

function writeCookie(name: string, value: string, days: number): void {
  document.cookie =
    `${name}=${encodeURIComponent(value)}; max-age=${days * COOKIE_DAY_SECONDS}; ` +
    'path=/; SameSite=Lax; Secure'
}

function cookieNames(): string[] {
  return document.cookie
    .split(';')
    .map(part => {
      const at = part.indexOf('=')
      return (at < 0 ? part : part.slice(0, at)).trim()
    })
    .filter(Boolean)
}

function removeCookie(name: string): void {
  document.cookie = `${name}=; max-age=0; path=/; SameSite=Lax; Secure`
}

function afterLoadAndIdle(run: () => void): () => void {
  let cancelled = false
  let idle: number | undefined
  const go = () => {
    if (cancelled) return
    const request = window.requestIdleCallback
    if (request) idle = request(() => !cancelled && run(), { timeout: 2_000 })
    else idle = window.setTimeout(() => !cancelled && run(), 0)
  }
  if (document.readyState === 'complete') go()
  else window.addEventListener('load', go, { once: true })
  return () => {
    cancelled = true
    window.removeEventListener('load', go)
    if (idle !== undefined) {
      window.cancelIdleCallback?.(idle)
      window.clearTimeout(idle)
    }
  }
}

/**
 * The plan as a value. Every server action the checkout runs refreshes the
 * page and hands down a new plan object with the same pixels; keyed on the
 * object, the host restarted on each step, re-made every frame and replayed
 * `checkout_started` to the vendors again (task 19). Keyed on its content it
 * starts once, and again only when the pixels really change.
 *
 * Not on the shop's facts (B722): the region is the cart's country, which
 * the cart gains at Delivery, and a restart then replayed `checkout_started`
 * and `contact_submitted` a second time. A pixel's `init()` keeps the facts
 * of when it started.
 */
export const planKey = (plan: PixelPlan): string =>
  JSON.stringify({ ...plan, shop: undefined })

export function PixelHost({
  plan,
  scope = 'checkout',
}: {
  plan: PixelPlan
  scope?: 'checkout' | 'storefront'
}) {
  const key = planKey(plan)
  const shop = useRef(plan.shop)
  useEffect(() => {
    shop.current = plan.shop
  })
  useEffect(() => {
    const plan = {
      ...(JSON.parse(key) as Omit<PixelPlan, 'shop'>),
      shop: shop.current,
    }
    if (plan.pixels.length === 0) return
    let stop: (() => void) | undefined
    let ended = false
    const cancel = afterLoadAndIdle(() => {
      void import('./host')
        .then(({ startHost }) => {
          if (ended) return
          const host = startHost(plan, {
            document,
            addMessageListener: fn => {
              window.addEventListener('message', fn)
              return () => window.removeEventListener('message', fn)
            },
            setTimeout: (fn, ms) => window.setTimeout(fn, ms),
            clearTimeout: handle =>
              window.clearTimeout(handle as number | undefined),
            createChannel: () => new MessageChannel(),
            consent: { last: lastConsent, on: onConsent },
            onEvent:
              scope === 'storefront' ? onStorefrontEvent : onCheckoutEvent,
            cookies: {
              get: readCookie,
              set: writeCookie,
              names: cookieNames,
              remove: removeCookie,
            },
            ...(navigator.sendBeacon
              ? {
                  sendBeacon: (url: string, body: string) =>
                    navigator.sendBeacon(
                      url,
                      new Blob([body], { type: 'application/json' })
                    ),
                }
              : {}),
            addPageHideListener: fn => {
              window.addEventListener('pagehide', fn)
              return () => window.removeEventListener('pagehide', fn)
            },
          })
          stop = () => host.stop()
        })
        .catch(() => undefined)
    })
    return () => {
      ended = true
      cancel()
      try {
        stop?.()
      } catch {
        // Fails open.
      }
    }
  }, [key, scope])
  return null
}
