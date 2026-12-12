import { routeLabel } from '@paakd/otel'
import { initBrowserOtel, reportBrowserEvent } from '@paakd/otel/browser'

const enabled = process.env.NEXT_PUBLIC_OTEL_ENABLED === 'true'
try {
  initBrowserOtel({
    enabled,
    service: 'paakd-checkout-web',
    release: process.env.NEXT_PUBLIC_BUILD_VERSION || 'dev',
    endpoint: '/__otel/events',
  })
} catch {
  // Browser telemetry cannot block hydration.
}

export function onRouterTransitionStart(
  url: string,
  _navigationType: string
): void {
  if (!enabled) return
  try {
    const path = new globalThis.URL(url, window.location.origin).pathname
    if (path === '/__otel/events') return
    reportBrowserEvent({ kind: 'flow', route: routeLabel(path), outcome: 'ok' })
  } catch {
    // Navigation must proceed even if telemetry fails.
  }
}
