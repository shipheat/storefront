import { shopperAddressFrom } from '@paakd/actions'

import {
  MAX_REPORT_BYTES,
  createLimiter,
  keptViolations,
} from '@/lib/csp/report'

/**
 * POST /csp-report — the checkout's report-only CSP violations (Phase 131,
 * design §11). Keeps the effective directive and the blocked origin, logs one
 * structured line each, answers 204. At most 32 KiB, and a per-address limit
 * in memory.
 */
export const dynamic = 'force-dynamic'

const allow = createLimiter()

const answer = (status: number) =>
  new Response(null, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request): Promise<Response> {
  const address = shopperAddressFrom(request.headers) ?? 'unknown'
  if (!allow(address)) return answer(429)
  const length = Number(request.headers.get('content-length') ?? '0')
  if (length > MAX_REPORT_BYTES) return answer(413)
  const text = await request.text().catch(() => '')
  if (new TextEncoder().encode(text).length > MAX_REPORT_BYTES)
    return answer(413)
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return answer(204)
  }
  for (const violation of keptViolations(body)) {
    // eslint-disable-next-line no-console
    console.info(JSON.stringify({ event: 'csp.violation', ...violation }))
  }
  return answer(204)
}
