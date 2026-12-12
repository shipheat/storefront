import type {
  CaseOrder,
  CaseOrderLine,
  ClaimView,
  ExchangeView,
  ReplacementVariantView,
} from '@paakd/actions'
import type {
  CaseStatusModel,
  ReplacementVariant,
  ReturnableLine,
} from '@paakd/design'

/** The placeholder every order line falls back to; order lines carry no image. */
const PLACEHOLDER_IMAGE = '/images/placeholder.svg'

/**
 * An order line as the design-system pickers want it. `returnableQuantity` is
 * the ordered quantity: the exchange service is the authority on whether a
 * line may still be swapped (R5 exchange-once, R9 return window), and it says
 * so by rejecting the create — the portal does not guess.
 */
export function toReturnableLine(line: CaseOrderLine): ReturnableLine {
  return {
    lineItemId: line.lineItemId,
    title: line.title,
    ...(line.subtitle ? { subtitle: line.subtitle } : {}),
    image: {
      src: line.imageUrl ?? PLACEHOLDER_IMAGE,
      alt: line.title,
      width: 96,
      height: 96,
    },
    returnableQuantity: line.quantity,
    unitPrice: { amountMinor: line.unitPriceMinor, currency: 'GBP' },
  }
}

export function toReturnableLines(order: CaseOrder): ReturnableLine[] {
  return order.lines.map(line => ({
    ...toReturnableLine(line),
    unitPrice: { amountMinor: line.unitPriceMinor, currency: order.currency },
  }))
}

export function toReplacementVariant(
  variant: ReplacementVariantView
): ReplacementVariant {
  return {
    variantId: variant.variantId,
    title: variant.title,
    ...(variant.subtitle ? { subtitle: variant.subtitle } : {}),
    ...(variant.imageUrl
      ? {
          image: {
            src: variant.imageUrl,
            alt: variant.title,
            width: 96,
            height: 96,
          },
        }
      : {}),
    unitPrice: {
      amountMinor: variant.unitPriceMinor,
      currency: variant.currency,
    },
    available: variant.available,
  }
}

export type PriceDeltaOutcome = 'upcharge' | 'even' | 'downsale'

export interface PriceDelta {
  outcome: PriceDeltaOutcome
  /** Always non-negative: the direction lives in `outcome`. */
  amountMinor: number
  currency: string
}

/**
 * What the swap costs, from the two unit prices the portal already has. The
 * server recomputes this from its own price snapshot at create time, so this
 * is a quote to show, never a number to settle against.
 */
export function priceDelta(
  sourceUnitPriceMinor: number,
  replacementUnitPriceMinor: number,
  currency: string,
  quantity = 1
): PriceDelta {
  const difference =
    (replacementUnitPriceMinor - sourceUnitPriceMinor) * quantity
  return {
    outcome:
      difference === 0 ? 'even' : difference > 0 ? 'upcharge' : 'downsale',
    amountMinor: Math.abs(difference),
    currency,
  }
}

export interface TimelineLabels {
  created: string
  /** Keyed by the status code the action reports. */
  status: Record<string, string>
}

/**
 * A case's history, derived from the two timestamps the entity carries. The
 * services record `created_at` and `updated_at` only, so the timeline is
 * "raised, then where it got to" — an honest two-step rather than an invented
 * set of intermediate events.
 */
export function timelineFor(
  createdAt: string,
  updatedAt: string,
  status: string,
  labels: TimelineLabels
): CaseStatusModel['timeline'] {
  const entries: CaseStatusModel['timeline'] = [
    { at: createdAt, label: labels.created },
  ]
  const statusLabel = labels.status[status]
  if (statusLabel && updatedAt && updatedAt !== createdAt) {
    entries.push({ at: updatedAt, label: statusLabel })
  }
  return entries
}

export function toExchangeCase(
  exchange: ExchangeView,
  orderNumber: string,
  currency: string,
  labels: TimelineLabels
): CaseStatusModel {
  const amountMinor =
    exchange.outcome === 'upcharge'
      ? exchange.upchargeAmountMinor
      : exchange.outcome === 'downsale'
        ? exchange.downsaleAmountMinor
        : undefined

  return {
    kind: 'exchange',
    id: exchange.id,
    reference: exchange.id,
    orderNumber,
    status: exchange.status,
    createdAt: exchange.createdAt,
    timeline: timelineFor(
      exchange.createdAt,
      exchange.updatedAt,
      exchange.status,
      labels
    ),
    ...(amountMinor === undefined ? {} : { amount: { amountMinor, currency } }),
    ...(exchange.refundChannel
      ? { refundChannel: exchange.refundChannel }
      : {}),
  }
}

export function toClaimCase(
  claim: ClaimView,
  orderNumber: string,
  labels: TimelineLabels
): CaseStatusModel {
  return {
    kind: 'claim',
    id: claim.id,
    reference: claim.id,
    orderNumber,
    status: claim.status,
    createdAt: claim.createdAt,
    timeline: timelineFor(
      claim.createdAt,
      claim.updatedAt,
      claim.status,
      labels
    ),
    ...(claim.refundChannel ? { refundChannel: claim.refundChannel } : {}),
  }
}

/**
 * Whether the shopper may cancel this exchange themselves (SF 8 task 8) — the
 * server's rule, so the page never offers what it would refuse: until the
 * replacement starts moving. An approved upcharge may go too (B488): the
 * server gives the difference back on the payment that paid it first, and
 * answers FailedPrecondition when the shop must approve that refund.
 */
export function shopperMayCancelExchange(
  exchange: Pick<ExchangeView, 'status' | 'outcome'>
): boolean {
  return (
    exchange.status === 'requested' ||
    exchange.status === 'pending_payment' ||
    exchange.status === 'approved'
  )
}
