import type {
  FinderAnswerInput,
  FinderStepView,
  FinderView,
} from '@paakd/actions'
import type {
  FinderModel,
  FinderStep,
  FinderTurnModel,
  ListingQuery,
  ProductTileModel,
} from '@paakd/design'

/**
 * finder-state.ts — a guided finder's state in the URL, and its end state
 * (SF Phase 9, task 06). Pure: the category loader and the client share it.
 *
 * The answers live in `?finder=<step>:<v1>|<v2>,<step>:` — in order, a step
 * answered with nothing having been skipped by the shopper. They are keyed by
 * the step `FinderStep` answered with (the RPC takes step ids; DEVIATIONS).
 *
 * The end state is the category listing with the answers as its own filters
 * (`finderQuery`): a categories answer is `f[categories]`, tags `f[tags]`, a
 * rating floor `f[rating]` (its lowest star count), a price range `price` in
 * minor units — exactly the fields Phase 96 applies them as, so the listing
 * asks the index the finder's own query (`browseInput`).
 */

/** The URL parameter the answers live in. */
export const FINDER_PARAM = 'finder'

const escape = (value: string) => encodeURIComponent(value)
const unescape = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** `?finder=` → the answers, in order; anything malformed is dropped. */
export function parseFinderAnswers(
  raw: string | string[] | undefined
): FinderAnswerInput[] {
  const text = Array.isArray(raw) ? raw[0] : raw
  if (!text) return []
  const out: FinderAnswerInput[] = []
  for (const part of text.split(',')) {
    const colon = part.indexOf(':')
    if (colon <= 0) continue
    const stepId = unescape(part.slice(0, colon))
    const values = part
      .slice(colon + 1)
      .split('|')
      .map(unescape)
      .filter(value => value !== '')
    if (out.some(answer => answer.stepId === stepId)) continue
    out.push({ stepId, values })
  }
  return out
}

/** The answers → `?finder=`'s value; '' for none. */
export function serializeFinderAnswers(
  answers: readonly FinderAnswerInput[]
): string {
  return answers
    .map(
      answer =>
        `${escape(answer.stepId)}:${answer.values.map(escape).join('|')}`
    )
    .join(',')
}

/** The finder's URL on `pathname`: its answers, and nothing of the listing. */
export function finderHref(
  pathname: string,
  answers: readonly FinderAnswerInput[]
): string {
  const value = serializeFinderAnswers(answers)
  return value
    ? `${pathname}?${FINDER_PARAM}=${encodeURIComponent(value)}`
    : pathname
}

/** The upper bound of an open-ended price range, in minor units. */
const NO_MAX = 99_999_999

/**
 * The listing query the answers stand for — the finder's end state. `steps`
 * are the questions the answers were given to (each carries its field).
 */
export function finderQuery(
  steps: readonly FinderStepView[],
  answers: readonly FinderAnswerInput[]
): ListingQuery {
  const query: ListingQuery = { filters: {} }
  for (const answer of answers) {
    const step = steps.find(one => one.id === answer.stepId)
    if (!step || answer.values.length === 0) continue
    switch (step.field) {
      case 'rating_floor': {
        const stars = answer.values.map(Number).filter(Number.isFinite)
        if (stars.length) query.filters.rating = [String(Math.min(...stars))]
        break
      }
      case 'price_min': {
        const range = step.options.find(one => one.value === answer.values[0])
        if (range) {
          query.price = [
            Math.round((range.min ?? 0) * 100),
            range.max === undefined ? NO_MAX : Math.round(range.max * 100),
          ]
        }
        break
      }
      default:
        query.filters[step.field] = [...answer.values]
    }
  }
  return query
}

/** What the category loader hands the finder: the path walked so far. */
export interface FinderData {
  categoryId: string
  answers: FinderAnswerInput[]
  /**
   * `FinderStep`'s answer for each prefix of the answers: `views[i]` is what
   * was asked after `i` answers; the last is the current question or the end.
   */
  views: FinderView[]
}

/** The steps asked along the path, in order — the block's `steps`. */
export const stepsOf = (views: readonly FinderView[]): FinderStepView[] =>
  views.flatMap(view => (view.step ? [view.step] : []))

/** A `FinderStep` question as the design package draws it. */
export const toFinderStep = (step: FinderStepView): FinderStep => ({
  id: step.id,
  title: step.question,
  ...(step.help ? { help: step.help } : {}),
  kind: step.multiple ? ('multiple' as const) : ('single' as const),
  skippable: step.skippable,
  options: step.options.map(option => ({
    id: option.value,
    label: option.label,
    ...(option.description ? { description: option.description } : {}),
    count: option.count,
  })),
})

/** How many matches a `guided-finder` section shows at its end (DS 27). */
export const FINDER_MATCHES = 6

/** One `FinderStep` answer as a section's turn (DS 27); `results` at the end. */
export function finderTurnOf(
  view: FinderView,
  results?: ProductTileModel[]
): FinderTurnModel {
  return {
    finderId: view.finderId,
    done: view.done,
    position: view.position,
    remaining: view.remaining,
    matchCount: view.total,
    ...(view.step && !view.done ? { step: toFinderStep(view.step) } : {}),
    ...(view.done && results ? { results } : {}),
  }
}

/** The path as `GuidedFinder`'s model. */
export function finderModel(
  views: readonly FinderView[],
  answers: readonly FinderAnswerInput[]
): FinderModel | null {
  const steps = stepsOf(views)
  const last = views.at(-1)
  if (!last || steps.length === 0) return null
  return {
    steps: steps.map(toFinderStep),
    total: Math.max(
      steps.length,
      last.done ? last.position : last.position + last.remaining
    ),
    matchCount: last.total,
    answers: Object.fromEntries(
      answers.map(answer => [answer.stepId, answer.values])
    ),
  }
}
