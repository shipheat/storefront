'use client'

/**
 * code-human-check.tsx — B856 (owner, 2026-11-30: "Yes, after 3 wrong codes";
 * "New slot under the code field"). After three wrong discount codes, gift
 * cards or saved vouchers the backend asks for a human-check token before it
 * tries the next one. The page reads the shop's Turnstile site key once and
 * provides it here; each code field uses `useCodeHumanCheck` and renders its
 * `field` in the design system's slot right under the field.
 */

import * as React from 'react'
import {
  type HumanCheckController,
  useHumanCheck,
  withHumanCheck,
} from './human-check'

const SiteKey = React.createContext('')

/** Gives every code field below it the shop's site key ('' = no widget). */
export function CodeHumanCheckProvider({
  siteKey,
  children,
}: {
  siteKey: string
  children: React.ReactNode
}) {
  return <SiteKey.Provider value={siteKey}>{children}</SiteKey.Provider>
}

/** One code field's human check: asked for only after wrong codes. */
export function useCodeHumanCheck(lang: string): HumanCheckController {
  return useHumanCheck({
    siteKey: React.useContext(SiteKey),
    policy: 'after_failures',
    lang,
  })
}

/** The refusal reason the code actions give when a token is needed. */
export const isCodeHumanCheck = (answer: {
  ok: boolean
  reason?: string
}): boolean =>
  !answer.ok &&
  (answer.reason === 'human_check_required' ||
    answer.reason === 'human-check-required')

/**
 * Calls `apply` with the widget's token when there is one; when the backend
 * asks for one, shows the widget and tries once more with its token.
 */
export async function applyWithCodeHumanCheck<
  R extends { ok: boolean; reason?: string },
>(
  check: HumanCheckController,
  apply: (_humanToken: string | undefined) => Promise<R>
): Promise<R> {
  const { result } = await withHumanCheck(check, apply, isCodeHumanCheck)
  return result
}
