import type { CaseIneligibleCode, CaseStatusCode } from '@paakd/actions'
import type { AccountCaseListLabels, ProblemChooserLabels } from '@paakd/design'

import type { Problem } from './problem-chooser'

/**
 * case-labels.ts — the words of the chooser and the cases hub, from the
 * `returns` namespace (SF 8 task 5). Sync helpers, so not in a `'use server'`
 * module.
 */

type T = (_key: string) => string

/** `ProblemChooser`'s labels, and the words the app puts on each answer. */
export interface ProblemWords {
  chooser: ProblemChooserLabels
  problems: Record<Problem, { title: string; hint: string }>
  /** Why an order cannot take an answer. */
  reasons: Record<CaseIneligibleCode, string>
}

export function problemChooserLabels(t: T): ProblemWords {
  const problem = (key: string) => ({
    title: t(`problem.options.${key}.title`),
    hint: t(`problem.options.${key}.hint`),
  })
  return {
    chooser: {
      heading: t('problem.heading'),
      intro: t('problem.intro'),
      alternative: t('problem.alternative'),
      unavailable: t('problem.unavailable'),
    },
    problems: {
      changed_mind: problem('changed_mind'),
      wrong_size: problem('wrong_size'),
      not_arrived: problem('not_arrived'),
      damaged: problem('damaged'),
      wrong_item: problem('wrong_item'),
    },
    reasons: {
      not_paid: t('return.ineligible.not_paid'),
      not_fulfilled: t('return.ineligible.not_fulfilled'),
      cancelled: t('return.ineligible.cancelled'),
      outside_window: t('return.ineligible.outside_window'),
      already_open: t('return.ineligible.already_open'),
    },
  }
}

/** `AccountCaseList`'s labels, and each folded status in words. */
export interface CaseWords {
  list: AccountCaseListLabels
  status: Record<CaseStatusCode, string>
}

export function casesListLabels(t: T): CaseWords {
  return {
    list: {
      heading: t('cases.heading'),
      empty: t('cases.empty'),
      emptyHint: t('cases.emptyHint'),
      kind: {
        return: t('case.kind.return'),
        exchange: t('case.kind.exchange'),
        claim: t('case.kind.claim'),
        problem: t('case.kind.problem'),
      },
      order: t('case.order'),
      updated: t('cases.updated'),
    },
    status: {
      open: t('cases.status.open'),
      action_needed: t('cases.status.action_needed'),
      in_progress: t('cases.status.in_progress'),
      resolved: t('cases.status.resolved'),
      rejected: t('cases.status.rejected'),
      cancelled: t('cases.status.cancelled'),
      unknown: t('cases.status.unknown'),
    },
  }
}

/** A return's own statuses (`OrderReturn.status`), as `case.status.*` names them. */
const RETURN_STATUS_KEYS: Record<string, string> = {
  requested: 'requested',
  in_transit: 'inTransit',
  received: 'received',
  grading: 'grading',
  resolved_full: 'resolvedFull',
  resolved_partial: 'resolvedPartial',
  rejected: 'rejected',
  cancelled: 'cancelled',
}

/**
 * A return's status in words (SF 19 task 8), for a server page: the detail's
 * `statusLabels` lives in a client module. One it does not know, as sent.
 */
export function returnStatusWords(t: T, status: string): string {
  const key = RETURN_STATUS_KEYS[status]
  return key ? t(`case.status.${key}`) : status
}
