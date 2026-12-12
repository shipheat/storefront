import { orderPayment, type OrderPaymentView } from '@paakd/actions'
import { hosted } from '@app/lib/hosted'
import type {
  TransferInstructionsLabels,
  TransferInstructionsModel,
} from '@paakd/design'

/**
 * transfer-payment.ts — an order awaiting a bank transfer, as the storefront
 * shows it (SF 10 task 2, Phase 112).
 *
 * The confirmation and the account's order read it on the server with the pay
 * token the order itself carries (`Order.pay_token`, only on the shopper's own
 * reads); the pay page reads it with the token from the mailed link. The
 * model is plain data, so it crosses into client scenes as it is.
 */

export interface TransferPaymentModel {
  /** `owed`: something is still to pay; `paid`: paid, or secured online. */
  state: 'owed' | 'paid'
  outstanding: { amountMinor: number; currency: string }
  /** ISO. */
  dueAt?: string
  reference?: string
  instructions?: {
    accountHolder: string
    iban: string
    bic?: string
    bankName?: string
  }
  /** The pay page, when there is a way to pay online instead. */
  payHref?: string
}

/** Payment statuses in which nothing more is asked of the shopper. */
const SETTLED = new Set(['authorized', 'captured'])

/** The pay page's address; the token is the link's only proof. */
export function payHref(lang: string, orderId: string, token: string): string {
  const url = new URL(hosted(`/checkout/pay/${encodeURIComponent(orderId)}`, lang))
  url.searchParams.set('t', token)
  return url.toString()
}

export function toTransferPayment(
  view: OrderPaymentView,
  pay?: string
): TransferPaymentModel {
  const paid = SETTLED.has(view.status) || view.outstandingMinor <= 0
  return {
    state: paid ? 'paid' : 'owed',
    outstanding: {
      amountMinor: view.outstandingMinor,
      currency: view.currency,
    },
    ...(view.dueAt ? { dueAt: view.dueAt } : {}),
    ...(view.reference ? { reference: view.reference } : {}),
    ...(!paid && view.instructions ? { instructions: view.instructions } : {}),
    ...(!paid && pay && view.methods.length > 0 ? { payHref: pay } : {}),
  }
}

/**
 * The block for an order read on the server, or nothing for an order paid at
 * checkout (no payment date or no token on it) or one the read cannot find.
 */
export async function readTransferPayment(input: {
  lang: string
  orderId: string | undefined
  token: string | undefined
  awaitingPayment: boolean
}): Promise<TransferPaymentModel | undefined> {
  const { lang, orderId, token, awaitingPayment } = input
  if (!awaitingPayment || !orderId || !token) return undefined
  const read = await orderPayment(orderId, token)
  if (!read.ok) return undefined
  return toTransferPayment(read.value, payHref(lang, orderId, token))
}

export interface TransferLabels {
  heading: string
  intro: string
  amount: string
  dueBy: string
  accountHolder: string
  iban: string
  bic: string
  bankName: string
  reference: string
  useReference: string
  payOnline: string
  paid: string
  /** SF 16 task 8: the copy buttons' names; `{label}` is the field's. */
  copy: string
  copied: string
}

type Translate = (_key: string) => string

const k = (key: string) => `payments:transfer.${key}`

export const transferLabels = (t: Translate): TransferLabels => ({
  heading: t(k('heading')),
  intro: t(k('intro')),
  amount: t(k('amount')),
  dueBy: t(k('dueBy')),
  accountHolder: t(k('accountHolder')),
  iban: t(k('iban')),
  bic: t(k('bic')),
  bankName: t(k('bankName')),
  reference: t(k('reference')),
  useReference: t(k('useReference')),
  payOnline: t(k('payOnline')),
  paid: t(k('paid')),
  copy: t(k('copy')),
  copied: t(k('copied')),
})

/**
 * SF 16 task 8: the design system's `TransferInstructions` model, from the
 * storefront's. `undefined` while there is nothing to transfer to — no bank
 * details or no reference on the order — and for a paid order, which the
 * block shows as paid without one.
 */
export function toTransferInstructionsModel(
  payment: TransferPaymentModel
): TransferInstructionsModel | undefined {
  const { instructions, reference } = payment
  if (!instructions?.accountHolder || !instructions.iban || !reference) {
    return undefined
  }
  return {
    payee: instructions.accountHolder,
    iban: instructions.iban,
    ...(instructions.bic ? { bic: instructions.bic } : {}),
    ...(instructions.bankName ? { bankName: instructions.bankName } : {}),
    reference,
    amountMinor: payment.outstanding.amountMinor,
    currency: payment.outstanding.currency,
    ...(payment.dueAt ? { dueBy: payment.dueAt } : {}),
  }
}

/** The block's words, from the storefront's (`accountHolder` is its payee). */
export function toTransferInstructionsLabels(
  labels: TransferLabels
): TransferInstructionsLabels {
  const { accountHolder, ...rest } = labels
  return { ...rest, payee: accountHolder }
}
