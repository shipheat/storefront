/**
 * report.ts — what the checkout keeps of a CSP violation report (Phase 131,
 * design §11): the effective directive and the blocked origin, nothing else.
 * No path, no query, no document URL — a report can carry a shopper's email
 * in either.
 */

export const MAX_REPORT_BYTES = 32 * 1024
/** Reports per address per minute, held in memory. */
export const REPORTS_PER_MINUTE = 30

export interface KeptViolation {
  directive: string
  blocked: string
}

/** A URL's origin; a keyword (`inline`, `eval`) as it is; anything else ''. */
export function blockedOrigin(value: unknown): string {
  if (typeof value !== 'string' || !value) return ''
  if (/^[a-z-]+$/.test(value)) return value
  try {
    const url = new URL(value)
    return url.origin === 'null' ? url.protocol.replace(/:$/, '') : url.origin
  } catch {
    return ''
  }
}

const directiveOf = (value: unknown): string =>
  typeof value === 'string' && /^[a-z-]{1,40}$/.test(value) ? value : ''

/** The violations in a body, in either format: the legacy
 * `{"csp-report": {...}}` or the Reporting API's list. */
export function keptViolations(body: unknown): KeptViolation[] {
  const reports: Record<string, unknown>[] = []
  if (Array.isArray(body)) {
    for (const item of body.slice(0, 20)) {
      const entry = item as { type?: unknown; body?: unknown }
      if (
        entry?.type === 'csp-violation' &&
        entry.body &&
        typeof entry.body === 'object'
      ) {
        reports.push(entry.body as Record<string, unknown>)
      }
    }
  } else if (body && typeof body === 'object' && 'csp-report' in body) {
    const legacy = (body as Record<string, unknown>)['csp-report']
    if (legacy && typeof legacy === 'object')
      reports.push(legacy as Record<string, unknown>)
  }
  return reports.flatMap(report => {
    const directive = directiveOf(
      report.effectiveDirective ??
        report['effective-directive'] ??
        report['violated-directive']
    )
    const blocked = blockedOrigin(report.blockedURL ?? report['blocked-uri'])
    return directive ? [{ directive, blocked }] : []
  })
}

/** A per-address limit over a sliding minute. */
export function createLimiter(
  perMinute = REPORTS_PER_MINUTE,
  maxAddresses = 10_000
) {
  const seen = new Map<string, { at: number; count: number }>()
  return (address: string, now = Date.now()): boolean => {
    const entry = seen.get(address)
    if (!entry || now - entry.at >= 60_000) {
      if (seen.size >= maxAddresses) seen.clear()
      seen.set(address, { at: now, count: 1 })
      return true
    }
    entry.count += 1
    return entry.count <= perMinute
  }
}
