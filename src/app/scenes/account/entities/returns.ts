import type {
  CaseOrder,
  CreateReturnInput,
  OrderCaseEligibilityView,
  ReturnView,
} from '@paakd/actions'
import type {
  CaseStatusModel,
  ReturnableLine,
  ReturnReasonOption,
  ReturnRequest,
} from '@paakd/design'
import {
  timelineFor,
  toReturnableLines,
  type TimelineLabels,
} from './exchange-claim'

/**
 * returns.ts — the storefront's half of a return request (SF 8 task 3).
 *
 * Pure and synchronous, so not a `'use server'` module (`apps/checkout/
 * AGENTS.md`). `CreateMyReturn` takes one free-text reason and one note for the
 * whole return, and the shop keeps no list of reasons (Phase 111); the
 * storefront offers its own, and `ReturnRequestFlow` asks per item, so the
 * items' reasons and notes are folded into the one request here.
 */

/** The reasons offered, in the order shown. The codes are what the server keeps. */
export const RETURN_REASON_IDS = [
  'changed_mind',
  'too_small',
  'too_large',
  'not_as_described',
  'arrived_late',
  'other',
] as const

export type ReturnReasonId = (typeof RETURN_REASON_IDS)[number]

/** A reason that means nothing to the shop without a sentence. */
const NEEDS_NOTE: ReadonlySet<ReturnReasonId> = new Set<ReturnReasonId>([
  'not_as_described',
  'other',
])

/** `CreateMyReturnRequest.note`'s limit. */
const NOTE_MAX = 500

export function returnReasonOptions(
  t: (_key: string) => string
): ReturnReasonOption[] {
  return RETURN_REASON_IDS.map(id => ({
    id,
    label: t(`return.reasons.${id}`),
    requiresNote: NEEDS_NOTE.has(id),
  }))
}

/**
 * The order's lines with what may still go back: the server's free units
 * (sent, and not in another case, inside the window). A line it did not
 * answer for offers nothing rather than a guess.
 */
export function returnableLinesFor(
  order: CaseOrder,
  eligibility: OrderCaseEligibilityView
): ReturnableLine[] {
  const free = new Map(
    eligibility.lines.map(line => [line.lineItemId, line.availableQuantity])
  )
  return toReturnableLines(order).map(line => ({
    ...line,
    returnableQuantity: Math.max(0, free.get(line.lineItemId) ?? 0),
  }))
}

/** The flow's request as `createReturn` takes it. */
export function toCreateReturnInput(
  order: CaseOrder,
  request: ReturnRequest,
  idempotencyKey: string
): CreateReturnInput {
  const titles = new Map(order.lines.map(line => [line.lineItemId, line.title]))
  const reasons = Array.from(new Set(request.items.map(item => item.reasonId)))
  const note = request.items
    .filter(item => item.note)
    .map(
      item => `${titles.get(item.lineItemId) ?? item.lineItemId}: ${item.note}`
    )
    .join('\n')
    .slice(0, NOTE_MAX)

  return {
    orderId: order.id,
    items: request.items.map(item => ({
      lineItemId: item.lineItemId,
      quantity: item.quantity,
    })),
    reason: reasons.join(','),
    ...(note ? { note } : {}),
    method: request.returnMethod,
    ...(request.returnMethod === 'return_in_store' && request.storeId
      ? { storeId: request.storeId }
      : {}),
    idempotencyKey,
  }
}

/**
 * A return as `CaseStatus` draws it: its status and history, the refund
 * channel once staff have chosen one, and the merchant's label and tracking
 * once they have added them.
 */
export function toReturnCase(
  ret: ReturnView,
  orderNumber: string,
  labels: TimelineLabels
): CaseStatusModel {
  return {
    kind: 'return',
    id: ret.id,
    reference: ret.id,
    orderNumber,
    status: ret.status,
    createdAt: ret.createdAt,
    timeline: timelineFor(ret.createdAt, ret.updatedAt, ret.status, labels),
    ...(ret.refundChannel ? { refundChannel: ret.refundChannel } : {}),
    ...(ret.carrierName ? { carrierName: ret.carrierName } : {}),
    ...(ret.trackingNumber ? { trackingNumber: ret.trackingNumber } : {}),
    ...(ret.labelHref ? { labelHref: ret.labelHref } : {}),
  }
}
