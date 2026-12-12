'use client'

import {
  createReturn,
  type CaseOrder,
  type OrderCaseEligibilityView,
} from '@paakd/actions'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  ReturnRequestFlow,
  type ReturnRequest,
} from '@paakd/design'
import type { Route } from 'next'
import useTranslation from 'next-translate/useTranslation'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  returnableLinesFor,
  returnReasonOptions,
  toCreateReturnInput,
} from '../entities/returns'

const FALLBACK_LOCALE = 'en-GB'

export interface ReturnRequestSceneProps {
  lang: string
  order: CaseOrder
  /** The server's answer: what may be returned, and why not. */
  eligibility: OrderCaseEligibilityView
  /** Pickup-enabled stores (Phase 85); none hides "return to a store". */
  stores: { id: string; name: string }[]
  /** The order's claim route, offered when a return is not possible. */
  claimHref: string
}

/**
 * A return (SF 8 task 3). `ReturnRequestFlow` asks which items, why and how;
 * this scene owns the create and what happens around it. It draws the flow
 * only when the server says a return may be opened, and otherwise says why —
 * with a claim, when one is still possible, since a parcel that never came or
 * came broken is not bound by the return window.
 *
 * No refund channel is offered: staff choose it when they resolve the return
 * (Phase 111 answer 2, DEVIATIONS D2), so the page states the policy instead.
 */
export function ReturnRequestScene({
  lang,
  order,
  eligibility,
  stores,
  claimHref,
}: ReturnRequestSceneProps) {
  const { t, lang: providerLang } = useTranslation('returns')
  const router = useRouter()
  const locale = lang || providerLang || FALLBACK_LOCALE

  // One key per visit, so a double submit is one return.
  const [idempotencyKey] = useState(() => window.crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  if (!eligibility.return.eligible) {
    const code = eligibility.return.reason ?? 'not_fulfilled'
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-h4">{t('return.heading')}</h2>
        <Alert data-testid="return-ineligible">
          <AlertTitle>{t('return.ineligibleTitle')}</AlertTitle>
          <AlertDescription>{t(`return.ineligible.${code}`)}</AlertDescription>
        </Alert>
        {eligibility.claim.eligible ? (
          <a
            href={claimHref}
            data-testid="return-claim-instead"
            className="self-start text-body-sm underline underline-offset-4"
          >
            {t('return.claimInstead')}
          </a>
        ) : null}
      </div>
    )
  }

  const submit = async (request: ReturnRequest) => {
    setBusy(true)
    setError(undefined)
    const created = await createReturn(
      toCreateReturnInput(order, request, idempotencyKey)
    )
    if (created.status === 'failed') {
      setBusy(false)
      setError(
        created.ineligible
          ? t(`return.ineligible.${created.ineligible}`)
          : created.reason
      )
      return
    }
    router.push(`/${lang}/account/returns/${created.value.id}` as Route)
  }

  return (
    <div className="flex flex-col gap-6">
      <ReturnRequestFlow
        lines={returnableLinesFor(order, eligibility)}
        reasons={returnReasonOptions(t)}
        stores={stores}
        locale={locale}
        busy={busy}
        onSubmit={request => void submit(request)}
        labels={{
          heading: t('return.heading'),
          chooseItems: t('return.chooseItems'),
          reason: t('return.reason'),
          reasonPlaceholder: t('return.reasonPlaceholder'),
          note: t('return.note'),
          method: t('return.method'),
          dropOff: t('return.methods.dropOff'),
          dropOffHint: t('return.methods.dropOffHint'),
          homePickup: t('return.methods.homePickup'),
          homePickupHint: t('return.methods.homePickupHint'),
          inStore: t('return.methods.inStore'),
          inStoreHint: t('return.methods.inStoreHint'),
          store: t('return.store'),
          storePlaceholder: t('return.storePlaceholder'),
          submit: t('return.submit'),
          busy: t('return.busy'),
          noItems: t('return.noItems'),
          noReason: t('return.noReason'),
          noNote: t('return.noNote'),
          noStore: t('return.noStore'),
        }}
      />

      <p
        data-testid="return-refund-policy"
        className="text-body-sm text-muted-foreground"
      >
        {t('return.refundPolicy')}
      </p>

      {error ? (
        <p role="alert" className="text-body-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
