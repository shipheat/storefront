'use client'

import { redeemPoints } from '@paakd/actions'
import { RedeemPointsField, type RedeemPointsFieldLabels } from '@paakd/design'
import { useRef, useState } from 'react'

import { Requires } from '../session/access'

export interface RedeemPointsLabels {
  field: Partial<RedeemPointsFieldLabels>
  /** `{code}` is the voucher the points became. */
  done: string
  failed: string
}

const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

/**
 * Points into a gift-card voucher, from the account (SF 3 task 6).
 *
 * One idempotency key per attempt: it is minted when the customer first asks,
 * sent again if that ask fails without an answer (a retry must not spend
 * twice), and replaced only once the server has answered — yes or no. The
 * balance and the code come from the action's answer, so nothing is re-read
 * and nothing re-renders the page.
 *
 * `RedeemPointsField` is the cart's discount field: it prices points with a
 * rate the loyalty API does not expose to a customer, so its labels here
 * leave the amount out (DEVIATIONS DB6).
 */
export function RedeemPoints({
  balance: initial,
  currency,
  locale,
  labels,
}: {
  balance: number
  currency: string
  locale: string
  labels: RedeemPointsLabels
}) {
  const [balance, setBalance] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [voucher, setVoucher] = useState<string>()
  const [error, setError] = useState<string>()
  const attempt = useRef<string | null>(null)

  const onRedeem = async (points: number) => {
    if (busy) return
    attempt.current ??= newKey()
    setBusy(true)
    setError(undefined)
    const answer = await redeemPoints(points, attempt.current)
    setBusy(false)
    if (answer.ok) {
      attempt.current = null
      setBalance(answer.pointsBalance)
      setVoucher(answer.voucherCode)
      return
    }
    // Answered: the next ask is a new attempt. Unanswered: retry with the key.
    if (answer.reason !== 'failed') attempt.current = null
    setError(answer.message || labels.failed)
  }

  return (
    <div data-testid="redeem-points" className="flex flex-col gap-3">
      {voucher ? (
        <p
          role="status"
          data-testid="redeem-points-voucher"
          className="rounded-md bg-muted px-3 py-2 text-body-sm"
        >
          {labels.done.replaceAll('{code}', voucher)}
        </p>
      ) : null}
      {/* SF 12 task 2: a support view, or a customer the server does not
          let redeem, is told why instead of offered a field it would refuse. */}
      <Requires action="loyalty.redeemPoints" mode="hide" explain>
        <RedeemPointsField
          balance={balance}
          minorUnitsPerPoint={0}
          currency={currency}
          maxRedeemable={balance}
          onRedeem={points => void onRedeem(points)}
          busy={busy}
          locale={locale}
          labels={labels.field}
        />
      </Requires>
      {error ? (
        <p role="alert" className="text-caption text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
