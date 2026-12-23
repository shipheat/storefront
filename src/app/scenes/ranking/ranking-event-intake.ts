import { parseRankingEvents, type RankingEventBatch } from './ranking-events'

// A full canonical 100-product impression and its click fit in four KiB.
const MAX_BODY_BYTES = 4096

function response(status: number): Response {
  return new Response(null, {
    status,
    headers: { 'cache-control': 'no-store' },
  })
}

function sameOrigin(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site')
  return site === null
    ? request.headers.get('origin') === new URL(request.url).origin
    : site === 'same-origin'
}

async function bodyOf(request: Request): Promise<unknown> {
  const reader = request.body?.getReader()
  if (!reader) return
  try {
    let bytes = 0
    let body = ''
    const decoder = new TextDecoder('utf-8', { fatal: true })
    while (true) {
      const next = await reader.read()
      if (next.done) return JSON.parse(body + decoder.decode()) as unknown
      bytes += next.value.length
      if (bytes > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {})
        return
      }
      body += decoder.decode(next.value, { stream: true })
    }
  } catch {
    return
  } finally {
    reader.releaseLock()
  }
}

interface IntakeOptions {
  consent: (_request: Request) => boolean | Promise<boolean>
  record: (_events: RankingEventBatch) => void | Promise<void>
}

/** Bind to the first-party durable sink; it owns shop scope and idempotency. */
export function createRankingEventIntake(options: IntakeOptions) {
  return async function post(request: Request): Promise<Response> {
    if (!sameOrigin(request)) return response(204)
    try {
      if (!(await options.consent(request))) return response(204)
      const events = parseRankingEvents(await bodyOf(request))
      if (!events) return response(400)
      if (await options.consent(request)) await options.record(events)
    } catch {
      // A refused or delayed beacon never holds up a storefront navigation.
    }
    return response(204)
  }
}
