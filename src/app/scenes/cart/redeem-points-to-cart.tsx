'use client'

/**
 * redeem-points-to-cart.tsx — points into a voucher on the cart (SF Phase 7,
 * task 3), in the cart summary and on the payment step.
 *
 * One idempotency key per press: `RedeemPoints` is replay-safe on it, so a
 * double submit spends the points once, and the key is kept for a retry after
 * a failed request (the same rule as SF 3's account page). The answer is the
 * cart with the voucher on it; when the voucher exists but could not be
 * applied, the code is shown so nothing is lost.
 */

import {
  RedeemPointsField,
  type CartModel,
  type RedeemPointsFieldLabels,
} from '@paakd/design'
import { useRef, useState } from 'react'
import { Requires } from '../session/access'
import { redeemPointsForCart } from './credit-actions'

export interface RedeemPointsToCartLabels {
  field: Partial<RedeemPointsFieldLabels>
  /** `{code}` is the voucher the points became. */
  applyFailed: string
  failed: string
}

const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

export function RedeemPointsToCart({
  balance: initial,
  currency,
  locale,
  labels,
  onApplied,
  run,
}: {
  run?: (operation: () => Promise<void>) => Promise<void>
  balance: number
  currency: string
  locale: string
  labels: RedeemPointsToCartLabels
  /** The cart with the voucher on it, and the header's count. */
  onApplied: (_cart: CartModel, _itemCount: number) => void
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
    setVoucher(undefined)
    const key = attempt.current
    const operation = async () => {
      const answer = await redeemPointsForCart(points, key)
      if (answer.ok) {
        attempt.current = null
        setBalance(answer.pointsBalance)
        onApplied(answer.cart, answer.itemCount)
        return
      }
      if (answer.reason === 'apply_failed') {
        attempt.current = null
        setBalance(answer.pointsBalance)
        setVoucher(answer.voucherCode)
        return
      }
      // A request that failed keeps its key: a retry replays, never re-spends.
      if (answer.redeemReason !== 'failed') attempt.current = null
      setError(answer.message || labels.failed)
    }
    try {
      if (run) await run(operation)
      else await operation()
    } catch {
      setError(labels.failed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-testid="redeem-points-to-cart" className="flex flex-col gap-3">
      {/* SF 12 task 2: the loyalty write a support view may not make. */}
      <Requires action="credit.redeemPointsToCart" mode="hide" explain>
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
      {voucher ? (
        <p
          role="status"
          data-testid="redeem-points-voucher"
          className="rounded-md bg-muted px-3 py-2 text-body-sm"
        >
          {labels.applyFailed.replaceAll('{code}', voucher)}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-caption text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
