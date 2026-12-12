'use client'

/**
 * store-credit-toggle.tsx — the customer's store credit on or off the cart
 * (SF Phase 7, task 4), in the cart summary and on the payment step.
 *
 * One switch: on puts the whole usable balance on the cart, up to what it
 * owes (`ApplyStoreCredit` takes no amount from here); off takes it back.
 * Nothing is debited until checkout. The answer is the cart, so the totals
 * follow the service's; a refusal keeps the switch where it was and gets the
 * shop's words.
 */

import type { StoreCreditFailureReason } from '@paakd/actions'
import { formatPrice, Label, Switch } from '@paakd/design'
import { useId, useState } from 'react'
import type { StorefrontCartModel } from './adapters'
import {
  applyStoreCreditToCart,
  removeStoreCreditFromCart,
} from './credit-actions'

export interface StoreCreditToggleLabels {
  /** `{amount}` is the balance. */
  toggle: string
  /** `{amount}` is what the cart took. */
  applied: string
  failed: (_reason: StoreCreditFailureReason) => string
}

export function StoreCreditToggle({
  balance,
  applied,
  locale,
  labels,
  onChange,
  run,
}: {
  run?: (operation: () => Promise<void>) => Promise<void>
  balance: { amountMinor: number; currency: string }
  /** The credit already on the cart, when it is. */
  applied?: { amountMinor: number; currency: string }
  locale: string
  labels: StoreCreditToggleLabels
  /** The cart as the service answered, and the header's count. */
  onChange: (_cart: StorefrontCartModel, _itemCount: number) => void
}) {
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const flip = async (on: boolean) => {
    if (busy) return
    setBusy(true)
    setError(undefined)
    try {
      const operation = async () => {
        const answer = on
          ? await applyStoreCreditToCart()
          : await removeStoreCreditFromCart()
        if (answer.ok) onChange(answer.cart, answer.itemCount)
        else setError(labels.failed(answer.reason))
      }
      if (run) await run(operation)
      else await operation()
    } catch {
      setError(labels.failed('unreachable'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-testid="store-credit-toggle" className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <Switch
          id={id}
          checked={Boolean(applied)}
          disabled={busy}
          onCheckedChange={checked => void flip(checked === true)}
        />
        <Label htmlFor={id} className="font-normal">
          {labels.toggle.replaceAll('{amount}', formatPrice(balance, locale))}
        </Label>
      </div>
      {applied ? (
        <p className="text-body-sm text-muted-foreground">
          {labels.applied.replaceAll('{amount}', formatPrice(applied, locale))}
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
