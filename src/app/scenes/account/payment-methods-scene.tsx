'use client'

import {
  removePaymentMethod,
  setDefaultPaymentMethod,
  type SavedPaymentMethodsResult,
} from '@paakd/actions'
import { PaymentMethodList, type SavedPaymentMethodModel } from '@paakd/design'
import * as React from 'react'

/**
 * payment-methods-scene.tsx — the cards on the shopper's account (SF 10 task
 * 3, Phase 90) on DS 20's `PaymentMethodList`. A card is added by ticking
 * "save this card" at checkout; here it is made the default or removed, and
 * each change redraws from the list the server answers.
 */

export interface PaymentMethodsLabels {
  heading: string
  empty: string
  failed: string
}

export interface PaymentMethodsSceneProps {
  methods: SavedPaymentMethodModel[]
  now: string
  labels: PaymentMethodsLabels
}

export function PaymentMethodsScene({
  methods: initial,
  now,
  labels,
}: PaymentMethodsSceneProps) {
  const [methods, setMethods] = React.useState(initial)
  const [busy, setBusy] = React.useState(false)
  const [failed, setFailed] = React.useState(false)

  const change = async (call: () => Promise<SavedPaymentMethodsResult>) => {
    setBusy(true)
    setFailed(false)
    try {
      const result = await call()
      if (result.ok) setMethods(result.methods)
      else setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      data-testid="account-payment-methods"
      className="flex flex-col gap-4"
    >
      <h2 className="text-h4">{labels.heading}</h2>
      <PaymentMethodList
        methods={methods}
        now={now}
        busy={busy}
        labels={{ empty: labels.empty }}
        onSetDefault={id => void change(() => setDefaultPaymentMethod(id))}
        onRemove={id => void change(() => removePaymentMethod(id))}
      />
      {failed ? (
        <p role="alert" className="text-body-sm text-destructive">
          {labels.failed}
        </p>
      ) : null}
    </section>
  )
}
