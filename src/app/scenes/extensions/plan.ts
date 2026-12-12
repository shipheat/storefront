import type { PixelCategory } from './consent'

/**
 * plan.ts — what the page hands the host (Phase 131): the pixels this
 * checkout may run, each with its sandbox URL, and the shop's facts for
 * `init()`. Serialisable: the server builds it, the client starts from it.
 */
export interface PixelPlanItem {
  id: string
  handle: string
  versionId: string
  category: PixelCategory
  runtime: 'worker' | 'frame'
  /** A template's version (`meta@1`), or '' for custom code. */
  template: string
  settings: Record<string, unknown>
  /** `https://<shop>.<sandbox-domain>/sandbox/<exv_…>`, with `?preview=`
   * for a previewed draft. */
  src: string
  /** The first-party cookies `browser.cookie` keeps for it (a template's). */
  cookies: string[]
  preview: boolean
}

export interface PixelPlan {
  pixels: PixelPlanItem[]
  shop: { currency: string; locale: string; region: string }
  /** Where the outcome counts go. */
  outcomesUrl: string
  /**
   * Development only: how long a frame may take to say hello. `next dev`
   * compiles and renders on one thread, so a sandbox document asked for
   * while it renders the next page can take seconds; a production build
   * keeps the design's 3 s (task 19, D20).
   */
  helloTimeoutMs?: number
}

/** The hello budget `next dev` gets (D20). */
export const DEVELOPMENT_HELLO_TIMEOUT_MS = 15_000
