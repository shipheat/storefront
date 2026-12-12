import type { ConsentEventDetail } from '@paakd/actions/cookie-consent'
import {
  API_VERSION,
  PORT_TYPE,
  dropRemote,
  holdRemote,
  isHelloMessage,
  openHostThread,
  type CheckoutEventV1,
  type HostApi,
  type HostThread,
  type InitPayload,
  type SubscribeName,
} from '@paakd/checkout-extension'

import { consentPayload, pixelAllowed } from './consent'
import type { PixelPlan, PixelPlanItem } from './plan'

/**
 * host.ts — the checkout's pixel host (Phase 131, design §3, §12, §13).
 *
 * Per pixel whose category the shopper accepted: a hidden
 * `sandbox="allow-scripts"` frame on the shop's sandbox origin; the shell's
 * hello accepted only from that frame's window with origin `null` within 3 s;
 * one MessagePort handed over; `init()` within 2 s more; the events of the
 * page, replayed then live. A second `load` is a navigation and ends the
 * pixel, as do a timeout, a withdrawal and the page leaving. Everything fails
 * open: a pixel's end is counted, never shown, and never the checkout's.
 *
 * Every browser touchpoint is in `HostDeps`, so the specs drive it whole.
 */

export const HELLO_TIMEOUT_MS = 3_000
export const INIT_TIMEOUT_MS = 2_000
/** The longest a pixel's cookie may live (design §3). */
export const MAX_COOKIE_DAYS = 390

export type OutcomeName =
  | 'loaded'
  | 'ready'
  | 'timeout'
  | 'error'
  | 'csp_refused'
  | 'navigated'
  | 'budget'

export interface HostDeps {
  document: Pick<Document, 'createElement' | 'body'>
  addMessageListener(fn: (event: MessageEvent) => void): () => void
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
  createChannel(): MessageChannel
  /** The banner's last answer and its changes (`consent-store.ts`). */
  consent: {
    last(): ConsentEventDetail | null
    on(fn: (detail: ConsentEventDetail) => void): () => void
  }
  /** The page's checkout events, replayed then live (`events.ts`). */
  onEvent(fn: (event: CheckoutEventV1) => void): () => void
  cookies: {
    get(name: string): string | null
    set(name: string, value: string, maxAgeDays: number): void
    /** The names of the page's cookies, to find a pixel's own. */
    names(): string[]
    remove(name: string): void
  }
  /** `navigator.sendBeacon`, when there is one. */
  sendBeacon?(url: string, body: string): boolean
  addPageHideListener(fn: () => void): () => void
}

interface Running {
  pixel: PixelPlanItem
  frame: HTMLIFrameElement
  loads: number
  thread?: HostThread
  helloTimer?: unknown
  initTimer?: unknown
  unsubscribes: Set<() => void>
}

export interface Host {
  /** Ends every pixel and sends the counts. */
  stop(): void
  /** For specs: which pixels have a frame. */
  running(): string[]
  /** For specs: the counts so far. */
  outcomes(): { versionId: string; outcome: OutcomeName; count: number }[]
}

const allowedCookie = (name: string, list: string[]) =>
  list.some(entry =>
    entry.endsWith('*') ? name.startsWith(entry.slice(0, -1)) : name === entry
  )

export function startHost(plan: PixelPlan, deps: HostDeps): Host {
  const running = new Map<string, Running>()
  const counts = new Map<string, number>()
  let consent = deps.consent.last()
  let stopped = false

  const count = (pixel: PixelPlanItem, outcome: OutcomeName) => {
    const key = `${pixel.versionId}|${outcome}`
    counts.set(key, Math.min(100, (counts.get(key) ?? 0) + 1))
  }

  const end = (id: string, outcome?: OutcomeName) => {
    const run = running.get(id)
    if (!run) return
    running.delete(id)
    if (outcome) count(run.pixel, outcome)
    try {
      deps.clearTimeout(run.helloTimer)
      deps.clearTimeout(run.initTimer)
      for (const unsubscribe of Array.from(run.unsubscribes)) unsubscribe()
      run.thread?.close()
      run.frame.remove()
    } catch {
      // Ending fails open too.
    }
  }

  const api = (run: Running): HostApi => ({
    init: async (): Promise<InitPayload> => {
      deps.clearTimeout(run.initTimer)
      count(run.pixel, 'ready')
      return {
        apiVersion: API_VERSION,
        extension: {
          id: run.pixel.id,
          handle: run.pixel.handle,
          versionId: run.pixel.versionId,
        },
        settings: { ...run.pixel.settings },
        shop: { ...plan.shop },
        consent: consentPayload(consent),
      }
    },
    subscribe: async (
      name: SubscribeName,
      fn: (event: CheckoutEventV1) => void
    ) => {
      holdRemote(fn)
      const unsubscribe = deps.onEvent(event => {
        if (name !== 'all' && event.name !== name) return
        // Posted, never awaited: a slow pixel holds up nothing.
        void Promise.resolve()
          .then(() => fn(event))
          .catch(() => undefined)
      })
      let done = false
      const release = () => {
        if (done) return
        done = true
        unsubscribe()
        dropRemote(fn)
        run.unsubscribes.delete(release)
      }
      run.unsubscribes.add(release)
      return async () => release()
    },
    cookieGet: async (name: string) => {
      if (!allowedCookie(name, run.pixel.cookies)) return null
      if (!pixelAllowed(run.pixel.category, consent)) return null
      return deps.cookies.get(name)
    },
    cookieSet: async (
      name: string,
      value: string,
      options?: { maxAgeDays?: number }
    ) => {
      if (!allowedCookie(name, run.pixel.cookies)) return false
      if (!pixelAllowed(run.pixel.category, consent)) return false
      const days = Math.max(
        1,
        Math.min(MAX_COOKIE_DAYS, Math.floor(options?.maxAgeDays ?? 30))
      )
      deps.cookies.set(name, String(value).slice(0, 512), days)
      return true
    },
    report: async outcome => {
      if (outcome === 'ready') return
      count(run.pixel, outcome === 'csp_refused' ? 'csp_refused' : 'error')
    },
  })

  const start = (pixel: PixelPlanItem) => {
    if (stopped || running.has(pixel.id)) return
    try {
      const frame = deps.document.createElement('iframe')
      frame.setAttribute('sandbox', 'allow-scripts')
      frame.setAttribute('src', pixel.src)
      frame.setAttribute('hidden', '')
      frame.setAttribute('aria-hidden', 'true')
      frame.setAttribute('tabindex', '-1')
      frame.setAttribute('title', '')
      frame.setAttribute('referrerpolicy', 'no-referrer')
      frame.setAttribute('allow', '')
      frame.dataset.paakdPixel = pixel.handle
      const run: Running = { pixel, frame, loads: 0, unsubscribes: new Set() }
      running.set(pixel.id, run)
      frame.addEventListener('load', () => {
        run.loads += 1
        // A second load is the frame navigating itself (design §3 step 6).
        if (run.loads > 1) end(pixel.id, 'navigated')
      })
      run.helloTimer = deps.setTimeout(
        () => end(pixel.id, 'timeout'),
        plan.helloTimeoutMs ?? HELLO_TIMEOUT_MS
      )
      deps.document.body.appendChild(frame)
    } catch {
      end(pixel.id, 'error')
    }
  }

  const onMessage = (event: MessageEvent) => {
    if (!isHelloMessage(event.data) || event.origin !== 'null') return
    for (const run of Array.from(running.values())) {
      if (run.thread || event.source !== run.frame.contentWindow) continue
      try {
        deps.clearTimeout(run.helloTimer)
        const channel = deps.createChannel()
        ;(event.source as Window).postMessage(
          { type: PORT_TYPE, v: API_VERSION },
          '*',
          [channel.port2]
        )
        run.thread = openHostThread(channel.port1, api(run))
        count(run.pixel, 'loaded')
        run.initTimer = deps.setTimeout(
          () => end(run.pixel.id, 'timeout'),
          INIT_TIMEOUT_MS
        )
      } catch {
        end(run.pixel.id, 'error')
      }
      return
    }
  }

  /**
   * A pixel's identifiers go with the consent they needed (design §5,
   * §21.1): its allow-listed cookies (`_ga`, `_ga_*`, `_fbp` …) are deleted
   * whenever its category is not accepted.
   */
  const forget = (pixel: PixelPlanItem) => {
    if (pixel.cookies.length === 0) return
    try {
      for (const name of deps.cookies.names()) {
        if (allowedCookie(name, pixel.cookies)) deps.cookies.remove(name)
      }
    } catch {
      // Fails open, as ending does.
    }
  }

  const reconcile = () => {
    for (const pixel of plan.pixels) {
      const allowed = pixelAllowed(pixel.category, consent)
      if (allowed && !running.has(pixel.id)) start(pixel)
      // A withdrawal removes the frame at once, and its cookies with it.
      if (!allowed && running.has(pixel.id)) end(pixel.id)
      if (!allowed) forget(pixel)
    }
  }

  const outcomes = () =>
    Array.from(counts.entries()).map(([key, value]) => {
      const [versionId, outcome] = key.split('|') as [string, OutcomeName]
      return { versionId, outcome, count: value }
    })

  let sent = false
  const sendOutcomes = () => {
    if (sent) return
    const batch = outcomes().slice(0, 50)
    if (batch.length === 0 || !deps.sendBeacon) return
    sent = true
    try {
      deps.sendBeacon(plan.outcomesUrl, JSON.stringify({ outcomes: batch }))
    } catch {
      // A lost count is not the shopper's problem.
    }
  }

  const unlisten = [
    deps.addMessageListener(onMessage),
    deps.consent.on(detail => {
      consent = detail
      reconcile()
    }),
    deps.addPageHideListener(sendOutcomes),
  ]
  reconcile()

  return {
    stop() {
      if (stopped) return
      stopped = true
      for (const id of Array.from(running.keys())) end(id)
      for (const off of unlisten) off()
      sendOutcomes()
    },
    running: () => Array.from(running.keys()),
    outcomes,
  }
}
