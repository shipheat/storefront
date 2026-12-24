'use client'

import {
  approveMyOrderEditAction,
  prepareMyOrderEditPaymentAction,
  rejectMyOrderEditAction,
  type CheckoutPaymentProvider,
  type MyOrderEditPaymentSession,
} from '@paakd/actions'
import {
  Button,
  OrderEditDecision as OrderEditDecisionPanel,
  type OrderEditDecisionModel as OrderEditDecisionView,
} from '@paakd/design'
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js'
import { loadStripe, type Stripe } from '@stripe/stripe-js'
import useTranslation from 'next-translate/useTranslation'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { decimalToMinor, type OrderEditDecisionModel } from '../order-adapters'
import { cachedNumberFormat } from '@paakd/design/intl-cache'

export interface OrderEditDecisionProps {
  edit: OrderEditDecisionModel
  providers: CheckoutPaymentProvider[]
}

const stripes = new Map<string, Promise<Stripe | null>>()
function stripeFor(key: string): Promise<Stripe | null> {
  let stripe = stripes.get(key)
  if (!stripe) {
    stripe = loadStripe(key)
    stripes.set(key, stripe)
  }
  return stripe
}

function PaymentAction({
  busy,
  onComplete,
  onRefusal,
  label,
}: {
  busy: boolean
  onComplete: () => Promise<void>
  onRefusal: () => void
  label: string
}) {
  const stripe = useStripe()
  const elements = useElements()
  const [confirming, setConfirming] = React.useState(false)

  return (
    <div className="flex flex-col gap-4">
      <PaymentElement />
      <Button
        disabled={busy || confirming || !stripe || !elements}
        onClick={async () => {
          if (!stripe || !elements) return
          setConfirming(true)
          try {
            const result = await stripe.confirmPayment({
              elements,
              redirect: 'if_required',
            })
            if (result.error) {
              onRefusal()
              return
            }
            await onComplete()
          } catch {
            onRefusal()
          } finally {
            setConfirming(false)
          }
        }}
      >
        {label}
      </Button>
    </div>
  )
}

/** Minor-unit digits of a currency (2 for EUR, 0 for JPY). */
function digitsOf(currency: string): number {
  try {
    return (
      cachedNumberFormat('en', {
        style: 'currency',
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2
    )
  } catch {
    return 2
  }
}

/**
 * The persisted preview as DS 24's `OrderEditDecision` reads it: minor units
 * from the decimals the server wrote (never recalculated), and the providers
 * as the ways to pay — only when there is something to pay.
 */
export function toOrderEditView(
  edit: OrderEditDecisionModel,
  providers: CheckoutPaymentProvider[]
): OrderEditDecisionView {
  const digits = digitsOf(edit.currency)
  const money = (decimal: string) => ({
    amountMinor: decimalToMinor(decimal, digits),
    currency: edit.currency,
  })
  const difference = money(edit.preview.differenceDue)
  return {
    changes: edit.changes.map(change => ({
      id: change.id,
      title: change.title,
      quantityBefore: change.quantityBefore,
      quantityAfter: change.quantityAfter,
    })),
    totals: {
      subtotal: money(edit.preview.subtotal),
      discount: money(edit.preview.discountTotal),
      shipping: money(edit.preview.shippingTotal),
      tax: money(edit.preview.taxTotal),
      total: money(edit.preview.total),
    },
    difference,
    methods:
      difference.amountMinor > 0
        ? providers.map(provider => ({ id: provider.id, label: provider.name }))
        : [],
  }
}

export function OrderEditDecision({ edit, providers }: OrderEditDecisionProps) {
  const { t, lang } = useTranslation('account')
  const router = useRouter()
  const [session, setSession] = React.useState<MyOrderEditPaymentSession>()
  const [sessionProvider, setSessionProvider] =
    React.useState<CheckoutPaymentProvider>()
  const [busy, setBusy] = React.useState(false)
  const [refused, setRefused] = React.useState(false)
  const view = toOrderEditView(edit, providers)
  const positiveDifference = view.difference.amountMinor > 0

  const approve = async (paymentSessionId?: string) => {
    setBusy(true)
    setRefused(false)
    const result = await approveMyOrderEditAction(edit.id, paymentSessionId)
    setBusy(false)
    if (!result.ok) {
      setRefused(true)
      return
    }
    router.refresh()
  }

  const startApproval = async (providerId: string | undefined) => {
    if (!positiveDifference) {
      await approve()
      return
    }
    const provider = providers.find(candidate => candidate.id === providerId)
    if (!provider) {
      setRefused(true)
      return
    }
    setBusy(true)
    setRefused(false)
    const prepared = await prepareMyOrderEditPaymentAction(edit.id, provider.id)
    setBusy(false)
    if (!prepared.ok) {
      setRefused(true)
      return
    }
    if (prepared.session.clientSecret) {
      setSessionProvider(provider)
      setSession(prepared.session)
      return
    }
    await approve(prepared.session.id)
  }

  const reject = async () => {
    setBusy(true)
    setRefused(false)
    const result = await rejectMyOrderEditAction(edit.id)
    setBusy(false)
    if (!result.ok) {
      setRefused(true)
      return
    }
    router.refresh()
  }

  if (edit.status === 'processing') {
    return <p role="status">{t('orderEdit.pending')}</p>
  }
  if (edit.status !== 'requested') return null

  const paymentSlot =
    session?.clientSecret && sessionProvider?.config.publishableKey ? (
      <Elements
        stripe={stripeFor(sessionProvider.config.publishableKey)}
        options={{ clientSecret: session.clientSecret }}
      >
        <PaymentAction
          busy={busy}
          label={t('orderEdit.completePayment')}
          onRefusal={() => setRefused(true)}
          onComplete={() => approve(session.id)}
        />
      </Elements>
    ) : undefined

  // SF 16 task 9: DS 24's `OrderEditDecision`, the method on the design
  // Select; Stripe's element is its payment slot once a session needs it.
  return (
    <OrderEditDecisionPanel
      model={view}
      locale={lang || 'en'}
      onAccept={method => void startApproval(method)}
      onDecline={() => void reject()}
      {...(paymentSlot ? { paymentSlot } : {})}
      // The method is settled once a payment session is open.
      busy={busy || paymentSlot !== undefined}
      {...(refused ? { error: t('orderEdit.refused') } : {})}
      labels={{
        heading: t('orderEdit.heading'),
        intro: t('orderEdit.intro'),
        subtotal: t('orderEdit.subtotal'),
        discount: t('orderEdit.discount'),
        shipping: t('orderEdit.shipping'),
        tax: t('orderEdit.tax'),
        total: t('orderEdit.total'),
        toPay: t('orderEdit.difference'),
        toRefund: t('orderEdit.toRefund'),
        noDifference: t('orderEdit.noDifference'),
        payWith: t('orderEdit.provider'),
        chooseMethod: t('orderEdit.chooseProvider'),
        methodRequired: t('orderEdit.methodRequired'),
        accept: t('orderEdit.approve'),
        decline: t('orderEdit.reject'),
      }}
    />
  )
}
