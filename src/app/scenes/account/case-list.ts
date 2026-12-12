import type { CaseRowView, CaseStatusCode } from '@paakd/actions'
import { jsonId } from '@paakd/actions/schema-id'
import type { CaseListItem, CaseStatusTone } from '@paakd/design'

import { returnStatusWords } from './case-labels'

/**
 * case-list.ts — the cases hub's rows for the design system's
 * `AccountCaseList` (SF 8 task 5, on DS 24 since SF 16 task 9): each return,
 * exchange and claim with its own page, its folded status in words, and the
 * tone its badge takes.
 */

/** The detail page of each kind of case, by the case's JSON id (B478). */
export function caseHref(lang: string, row: CaseRowView): string {
  const id = encodeURIComponent(jsonId(row.kind, row.id) ?? row.id)
  switch (row.kind) {
    case 'return':
      return `/${lang}/account/returns/${id}`
    case 'exchange':
      return `/${lang}/account/exchanges/${id}`
    case 'claim':
      return `/${lang}/account/claims/${id}`
  }
}

/** Waiting on the shopper stands out; a finished case steps back. */
export function caseTone(status: CaseStatusCode): CaseStatusTone {
  if (status === 'action_needed') return 'attention'
  if (status === 'resolved' || status === 'rejected' || status === 'cancelled')
    return 'closed'
  return 'neutral'
}

export function toCaseListItems(
  lang: string,
  rows: CaseRowView[],
  status: Record<CaseStatusCode, string>
): CaseListItem[] {
  return rows.map(row => ({
    id: row.id,
    kind: row.kind,
    orderNumber: row.orderNumber,
    status: status[row.status],
    statusTone: caseTone(row.status),
    updatedAt: row.updatedAt || row.createdAt,
    href: caseHref(lang, row),
  }))
}

/** A return that will not move again steps back, as a finished case does. */
const CLOSED_RETURN = new Set([
  'resolved_full',
  'resolved_partial',
  'rejected',
  'cancelled',
])

/**
 * One order's returns (SF 19 task 8) as `AccountCaseList` rows, each with its
 * status in words and its own page.
 */
export function toReturnListItems(
  lang: string,
  orderNumber: string,
  returns: {
    id: string
    status: string
    createdAt: string
    updatedAt: string
  }[],
  t: (_key: string) => string
): CaseListItem[] {
  return returns.map(entry => ({
    id: entry.id,
    kind: 'return',
    orderNumber,
    status: returnStatusWords(t, entry.status),
    statusTone: CLOSED_RETURN.has(entry.status) ? 'closed' : 'neutral',
    updatedAt: entry.updatedAt || entry.createdAt,
    href: `/${lang}/account/returns/${encodeURIComponent(entry.id)}`,
  }))
}
