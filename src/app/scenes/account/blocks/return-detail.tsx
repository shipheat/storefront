'use client'

import { cancelReturn, type ReturnView } from '@paakd/actions'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  CaseStatus,
} from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import { useState } from 'react'
import { toReturnCase } from '../entities/returns'
import { caseStatusLabels, statusLabels } from './case-detail'
import { TaxCorrectionSummary, taxCorrectionLabels } from './tax-correction'

const FALLBACK_LOCALE = 'en-GB'

export interface ReturnDetailProps {
  lang: string
  return: ReturnView
  orderNumber: string
  /** The order's line titles, to name what is going back. */
  titles: Record<string, string>
  /** The store's name, for a return in store. */
  storeName?: string
  /**
   * Whether a return still only requested may be called off here. False on
   * `/track-order` (SF 21): cancelling is the signed-in customer's call, and a
   * guest has none.
   */
  cancellable?: boolean
}

/**
 * One return (SF 8 task 4): where it has got to, what to do next for the
 * chosen method, the merchant's label once there is one, and — while it is
 * still only `requested` — a way to call it off. The refund channel is shown
 * once staff have chosen it (DEVIATIONS D2).
 *
 * Cancelling answers the new return, which the page draws from; the action
 * revalidates the customer's `cases` tag, so nothing refreshes the route.
 */
export function ReturnDetail({
  lang,
  return: initial,
  orderNumber,
  titles,
  storeName,
  cancellable = true,
}: ReturnDetailProps) {
  const { t, lang: providerLang } = useTranslation('returns')
  const locale = lang || providerLang || FALLBACK_LOCALE

  const [current, setCurrent] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const labels = {
    ...statusLabels(t),
    ...(current.refundPending
      ? {
          resolved_full: t('return.detail.refundPendingTitle'),
          resolved_partial: t('return.detail.refundPendingTitle'),
        }
      : {}),
  }

  const caseModel = toReturnCase(current, orderNumber, {
    created: t('case.timeline.returnRequested'),
    status: labels,
  })

  const cancel = async () => {
    setBusy(true)
    setError(undefined)
    const cancelled = await cancelReturn(current.id)
    setBusy(false)
    if (cancelled.status === 'failed') {
      setError(t('return.detail.cancelFailed'))
      return
    }
    setCurrent(cancelled.value)
  }

  const waiting = current.status === 'requested'

  return (
    <div className="flex flex-col gap-6" data-testid="return-detail">
      <CaseStatus
        case={caseModel}
        locale={locale}
        labels={{ ...caseStatusLabels(t), ...labels }}
      />

      {current.refundPending ? (
        <Alert data-testid="return-refund-pending">
          <AlertTitle>{t('return.detail.refundPendingTitle')}</AlertTitle>
          <AlertDescription>
            {t('return.detail.refundPendingBody')}
          </AlertDescription>
        </Alert>
      ) : null}

      {current.refundChannel && !current.refundPending ? (
        <p data-testid="return-refund-channel" className="text-body">
          {t('return.detail.refundedTo').replaceAll(
            '{channel}',
            t(`return.detail.channel.${current.refundChannel}`)
          )}
        </p>
      ) : null}

      {current.taxCorrection ? (
        // Integrate-tax-providers task 30: the VAT credited at the sale's
        // rates and the delivery refunded with it, as the shop stored them.
        // The credit note keeps its own words, apart from the refund above.
        <TaxCorrectionSummary
          kind="return"
          correction={current.taxCorrection}
          locale={locale}
          labels={taxCorrectionLabels(t)}
        />
      ) : null}

      <section className="flex flex-col gap-2">
        <h3 className="text-body font-medium">{t('return.detail.items')}</h3>
        <ul className="flex flex-col gap-1" data-testid="return-items">
          {current.items.map(item => (
            <li key={item.id} className="text-body-sm">
              {titles[item.lineItemId] ?? item.lineItemId} × {item.quantity}
            </li>
          ))}
        </ul>
      </section>

      {waiting ? (
        <section
          data-testid="return-instructions"
          data-method={current.method}
          className="flex flex-col gap-2 rounded-md bg-muted p-4"
        >
          <h3 className="text-body font-medium">
            {t(`return.detail.next.${current.method}.title`)}
          </h3>
          <p className="text-body-sm">
            {t(`return.detail.next.${current.method}.body`).replaceAll(
              '{store}',
              storeName ?? ''
            )}
          </p>
          {current.qrCode || current.barcode ? (
            <p
              data-testid="return-code"
              className="font-mono text-body-sm break-all"
            >
              {current.qrCode ?? current.barcode}
            </p>
          ) : null}
        </section>
      ) : null}

      {waiting && cancellable ? (
        <Button
          variant="outline"
          className="self-start"
          disabled={busy}
          onClick={() => void cancel()}
        >
          {busy ? t('return.detail.cancelling') : t('return.detail.cancel')}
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
