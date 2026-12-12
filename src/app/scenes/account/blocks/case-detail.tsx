'use client'

import {
  cancelExchange,
  type ClaimView,
  type ExchangeView,
} from '@paakd/actions'
import { AmountDuePanel, Button, CaseStatus, erasable } from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import { useState } from 'react'
import { taxBreakdownLabels } from '../order-tax-labels'
import { TaxCorrectionSummary, taxCorrectionLabels } from './tax-correction'
import {
  shopperMayCancelExchange,
  toClaimCase,
  toExchangeCase,
} from '../entities/exchange-claim'

/** Connect's FailedPrecondition: the server would not cancel it. */
const FAILED_PRECONDITION = 9

const FALLBACK_LOCALE = 'en-GB'

/**
 * The status labels `CaseStatus` maps a raw service code through. Both status
 * vocabularies are listed because one component renders returns, exchanges and
 * claims, and an unknown code is shown raw rather than mislabelled.
 */
export function statusLabels(t: (_key: string) => string) {
  return {
    requested: t('case.status.requested'),
    // SF 8: a return's own step between requested and received.
    in_transit: t('case.status.inTransit'),
    received: t('case.status.received'),
    grading: t('case.status.grading'),
    resolved_full: t('case.status.resolvedFull'),
    resolved_partial: t('case.status.resolvedPartial'),
    rejected: t('case.status.rejected'),
    cancelled: t('case.status.cancelled'),
    pending_payment: t('case.status.pendingPayment'),
    approved: t('case.status.approved'),
    fulfilling: t('case.status.fulfilling'),
    fulfilled: t('case.status.fulfilled'),
    under_review: t('case.status.underReview'),
    resolved_refunded: t('case.status.resolvedRefunded'),
    resolved_reshipped: t('case.status.resolvedReshipped'),
  }
}

/** `CaseStatus`'s words that are not a status, shared by the three details. */
export function caseStatusLabels(t: (_key: string) => string) {
  return {
    exchange: t('case.kind.exchange'),
    claim: t('case.kind.claim'),
    return: t('case.kind.return'),
    order: t('case.order'),
    outcome: t('case.outcome'),
    originalPayment: t('case.channel.originalPayment'),
    giftCard: t('case.channel.giftCard'),
    points: t('case.channel.points'),
    label: t('case.label'),
  }
}

export interface ExchangeDetailProps {
  lang: string
  exchange: ExchangeView
  orderNumber: string
  currency: string
  /**
   * Where the customer settles an upcharge: the exchange's pay step (SF 21,
   * W20). The route supplies it only when the shop can take the payment
   * online; the amount due is stated either way.
   */
  payHref?: string
}

/** An exchange's status, its history, and what is still owed on it. */
export function ExchangeDetail({
  lang,
  exchange: initial,
  orderNumber,
  currency,
  payHref,
}: ExchangeDetailProps) {
  const { t, lang: providerLang } = useTranslation('returns')
  const { t: tPayments } = useTranslation('payments')
  const locale = lang || providerLang || FALLBACK_LOCALE
  const labels = statusLabels(t)

  // SF 8 task 8: a cancel answers the exchange the page then draws from; the
  // action revalidates the cases tag, so nothing refreshes the route.
  const [exchange, setExchange] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  const cancel = async () => {
    setBusy(true)
    setError(undefined)
    const cancelled = await cancelExchange({ exchangeId: exchange.id })
    setBusy(false)
    if (cancelled.status === 'failed') {
      setError(
        cancelled.code === FAILED_PRECONDITION
          ? t('case.cancelExchangeRefused')
          : t('case.cancelFailed')
      )
      return
    }
    setExchange(cancelled.value)
  }

  const caseModel = toExchangeCase(exchange, orderNumber, currency, {
    created: t('case.timeline.requested'),
    status: labels,
  })

  const owed =
    exchange.outcome === 'upcharge' && exchange.status === 'pending_payment'
      ? exchange.upchargeAmountMinor
      : undefined

  return (
    <div className="flex flex-col gap-6" data-testid="exchange-detail">
      <CaseStatus
        case={caseModel}
        locale={locale}
        labels={{ ...caseStatusLabels(t), ...labels }}
      />

      {owed !== undefined && owed > 0 ? (
        // SF 16 task 9: DS 24's `AmountDuePanel`.
        <AmountDuePanel
          data-testid="exchange-upcharge-due"
          model={{ amountMinor: owed, currency }}
          locale={locale}
          {...(payHref ? { payHref } : {})}
          labels={{
            due: t('case.upchargeDue'),
            pay: t('case.payNow'),
            payUnavailable: t('case.payUnavailable'),
          }}
        />
      ) : null}

      {exchange.taxCorrection ? (
        // Integrate-tax-providers task 30: both fiscal legs — the VAT
        // credited on what goes back, at the sale's rates, and the
        // replacement's accepted tax.
        <TaxCorrectionSummary
          kind="exchange"
          correction={exchange.taxCorrection}
          locale={locale}
          labels={taxCorrectionLabels(t)}
          breakdownLabels={taxBreakdownLabels(tPayments)}
        />
      ) : null}

      {shopperMayCancelExchange(exchange) ? (
        <Button
          variant="outline"
          className="self-start"
          disabled={busy}
          onClick={() => void cancel()}
        >
          {busy ? t('case.cancelling') : t('case.cancelExchange')}
        </Button>
      ) : null}

      {error ? (
        <p role="alert" className="text-body-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export interface ClaimDetailProps {
  lang: string
  claim: ClaimView
  orderNumber: string
}

/** A claim's status and its history. */
export function ClaimDetail({ lang, claim, orderNumber }: ClaimDetailProps) {
  const { t, lang: providerLang } = useTranslation('returns')
  const locale = lang || providerLang || FALLBACK_LOCALE
  const labels = statusLabels(t)

  const caseModel = toClaimCase(claim, orderNumber, {
    created: t('case.timeline.raised'),
    status: labels,
  })

  return (
    <div className="flex flex-col gap-6" data-testid="claim-detail">
      <CaseStatus
        case={caseModel}
        locale={locale}
        labels={{ ...caseStatusLabels(t), ...labels }}
      />

      {claim.note ? (
        <section className="flex flex-col gap-1">
          <h3 className="text-body font-medium">{t('claim.note')}</h3>
          {/* B547: an erased customer's words say "Erased". */}
          <p className="text-body-sm text-muted-foreground">
            {erasable(claim.note, t('claim.erased'))}
          </p>
        </section>
      ) : null}

      {claim.evidence && claim.evidence.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-body font-medium">{t('case.evidenceSent')}</h3>
          {/* B527: each link is signed for an hour on the shop's private
              storage, so a photo is a plain <img>, never next/image: the
              optimiser admits only the shop's public hosts. */}
          <ul data-testid="claim-evidence" className="flex flex-wrap gap-3">
            {claim.evidence.map(file => (
              <li key={file.id}>
                <a
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-28 flex-col gap-1 text-caption underline"
                >
                  {file.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a signed link, see above
                    <img
                      src={file.url}
                      // The name below is the link's text; repeating it here
                      // would make a screen reader say it twice.
                      alt=""
                      className="h-20 w-28 rounded-md border border-border object-cover"
                    />
                  ) : null}
                  <span className="truncate">{file.name}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : claim.evidenceFileIds.length > 0 ? (
        <p
          data-testid="claim-evidence-count"
          className="text-caption text-muted-foreground"
        >
          {t('case.evidenceCount').replaceAll(
            '{count}',
            String(claim.evidenceFileIds.length)
          )}
        </p>
      ) : null}
    </div>
  )
}
