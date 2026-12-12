'use client'

import { HumanCheckField, type HumanCheckState } from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import Script from 'next/script'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

/**
 * human-check.tsx — the storefront's half of the human check (SF 12 task 3).
 *
 * The backend decides which calls need a Turnstile token and verifies it
 * (Phase 98); this hook only owns the widget, its script and the token it
 * produced. An `always` form (register, reset request) shows the widget up
 * front. An `after_failures` form (login, order lookup, balance) loads nothing
 * until the backend answers `human_check_required`; then `challenge()` shows
 * the widget and resolves with its token so the form can retry once.
 *
 * A token is good for one verification: a form calls `spent()` after every
 * call that carried one, and `refused()` when the backend did not accept it.
 */

/** The options `turnstile.render` takes that this hook uses. */
export interface TurnstileOptions {
  sitekey: string
  language?: string
  callback: (_token: string) => void
  'error-callback': () => void
  'expired-callback': () => void
}

/** Cloudflare's `window.turnstile`, once its script has loaded. */
export interface TurnstileApi {
  render: (
    _container: HTMLElement,
    _options: TurnstileOptions
  ) => string | undefined
  reset: (_widgetId?: string) => void
  remove: (_widgetId?: string) => void
}

export type HumanCheckPolicy = 'always' | 'after_failures'

export interface HumanCheckController {
  /** Whether the shop has a site key; without one nothing is ever shown. */
  enabled: boolean
  state: HumanCheckState
  /** The widget's current token, `''` when there is none. */
  token: () => string
  /**
   * The backend asked for a token: show the widget and resolve with the
   * next token it produces (at once if one is waiting). `''` for a shop
   * without a key, so a form never hangs on a widget that cannot appear.
   */
  challenge: () => Promise<string>
  /** A call carried the token; ask the widget for a fresh one. */
  spent: () => void
  /** The backend did not accept the token that was sent. */
  refused: () => void
  /** The field to render in the form. `null` while there is nothing to show. */
  field: ReactNode
}

const SCRIPT =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export function useHumanCheck({
  siteKey,
  policy,
  lang,
  api,
}: {
  siteKey: string
  policy: HumanCheckPolicy
  lang: string
  /** Injected in specs; the page loads Cloudflare's script. */
  api?: TurnstileApi
}): HumanCheckController {
  const { t } = createTranslation('common')
  const enabled = siteKey.trim() !== ''
  const [challenged, setChallenged] = useState(false)
  const active = enabled && (policy === 'always' || challenged)
  const [state, setState] = useState<HumanCheckState>('idle')
  const [scriptReady, setScriptReady] = useState(false)
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const widgetId = useRef<string | undefined>(undefined)
  const token = useRef('')
  const waiting = useRef<Array<(_value: string) => void>>([])

  const turnstile = useCallback(
    (): TurnstileApi | undefined =>
      api ??
      (typeof window === 'undefined'
        ? undefined
        : (window as typeof window & { turnstile?: TurnstileApi }).turnstile),
    [api]
  )

  // The field is `required` the moment it becomes active.
  const shown: HumanCheckState = active && state === 'idle' ? 'required' : state

  // Each form container owns its widget; signup replaces the details form.
  useEffect(() => {
    const widget = turnstile()
    if (!active || !widget || !container) return
    let removed = false
    token.current = ''
    setState('required')
    const id = widget.render(container, {
      sitekey: siteKey.trim(),
      language: lang.toLowerCase(),
      callback: value => {
        if (removed) return
        token.current = value
        setState('passed')
        const resolve = waiting.current
        waiting.current = []
        resolve.forEach(done => done(value))
      },
      'error-callback': () => {
        if (removed) return
        token.current = ''
        setState('failed')
      },
      'expired-callback': () => {
        if (removed) return
        token.current = ''
        setState('required')
      },
    })
    widgetId.current = id
    return () => {
      removed = true
      token.current = ''
      widgetId.current = undefined
      if (id !== undefined) widget.remove(id)
    }
  }, [active, container, scriptReady, siteKey, lang, turnstile])

  const reset = useCallback(() => {
    token.current = ''
    if (widgetId.current !== undefined) turnstile()?.reset(widgetId.current)
  }, [turnstile])

  const challenge = useCallback((): Promise<string> => {
    if (!enabled) return Promise.resolve('')
    if (token.current) return Promise.resolve(token.current)
    setChallenged(true)
    return new Promise<string>(resolve => {
      waiting.current.push(resolve)
    })
  }, [enabled])

  const spent = useCallback(() => {
    if (!enabled) return
    reset()
    setState('required')
  }, [enabled, reset])

  const refused = useCallback(() => {
    if (!enabled) return
    token.current = ''
    setState('failed')
  }, [enabled])

  const retry = useCallback(() => {
    reset()
    setState('required')
  }, [reset])

  const field = active ? (
    <>
      <HumanCheckField
        state={shown}
        onRetry={retry}
        labels={{
          legend: t('humanCheck.legend'),
          hint: t('humanCheck.hint'),
          verifying: t('humanCheck.verifying'),
          passed: t('humanCheck.passed'),
          failed: t('humanCheck.failed'),
          retry: t('humanCheck.retry'),
        }}
      >
        <div ref={setContainer} data-testid="human-check-widget" />
      </HumanCheckField>
      {api || process?.env?.VITEST ? null : (
        <Script
          src={SCRIPT}
          strategy="afterInteractive"
          crossOrigin="anonymous"
          onReady={() => setScriptReady(true)}
        />
      )}
    </>
  ) : null

  return {
    enabled,
    state: shown,
    token: () => token.current,
    challenge,
    spent,
    refused,
    field,
  }
}

/**
 * One protected call under an `after_failures` policy: carry a waiting token
 * if there is one; when the backend asks (`asked`), show the widget, wait for
 * its token and call again — once. A second ask marks the token refused and
 * is handed back, so a form never loops.
 */
export async function withHumanCheck<R>(
  check: Pick<
    HumanCheckController,
    'token' | 'challenge' | 'spent' | 'refused'
  >,
  call: (_humanToken: string | undefined) => Promise<R>,
  asked: (_result: R) => boolean
): Promise<{ result: R; refused: boolean }> {
  const carried = check.token() || undefined
  let result = await call(carried)
  // A token is good for one verification.
  if (carried) check.spent()
  if (!asked(result)) return { result, refused: false }

  result = await call((await check.challenge()) || undefined)
  check.spent()
  if (!asked(result)) return { result, refused: false }
  check.refused()
  return { result, refused: true }
}
