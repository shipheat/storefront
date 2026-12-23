/**
 * Next.js 16 instrumentation hook — runs once per Node runtime at boot
 * (before server components / route handlers handle requests).
 *
 * Registers the global OpenTelemetry tracer provider for this process so:
 *   - `@paakd/api` client interceptors record CLIENT spans and inject W3C
 *     `traceparent` on outbound Connect RPCs, and
 *   - any server-side spans started within requests share the same trace.
 *
 * Booking access setup is mandatory before serving. Telemetry remains a
 * zero-config no-op when `OTEL_ENABLED !== "true"`.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // This is mandatory setup: Next awaits register before dispatching even a
    // direct action POST. Failure must prevent serving without the raw guard.
    const [{ registerStorefrontBookingAccess }, { accountBookings }] =
      await Promise.all([
        import('@paakd/actions/booking-access'),
        import('./src/app/lib/flags'),
      ])
    await registerStorefrontBookingAccess(() => accountBookings())
    // B577: next-translate's one global, one per request. Next runs every
    // request in its own `workAsyncStorage` context (the `.external` module
    // its runtime shares with this file); before this, two requests in two
    // languages on one worker could read each other's words. Should it fail,
    // the global stays the process's, as it was: a warning, never a boot
    // failure.
    try {
      const [{ workAsyncStorage }, { scopeTranslationsPerRequest }] =
        await Promise.all([
          import('next/dist/server/app-render/work-async-storage.external.js'),
          import('./src/app/lib/translation-scope'),
        ])
      scopeTranslationsPerRequest(workAsyncStorage)
    } catch (error) {
      // eslint-disable-next-line no-console -- a boot line in the kiosk's log
      console.warn(
        '[i18n] translations stay process-wide:',
        error instanceof Error ? error.name : 'unknown error'
      )
    }
    // B979: each provider sends the browser only the words its code reads,
    // from the list `scripts/browser-words.mjs` writes after the build. With
    // no list (development) or should it fail, every word is sent, as before.
    try {
      const [{ readFileSync }, { join }, { installBrowserWords }] =
        await Promise.all([
          import('fs'),
          import('path'),
          import('./src/app/lib/browser-words'),
        ])
      const list = join(process.cwd(), '.next', 'browser-words.json')
      if (
        !installBrowserWords(list, readFileSync) &&
        process.env.NODE_ENV === 'production'
      ) {
        // eslint-disable-next-line no-console -- a boot line in the kiosk's log
        console.warn('[i18n] no browser word list: the browser gets every word')
      }
    } catch (error) {
      // eslint-disable-next-line no-console -- a boot line in the kiosk's log
      console.warn(
        '[i18n] the browser gets every word:',
        error instanceof Error ? error.name : 'unknown error'
      )
    }
    const { initNodeOtel } = await import('@paakd/otel/node')
    initNodeOtel(process.env)
    // B499: load the configs the storefront reads before it serves. Next awaits
    // `register`, so no request waits for Vault on a fresh worker, and from
    // then on `@paakd/config` serves a config while it rebuilds it.
    // `warmConfigs` stops waiting after 15 s and never throws; the guard is
    // for the import. Inside this branch so the edge compile never sees it.
    try {
      // B551: first the app's `.env`, as the proxy loads it for every request.
      // On a kiosk it holds the shop's Vault credential, which the container's
      // own environment has empty: without it the configs that read Vault
      // never loaded here, and the rest were keyed apart from requests'.
      const { loadAppEnv } = await import('./src/app-env')
      loadAppEnv()
      const config = await import('@paakd/config')
      await config.warmConfigs({
        checkout: config.getCheckoutConfig,
        shared: config.getSharedConfig,
        addresses: config.getAddressesConfig,
      })
    } catch (error) {
      // eslint-disable-next-line no-console -- a boot line in the kiosk's log
      console.warn(
        '[config] could not load the configs at start-up:',
        error instanceof Error ? error.name : 'unknown error'
      )
    }
  }
}

import type { Instrumentation } from 'next'

/** Next invokes this only for unexpected server request failures. */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request
) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  try {
    const [{ routeLabel, startServerSpan }, { recordFrontendEvent }] =
      await Promise.all([import('@paakd/otel'), import('@paakd/otel/node')])
    const route = routeLabel(request.path)
    const candidate =
      error && typeof error === 'object'
        ? (error as { digest?: unknown }).digest
        : undefined
    const digest =
      typeof candidate === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(candidate)
        ? candidate
        : undefined
    const errorType =
      error instanceof Error && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(error.name)
        ? error.name
        : 'Error'
    const span = startServerSpan(
      'next.request.error',
      {},
      { 'paakd.route': route }
    )
    span.span.addEvent('next.error', {
      'error.type': errorType,
      ...(digest ? { 'next.digest': digest } : {}),
    })
    span.end()
    recordFrontendEvent(
      {
        version: 1,
        events: [
          {
            // Web Crypto, not `node:crypto`: webpack dev also compiles this
            // file for a target without the `node:` scheme (SF 16 task 1).
            eventId: globalThis.crypto.randomUUID(),
            kind: 'exception',
            service: 'paakd-checkout-web',
            release: process.env.BUILD_VERSION || 'dev',
            route,
            timestamp: Date.now(),
            errorType,
          },
        ],
      },
      { service: 'paakd-checkout-web' }
    )
  } catch {
    // Telemetry must not change Next's error handling.
  }
}
