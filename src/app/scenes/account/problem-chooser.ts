import type {
  CaseIneligibleCode,
  ClaimTypeCode,
  OrderCaseEligibilityView,
} from '@paakd/actions'
import type { ProblemOption as ProblemChoice } from '@paakd/design'

import type { ProblemWords } from './case-labels'

/**
 * problem-chooser.ts — "Problem with this order?" as one table (SF 8 task 5).
 *
 * A shopper says what happened; the table says which flow answers it and what
 * to preselect there, so nobody has to know the difference between a return,
 * an exchange and a claim before they start. Not a `'use server'` module: a
 * constant and sync helpers (`apps/checkout/AGENTS.md`).
 *
 * The preset travels in the URL (`?type=defective`), so a deep link works and
 * the back button returns to the chooser.
 */

export const PROBLEMS = [
  'changed_mind',
  'wrong_size',
  'not_arrived',
  'damaged',
  'wrong_item',
] as const

export type Problem = (typeof PROBLEMS)[number]

export type CaseFlow = 'return' | 'exchange' | 'claim'

export interface ProblemRoute {
  flow: CaseFlow
  /** The claim type to preselect. */
  claimType?: ClaimTypeCode
  /** A second way out, offered beside the first ("or return it"). */
  alternative?: CaseFlow
}

const TABLE: Record<Problem, ProblemRoute> = {
  changed_mind: { flow: 'return' },
  // A different size is what an exchange is for; sending it back is the other
  // honest answer, so both are offered.
  wrong_size: { flow: 'exchange', alternative: 'return' },
  not_arrived: { flow: 'claim', claimType: 'not_received' },
  damaged: { flow: 'claim', claimType: 'defective' },
  wrong_item: { flow: 'claim', claimType: 'wrong_item' },
}

export function problemRoute(problem: Problem): ProblemRoute {
  return TABLE[problem]
}

/** The flow's route under an order's base path, with its preset. */
export function flowHref(
  base: string,
  flow: CaseFlow,
  route: ProblemRoute = { flow }
): string {
  if (flow === 'claim' && route.claimType) {
    return `${base}/claim?type=${route.claimType}`
  }
  return `${base}/${flow}`
}

export interface ProblemOption {
  problem: Problem
  href?: string
  /** Why this cannot be done on this order, when it cannot. */
  unavailable?: CaseIneligibleCode
  alternativeHref?: string
}

/**
 * Every problem with where it leads on this order, or why it cannot. The
 * server's eligibility answer decides; nothing is offered it would refuse.
 * `flows` limits the flows at all (a guest has no exchange).
 */
export function problemOptions(
  base: string,
  eligibility: Pick<OrderCaseEligibilityView, 'return' | 'claim' | 'exchange'>,
  flows: readonly CaseFlow[] = ['return', 'exchange', 'claim']
): ProblemOption[] {
  const open = (flow: CaseFlow) =>
    flows.includes(flow) && eligibility[flow].eligible
  return PROBLEMS.flatMap((problem): ProblemOption[] => {
    const route = TABLE[problem]
    const alternative =
      route.alternative && open(route.alternative)
        ? flowHref(base, route.alternative)
        : undefined
    if (!flows.includes(route.flow) && !alternative) return []
    if (open(route.flow)) {
      return [
        {
          problem,
          href: flowHref(base, route.flow, route),
          ...(alternative ? { alternativeHref: alternative } : {}),
        },
      ]
    }
    if (alternative) return [{ problem, href: alternative }]
    return [
      {
        problem,
        unavailable: eligibility[route.flow].reason ?? 'not_fulfilled',
      },
    ]
  })
}

/**
 * The answers as the design system's `ProblemChooser` draws them (SF 16 task
 * 9): each with its words, and a closed one with the reason in words.
 */
export function toProblemChoices(
  options: ProblemOption[],
  words: Pick<ProblemWords, 'problems' | 'reasons'>
): ProblemChoice[] {
  return options.map(option => ({
    id: option.problem,
    title: words.problems[option.problem].title,
    description: words.problems[option.problem].hint,
    ...(option.href ? { href: option.href } : {}),
    ...(option.unavailable
      ? { unavailableReason: words.reasons[option.unavailable] }
      : {}),
    ...(option.alternativeHref
      ? { alternativeHref: option.alternativeHref }
      : {}),
  }))
}

const CLAIM_TYPES: readonly string[] = [
  'not_received',
  'defective',
  'wrong_item',
]

/** The claim type a `?type=` asks for, or nothing for anything else. */
export function presetClaimType(
  value: string | string[] | undefined
): ClaimTypeCode | undefined {
  const one = Array.isArray(value) ? value[0] : value
  return one && CLAIM_TYPES.includes(one) ? (one as ClaimTypeCode) : undefined
}
