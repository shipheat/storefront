import type { AmountDueModel, TransferInstructionsModel } from '@paakd/design'

import type { TransferPaymentModel } from '../payment/transfer-payment'

/**
 * order-transfer.ts — an order awaiting a bank transfer (SF 10 task 2) as the
 * account's order page draws it on the design system (SF 16 task 9): DS 24's
 * `TransferInstructions` when there are bank details and a reference to
 * quote, else the amount still owed on `AmountDuePanel`, with the online pay
 * page when there is one.
 */
export type TransferView =
  | {
      kind: 'instructions'
      model: TransferInstructionsModel
      paid: boolean
      payHref?: string
    }
  | { kind: 'due'; model: AmountDueModel; payHref?: string }

export function toTransferView(payment: TransferPaymentModel): TransferView {
  const { outstanding, instructions, reference } = payment
  const pay = payment.payHref ? { payHref: payment.payHref } : {}
  if (payment.state === 'paid') {
    // `TransferInstructions` reads only its `paid` words then.
    return {
      kind: 'instructions',
      paid: true,
      model: {
        payee: instructions?.accountHolder ?? '',
        iban: instructions?.iban ?? '',
        reference: reference ?? '',
        amountMinor: Math.max(0, outstanding.amountMinor),
        currency: outstanding.currency,
      },
    }
  }
  if (!instructions || !reference) {
    return { kind: 'due', model: outstanding, ...pay }
  }
  return {
    kind: 'instructions',
    paid: false,
    model: {
      payee: instructions.accountHolder,
      iban: instructions.iban,
      ...(instructions.bic ? { bic: instructions.bic } : {}),
      ...(instructions.bankName ? { bankName: instructions.bankName } : {}),
      reference,
      amountMinor: outstanding.amountMinor,
      currency: outstanding.currency,
      ...(payment.dueAt ? { dueBy: payment.dueAt } : {}),
    },
    ...pay,
  }
}
