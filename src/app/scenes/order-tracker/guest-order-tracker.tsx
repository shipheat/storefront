'use client'

import {
  findGuestOrder,
  requestGuestOrderCancellation,
  type CaseOrder,
  type GuestOrderResult,
} from '@paakd/actions'
import {
  Alert,
  AlertDescription,
  Button,
  DeliveryTracking,
  OrderDetail,
  OrderStatusBar,
  TaxBreakdown,
  TrackOrderForm,
  type CancellationRequestAnswer,
  type DeliveryTrackingLabels,
  type OrderDetailLabels,
  type OrderDetailModel,
  type TrackOrderFormLabels,
  type TrackOrderValues,
  type TrackingStatus,
} from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import { useState } from 'react'
import {
  type TurnstileApi,
  useHumanCheck,
  withHumanCheck,
} from '../human-check/human-check'
import type { WireFulfillment, WireOrder } from '../account/order-adapters'
import { GuestCase } from './guest-case'
import { GuestCaseStatus } from './guest-case-status'
import { casesToShow, watchedCaseFrom, type WatchedCase } from './watched-case'
import {
  guestMayRaiseProblem,
  toGuestCaseOrder,
  toGuestOrderView,
  type GuestOrderView,
} from './guest-order'
import { ReceiptButton } from '../payment/receipt-button'
import {
  receiptAvailable,
  receiptLabels,
  taxDocumentLabels,
} from '../payment/receipt'
import { TaxDocuments } from '../payment/tax-documents'
import { taxBreakdownLabels } from '../account/order-tax-labels'
import { refusalSentence } from '../account/cancellation-refusal'

const FALLBACK_LOCALE = 'en-GB'

const TRACKING_STATUSES: TrackingStatus[] = [
  'unknown',
  'pre_transit',
  'in_transit',
  'out_for_delivery',
  'available_for_pickup',
  'delivered',
  'return_to_sender',
  'failure',
  'cancelled',
]

type Translate = (_key: string) => string

function formLabels(t: Translate): TrackOrderFormLabels {
  const keys = [
    'heading',
    'hint',
    'orderNumber',
    'email',
    'submit',
    'busy',
    'notFound',
    'verifying',
    'required',
    'invalidEmail',
  ] as const
  return Object.fromEntries(
    keys.map(key => [key, t(`form.${key}`)])
  ) as unknown as TrackOrderFormLabels
}

function orderLabels(t: Translate): Partial<OrderDetailLabels> {
  const keys = [
    'heading',
    'items',
    'total',
    'shipping',
    'billing',
    'cancel',
    'cancelKeep',
    'cancellationRequested',
    'declinedTitle',
    'arriving',
    'delivered',
    'requestTitle',
    'requestDescription',
    'requestReason',
    'requestSubmit',
    'requestPending',
    'refundPendingTitle',
    'refundPendingBody',
    'collectFrom',
  ] as const
  return Object.fromEntries(keys.map(key => [key, t(`order.${key}`)]))
}

function statusBarLabels(t: Translate) {
  const keys = [
    'progress',
    'ordered',
    'shipped',
    'outForDelivery',
    'readyToCollect',
    'delivered',
    'stepOf',
    'failure',
    'returnToSender',
    'cancelled',
  ] as const
  return Object.fromEntries(keys.map(key => [key, t(`statusBar.${key}`)]))
}

function deliveryLabels(t: Translate): Partial<DeliveryTrackingLabels> {
  const keys = [
    'heading',
    'headingOf',
    'arriving',
    'delivered',
    'updatedByCarrier',
    'updatedByShop',
    'newTab',
    'contents',
    'quantity',
    'history',
    'exchangeReplacement',
    'claimReplacement',
  ] as const
  return {
    ...Object.fromEntries(keys.map(key => [key, t(`delivery.${key}`)])),
    statusBar: statusBarLabels(t),
    events: {
      showAll: t('events.showAll'),
      showFewer: t('events.showFewer'),
      merchant: t('events.merchant'),
      statuses: Object.fromEntries(
        TRACKING_STATUSES.map(status => [
          status,
          t(`events.statuses.${status}`),
        ])
      ) as Record<TrackingStatus, string>,
    },
  }
}

/** The request the action answered, when a refresh could not re-read it. */
function withRequest(
  view: GuestOrderView,
  request: { state: string; requestedAt: string }
): GuestOrderView {
  const states = ['open', 'approved', 'declined', 'failed'] as const
  const state = states.find(s => s === request.state)
  if (!state || Number.isNaN(Date.parse(request.requestedAt))) return view
  const cancellationRequest: OrderDetailModel['cancellationRequest'] = {
    state,
    requestedAt: request.requestedAt,
  }
  return {
    ...view,
    order: { ...view.order, cancellationRequest, actions: [] },
  }
}

type Lookup =
  | { kind: 'idle' }
  | { kind: 'not_found' }
  | { kind: 'failed' }
  /** SF 12: the backend refused the human token the form sent. */
  | { kind: 'human_check_required' }
  | {
      kind: 'found'
      proof: TrackOrderValues
      view: GuestOrderView
      /** SF 8: the order as a return or a claim names it. */
      caseOrder: CaseOrder
      /**
       * SF 21 (W19): the order's returns and claims — the ones the lookup
       * named, and the one the page's address names, first. Each is read with
       * this lookup's proof.
       */
      cases: WatchedCase[]
    }

function toView(
  result: Extract<GuestOrderResult, { status: 'found' }>,
  lang: string
) {
  return toGuestOrderView(
    result.order as WireOrder,
    result.fulfillments as WireFulfillment[],
    lang
  )
}

export interface GuestOrderTrackerProps {
  lang: string
  /** The shop's Turnstile site key; `''` for a shop without one. */
  humanCheckSiteKey?: string
  /** Injected in specs; the page loads Cloudflare's script. */
  turnstile?: TurnstileApi
}

/**
 * `/track-order` (SF 3 task 7): a guest proves an order with its number and
 * email on the design system's `TrackOrderForm`, then sees where it is — DS
 * 18's status bar, scans and delivery window — and may ask the shop to
 * cancel, or, once something has been sent, raise a return or a claim (SF 8).
 * The lookup is one server action on submit; nothing is fetched on render.
 * Every miss is the form's one not-found message.
 *
 * SF 21 (W19): the order's returns and claims are shown under it, each with
 * its status, its label and its code. The lookup names them (bug register
 * B313), so a guest who opened one — or for whom the shop did — sees it again
 * by looking the order up; an address that names one (`./watched-case`) puts
 * it first.
 */
export function GuestOrderTracker({
  lang,
  humanCheckSiteKey = '',
  turnstile,
}: GuestOrderTrackerProps) {
  const { t, lang: providerLang } = useTranslation('track-order')
  const { t: tPayments } = useTranslation('payments')
  const locale = lang || providerLang || FALLBACK_LOCALE
  const [busy, setBusy] = useState(false)
  const [lookup, setLookup] = useState<Lookup>({ kind: 'idle' })
  // SF 12 task 3: guessing an order's pair is the attack, so after failures
  // the backend asks for a human token (Phase 98); nothing loads until then.
  const humanCheck = useHumanCheck({
    siteKey: humanCheckSiteKey,
    policy: 'after_failures',
    lang: locale,
    ...(turnstile ? { api: turnstile } : {}),
  })
  const [problem, setProblem] = useState(false)

  const submit = async (values: TrackOrderValues) => {
    if (busy) return
    setBusy(true)
    try {
      const { result } = await withHumanCheck(
        humanCheck,
        humanToken =>
          findGuestOrder(humanToken ? { ...values, humanToken } : values),
        answer => answer.status === 'human_check_required'
      )
      setProblem(false)
      setLookup(
        result.status === 'found'
          ? {
              kind: 'found',
              proof: values,
              view: toView(result, locale),
              caseOrder: toGuestCaseOrder(result.order as WireOrder),
              // The address is read at the moment the order is proved:
              // nothing is asked about a case before then.
              cases: casesToShow(
                result.cases ?? [],
                watchedCaseFrom(window.location.search)
              ),
            }
          : { kind: result.status }
      )
    } finally {
      setBusy(false)
    }
  }

  const requestCancellation = async (
    proof: TrackOrderValues,
    reason: string
  ): Promise<CancellationRequestAnswer> => {
    // B206: the request takes the lookup's proof, so the backend counts a
    // miss here as it counts the lookup's and may ask for a human token.
    const { result: asked } = await withHumanCheck(
      humanCheck,
      humanToken =>
        requestGuestOrderCancellation({
          ...proof,
          reason,
          ...(humanToken ? { humanToken } : {}),
        }),
      answer => answer.status === 'failed' && answer.humanCheckRequired === true
    )
    if (asked.status === 'failed') {
      if (asked.humanCheckRequired)
        return { ok: false, reason: t('humanCheck') }
      // B451: the refusal in words, by its reason.
      return {
        ok: false,
        reason: refusalSentence(
          asked.reason,
          {
            shipped: t('order.refusedShipped'),
            delivered: t('order.refusedDelivered'),
            closed: t('order.refusedClosed'),
          },
          asked.reason
        ),
      }
    }

    // Re-read the order, so the page shows what the shop now holds.
    const reread = await findGuestOrder(proof)
    setLookup(current =>
      current.kind !== 'found'
        ? current
        : {
            ...current,
            view:
              reread.status === 'found'
                ? toView(reread, locale)
                : withRequest(current.view, asked.value),
          }
    )
    return { ok: true }
  }

  const found = lookup.kind === 'found' ? lookup : undefined

  return (
    <div className="flex w-full flex-col items-center gap-4">
      {lookup.kind === 'failed' || lookup.kind === 'human_check_required' ? (
        <Alert variant="destructive" role="alert" className="max-w-md">
          <AlertDescription>
            {lookup.kind === 'failed' ? t('failed') : t('humanCheck')}
          </AlertDescription>
        </Alert>
      ) : null}
      {humanCheck.field ? (
        <div className="w-full max-w-md">{humanCheck.field}</div>
      ) : null}
      <TrackOrderForm
        onSubmit={values => void submit(values)}
        busy={busy}
        notFound={lookup.kind === 'not_found'}
        labels={formLabels(t)}
        className={found ? 'max-w-3xl' : undefined}
      >
        {found ? (
          <section
            data-testid="guest-order-view"
            className="flex w-full flex-col gap-8"
          >
            <h1 className="sr-only">{t('form.heading')}</h1>
            <OrderDetail
              order={found.view.order}
              locale={locale}
              labels={orderLabels(t)}
              onRequestCancellation={(_orderId, reason) =>
                requestCancellation(found.proof, reason)
              }
              {...(found.view.taxBreakdown
                ? {
                    // Integrate-tax-providers task 30: the frozen tax, and
                    // the VAT documents asked for with the same proof.
                    taxBreakdown: (
                      <TaxBreakdown
                        breakdown={found.view.taxBreakdown}
                        locale={locale}
                        labels={taxBreakdownLabels(tPayments)}
                        announce={false}
                      />
                    ),
                    taxDocuments: (
                      <TaxDocuments
                        selector={{
                          orderNumber: found.proof.orderNumber,
                          email: found.proof.email,
                        }}
                        labels={taxDocumentLabels(tPayments)}
                      />
                    ),
                  }
                : {})}
            />
            {/* SF 10 task 4: asked for with the proof the order was found by. */}
            {receiptAvailable(found.view.order.paymentStatus) ? (
              <ReceiptButton
                selector={{
                  orderNumber: found.proof.orderNumber,
                  email: found.proof.email,
                }}
                labels={receiptLabels(tPayments)}
              />
            ) : null}
            <section className="flex flex-col gap-3">
              <h3 className="text-body font-medium">{t('tracking.heading')}</h3>
              {found.view.deliveries.length > 0 ? (
                found.view.deliveries.map((delivery, index, all) => (
                  <DeliveryTracking
                    key={delivery.id || index}
                    delivery={delivery}
                    lines={found.view.order.lines}
                    locale={locale}
                    labels={deliveryLabels(t)}
                    {...(all.length > 1
                      ? { position: { index, total: all.length } }
                      : {})}
                  />
                ))
              ) : (
                <>
                  <OrderStatusBar
                    status={
                      found.view.order.status === 'cancelled'
                        ? 'cancelled'
                        : 'unknown'
                    }
                    labels={statusBarLabels(t)}
                  />
                  <p className="text-body-sm text-muted-foreground">
                    {t('tracking.notShipped')}
                  </p>
                </>
              )}
            </section>
            {found.cases.length > 0 ? (
              <section
                data-testid="guest-order-cases"
                className="flex flex-col gap-6"
              >
                <h3 className="text-body font-medium">{t('cases.heading')}</h3>
                {found.cases.map(one => (
                  <GuestCaseStatus
                    key={`${one.kind}:${one.id}`}
                    lang={lang}
                    proof={{
                      orderNumber: found.proof.orderNumber,
                      email: found.proof.email,
                    }}
                    order={found.caseOrder}
                    watched={one}
                    humanCheckSiteKey={humanCheckSiteKey}
                    {...(turnstile ? { turnstile } : {})}
                  />
                ))}
              </section>
            ) : null}
            {guestMayRaiseProblem(found.view.order) ? (
              problem ? (
                <GuestCase
                  lang={lang}
                  proof={{
                    orderNumber: found.proof.orderNumber,
                    email: found.proof.email,
                  }}
                  order={found.caseOrder}
                  humanCheckSiteKey={humanCheckSiteKey}
                  {...(turnstile ? { turnstile } : {})}
                />
              ) : (
                <Button
                  variant="outline"
                  className="self-start"
                  data-testid="guest-problem"
                  onClick={() => setProblem(true)}
                >
                  {t('problem')}
                </Button>
              )
            ) : null}
            <Button
              variant="outline"
              className="self-start"
              onClick={() => setLookup({ kind: 'idle' })}
            >
              {t('another')}
            </Button>
          </section>
        ) : null}
      </TrackOrderForm>
    </div>
  )
}
