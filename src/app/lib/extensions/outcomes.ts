import {
  OUTCOME_NAMES,
  type OutcomeName,
  type OutcomeReport,
} from '@paakd/actions/extensions'

/** The outcome beacon's body (Phase 131, design §16). */

/** At most this many bytes of body. */
export const MAX_BODY_BYTES = 8 * 1024
export const MAX_OUTCOMES = 50

const VERSION_ID = /^exv_[0-7][0-9a-hjkmnp-tv-z]{25}$/

/** The body's outcomes, or null when it is not one this route takes. */
export function parseOutcomes(body: unknown): OutcomeReport[] | null {
  const outcomes = (body as { outcomes?: unknown } | null)?.outcomes
  if (!Array.isArray(outcomes) || outcomes.length === 0) return null
  if (outcomes.length > MAX_OUTCOMES) return null
  const parsed: OutcomeReport[] = []
  for (const item of outcomes) {
    const { versionId, outcome, count } = (item ?? {}) as Record<
      string,
      unknown
    >
    if (typeof versionId !== 'string' || !VERSION_ID.test(versionId))
      return null
    if (!OUTCOME_NAMES.includes(outcome as OutcomeName)) return null
    if (
      !Number.isInteger(count) ||
      (count as number) < 1 ||
      (count as number) > 100
    ) {
      return null
    }
    parsed.push({
      versionId,
      outcome: outcome as OutcomeName,
      count: count as number,
    })
  }
  return parsed
}
