'use client'

import {
  createExchange,
  type CaseOrder,
  type ExchangeReasonCode,
  type ReplacementVariantView,
} from '@paakd/actions'
import {
  Button,
  ExchangeFlow,
  formatPrice,
  type ExchangeRequest as ExchangeRequestDraft,
} from '@paakd/design'
import type { Route } from 'next'
import useTranslation from 'next-translate/useTranslation'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  priceDelta,
  toReplacementVariant,
  toReturnableLines,
} from '../entities/exchange-claim'

const FALLBACK_LOCALE = 'en-GB'

export interface ExchangeRequestSceneProps {
  lang: string
  order: CaseOrder
  replacements: ReplacementVariantView[]
}

/**
 * The exchange journey: pick the line, pick the replacement, see what the swap
 * costs, say why — then confirm. The picking and the quote are the design
 * system's `ExchangeFlow`; the confirm step belongs here because that is where
 * the customer assents to what the swap costs before a request is raised.
 *
 * The scene only ever *creates* the request. Settling it — routing a downsale
 * refund, shipping the replacement — is `ResolveExchange`, a merchant-side RPC
 * that also creates the fulfilment, so a customer session must not reach it.
 */
export function ExchangeRequestScene({
  lang,
  order,
  replacements,
}: ExchangeRequestSceneProps) {
  const { t, lang: providerLang } = useTranslation('returns')
  const router = useRouter()
  // `useTranslation().lang` is '' outside a next-translate provider, and an
  // empty tag makes Intl throw; the route's own `lang` is the truth here.
  const locale = lang || providerLang || FALLBACK_LOCALE

  const [draft, setDraft] = useState<ExchangeRequestDraft | undefined>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  const lines = toReturnableLines(order)
  const variants = replacements.map(toReplacementVariant)

  const sourceLine = order.lines.find(
    one => one.lineItemId === draft?.sourceLineItemId
  )
  const replacement = replacements.find(
    one => one.variantId === draft?.variantId
  )
  const delta =
    sourceLine && replacement
      ? priceDelta(
          sourceLine.unitPriceMinor,
          replacement.unitPriceMinor,
          order.currency,
          draft?.quantity ?? 1
        )
      : undefined

  const confirm = async () => {
    if (!draft || !replacement || !delta) return
    setBusy(true)
    setError(undefined)

    const created = await createExchange({
      orderId: order.id,
      sourceLineItemId: draft.sourceLineItemId,
      productVariantId: draft.variantId,
      quantity: draft.quantity,
      unitPriceMinor: replacement.unitPriceMinor,
      reason: draft.reason as ExchangeReasonCode,
    })

    if (created.status === 'failed') {
      setBusy(false)
      setError(created.reason)
      return
    }

    router.push(`/${lang}/account/exchanges/${created.value.id}` as Route)
  }

  if (lines.length === 0) {
    return (
      <p data-testid="exchange-request-empty" className="text-body">
        {t('exchange.noLines')}
      </p>
    )
  }

  if (draft && delta) {
    const quote =
      delta.outcome === 'even'
        ? t('exchange.quote.even')
        : t(
            delta.outcome === 'upcharge'
              ? 'exchange.quote.upcharge'
              : 'exchange.quote.downsale'
          ).replaceAll(
            '{amount}',
            formatPrice(
              { amountMinor: delta.amountMinor, currency: delta.currency },
              locale
            )
          )

    return (
      <div
        data-testid="exchange-request-confirm"
        className="flex flex-col gap-6"
      >
        <h2 className="text-h4">{t('exchange.confirm.heading')}</h2>
        <p
          data-testid="exchange-request-quote"
          className="rounded-md bg-muted p-4 text-body"
        >
          {quote}
        </p>

        {/*
          `CreateExchange` has nowhere to carry a refund channel, so the
          customer is told how the difference will be settled rather than
          asked to pick a route the request would silently drop.
        */}
        {delta.outcome === 'downsale' ? (
          <p
            data-testid="exchange-request-refund-note"
            className="text-body-sm text-muted-foreground"
          >
            {t('exchange.refundMethodLater')}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="text-body-sm text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex gap-3">
          <Button
            size="lg"
            disabled={busy}
            onClick={() => void confirm()}
            data-testid="exchange-request-submit"
          >
            {busy ? t('exchange.confirm.busy') : t('exchange.confirm.submit')}
          </Button>
          <Button
            size="lg"
            variant="outline"
            disabled={busy}
            onClick={() => {
              setDraft(undefined)
              setError(undefined)
            }}
          >
            {t('exchange.confirm.back')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <ExchangeFlow
      lines={lines}
      replacements={variants}
      locale={locale}
      onSubmit={setDraft}
      labels={{
        heading: t('exchange.heading'),
        chooseLine: t('exchange.chooseLine'),
        chooseReplacement: t('exchange.chooseReplacement'),
        search: t('exchange.search'),
        reason: t('exchange.reason'),
        reasonPlaceholder: t('exchange.reasonPlaceholder'),
        sizeTooLarge: t('exchange.reasons.sizeTooLarge'),
        sizeTooSmall: t('exchange.reasons.sizeTooSmall'),
        color: t('exchange.reasons.color'),
        changedMind: t('exchange.reasons.changedMind'),
        other: t('exchange.reasons.other'),
        even: t('exchange.quote.even'),
        upcharge: t('exchange.quote.upcharge'),
        downsale: t('exchange.quote.downsale'),
        submit: t('exchange.submit'),
        busy: t('exchange.busy'),
        noReason: t('exchange.noReason'),
      }}
    />
  )
}
