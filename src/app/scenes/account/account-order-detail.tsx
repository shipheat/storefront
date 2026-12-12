'use client'

import type { Route } from 'next'
import type { TaxBreakdownView } from '@paakd/actions/tax'
import {
  reorderToCart,
  requestMyOrderCancellation,
  type ReorderSkippedLine,
  type ReorderSkipReason,
} from '@paakd/actions'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  OrderDetail,
  TaxBreakdown,
  type CancellationRequestAnswer,
  type CancellationRequestModel,
  type OrderAction,
  type OrderDetailLabels,
  type OrderDetailModel,
} from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import type * as React from 'react'

import { taxBreakdownLabels } from './order-tax-labels'

import { useRequirement } from '../session/access'
import { useStorefrontStoreApi } from '../store/use-storefront-store'
import { customerOrderActions } from './order-adapters'
import { DEFAULT_REORDER_LABELS, type ReorderLabels } from './reorder-labels'
import { loginWithReturnPath } from './return-path'
import {
  refusalSentence,
  type CancellationRefusalSentences,
} from './cancellation-refusal'

const STATES = new Set(['open', 'approved', 'declined', 'failed'])

const SKIP_REASON: Record<ReorderSkipReason, keyof ReorderLabels> = {
  unavailable: 'unavailable',
  out_of_stock: 'outOfStock',
  not_reorderable: 'notReorderable',
  unknown: 'unknown',
}

/** Where "order these again" has got to. */
type Reorder =
  | { state: 'idle' }
  | { state: 'pending' }
  | { state: 'skipped'; lines: ReorderSkippedLine[] }
  | { state: 'refused'; message: string }

export interface AccountOrderDetailProps {
  order: OrderDetailModel
  locale: string
  labels?: Partial<OrderDetailLabels>
  /** The order's claim and exchange routes, when they are offered. */
  claimHref?: Route
  exchangeHref?: Route
  /** Shown when the request came back refused with no sentence of its own. */
  requestFailed: string
  /** B451: each refusal reason in words. Without them, the server's words. */
  refusals?: CancellationRefusalSentences
  /** The cart's route: where a reorder lands (task 10). */
  cartHref: Route
  reorderLabels?: Partial<ReorderLabels>
  /**
   * Integrate-tax-providers task 30: the order's frozen, accepted tax
   * (`GetMyOrder`), drawn by `TaxBreakdown` under the total.
   */
  taxBreakdown?: TaxBreakdownView
  /** Its VAT invoices and credit notes (`TaxDocuments`). */
  taxDocuments?: React.ReactNode
}

/**
 * DS 18's `OrderDetail` on the account order page (SF 3 task 4, Baymard A3).
 *
 * "Cancel order" asks the shop (`customers/v1 RequestMyOrderCancellation`).
 * The action answers with the request it recorded, and that answer is written
 * into the order the page shows — the badge says "Cancellation requested" and
 * the button goes — with no `router.refresh()` and no second read. A refusal
 * keeps the form open with the server's own sentence.
 *
 * Claim and exchange are their existing routes; the DS block takes callbacks,
 * so they navigate from here (never `next/link` into a client block, B59).
 *
 * "Order these again" (task 10, Baymard A4) adds the order's lines to the cart
 * through `cart/v1 ReorderToCart`. Everything added: straight to the cart. A
 * line left out or reduced: it is named here with the backend's reason, and
 * the customer goes on to the cart when they have read it. Refused: said here,
 * and the cart is what it was. The header's count moves on the same answer.
 */
export function AccountOrderDetail({
  order: initial,
  locale,
  labels,
  claimHref,
  exchangeHref,
  requestFailed,
  refusals,
  cartHref,
  reorderLabels,
  taxBreakdown,
  taxDocuments,
}: AccountOrderDetailProps) {
  const router = useRouter()
  const { t: tPayments } = useTranslation('payments')
  const store = useStorefrontStoreApi()
  const [order, setOrder] = useState(initial)
  const [reorder, setReorder] = useState<Reorder>({ state: 'idle' })
  const reordering = useRef(false)
  const reorderCommandId = useRef<string | null>(null)
  const l = { ...DEFAULT_REORDER_LABELS, ...reorderLabels }
  // SF 12 task 2: what this shopper may start from the order. A support view
  // may fill the basket and nothing else (Phase 105); a refused action is not
  // offered, so it cannot make a request.
  const may = {
    reorder: useRequirement('reorder.reorderToCart').allowed,
    cancel: useRequirement('order-cancellation.requestMyOrderCancellation')
      .allowed,
    claim: useRequirement('exchange-claim.createClaim').allowed,
    exchange: useRequirement('exchange-claim.createExchange').allowed,
  }
  const offered = {
    ...order,
    actions: order.actions.filter(action =>
      action === 'reorder'
        ? may.reorder
        : action === 'cancel'
          ? may.cancel
          : true
    ),
  }

  const onRequestCancellation = async (
    orderId: string,
    reason: string
  ): Promise<CancellationRequestAnswer> => {
    const answer = await requestMyOrderCancellation({ orderId, reason })
    if (answer.status !== 'success') {
      return {
        ok: false,
        reason: refusalSentence(answer.reason, refusals, requestFailed),
      }
    }
    const { state, requestedAt, decidedAt, declineReason } = answer.value
    const request: CancellationRequestModel = {
      state: (STATES.has(state)
        ? state
        : 'open') as CancellationRequestModel['state'],
      requestedAt: requestedAt || new Date().toISOString(),
      ...(decidedAt ? { decidedAt } : {}),
      ...(declineReason ? { declineReason } : {}),
    }
    setOrder(current => {
      const next = { ...current, cancellationRequest: request }
      return { ...next, actions: customerOrderActions(next) }
    })
    return { ok: true }
  }

  const onReorder = async (orderId: string) => {
    // The DS button cannot be disabled from here; a second press while the
    // first waits would add every line twice.
    if (reordering.current) return
    reordering.current = true
    // On the way to another page the guard stays up and the status stays on
    // the page: a press while the route loads must not add the lines again.
    let leaving = false
    setReorder({ state: 'pending' })
    try {
      reorderCommandId.current ??= globalThis.crypto.randomUUID()
      const answer = await reorderToCart({
        orderId,
        commandId: reorderCommandId.current,
      })
      if (!answer.ok) {
        if (answer.reason !== 'failed') reorderCommandId.current = null
        if (answer.reason === 'not_signed_in') {
          const here = `/${locale}/account/orders/${encodeURIComponent(orderId)}`
          leaving = true
          router.push(loginWithReturnPath(locale, here))
          return
        }
        setReorder({
          state: 'refused',
          message: answer.reason === 'failed' ? l.failed : l.refused,
        })
        return
      }
      reorderCommandId.current = null
      // The count is the server's; whatever cart model the store held is no
      // longer the cart, and `/cart` brings its own.
      const state = store.getState()
      state.clearCart()
      state.setCartItemCount(answer.itemCount)
      if (answer.skipped.length === 0) {
        leaving = true
        router.push(cartHref)
        return
      }
      setReorder({ state: 'skipped', lines: answer.skipped })
    } catch {
      setReorder({ state: 'refused', message: l.failed })
    } finally {
      if (!leaving) reordering.current = false
    }
  }

  const onAction = (action: OrderAction, orderId: string) => {
    if (action === 'reorder') void onReorder(orderId)
  }

  const nothingAdded =
    reorder.state === 'skipped' &&
    reorder.lines.length >= order.lines.length &&
    reorder.lines.every(line => line.quantityAdded === 0)

  return (
    <div className="flex flex-col gap-6">
      {reorder.state === 'pending' ? (
        <p
          role="status"
          data-testid="reorder-pending"
          className="text-body-sm text-muted-foreground"
        >
          {l.pending}
        </p>
      ) : null}
      {reorder.state === 'refused' ? (
        <Alert variant="destructive" data-testid="reorder-refused">
          <AlertDescription>{reorder.message}</AlertDescription>
        </Alert>
      ) : null}
      {reorder.state === 'skipped' ? (
        <Alert data-testid="reorder-skipped">
          <AlertTitle>{nothingAdded ? l.noneTitle : l.partialTitle}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            {nothingAdded ? null : <p>{l.partialDescription}</p>}
            <ul className="flex list-disc flex-col gap-1 pl-5">
              {reorder.lines.map((line, index) => (
                <li key={`${line.variantId}-${index}`}>
                  <span className="font-medium">{line.title}</span>
                  {' — '}
                  {l[SKIP_REASON[line.reason]]}
                  {line.quantityAdded > 0
                    ? ` (${l.reduced
                        .replace('{added}', String(line.quantityAdded))
                        .replace(
                          '{requested}',
                          String(line.quantityRequested)
                        )})`
                    : null}
                </li>
              ))}
            </ul>
            {nothingAdded ? null : (
              <Button
                className="self-start"
                onClick={() => router.push(cartHref)}
              >
                {l.goToCart}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      ) : null}
      <OrderDetail
        order={offered}
        locale={locale}
        onAction={onAction}
        onRequestCancellation={onRequestCancellation}
        {...(labels ? { labels } : {})}
        {...(claimHref && may.claim
          ? { onClaim: () => router.push(claimHref) }
          : {})}
        {...(exchangeHref && may.exchange
          ? { onExchange: () => router.push(exchangeHref) }
          : {})}
        {...(taxBreakdown
          ? {
              taxBreakdown: (
                <TaxBreakdown
                  breakdown={taxBreakdown}
                  locale={locale}
                  labels={taxBreakdownLabels(tPayments)}
                  announce={false}
                />
              ),
            }
          : {})}
        {...(taxDocuments ? { taxDocuments } : {})}
      />
    </div>
  )
}
