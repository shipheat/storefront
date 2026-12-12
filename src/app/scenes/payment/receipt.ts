import type { ReceiptLabels } from './receipt-button'
import type { TaxDocumentLabels } from './tax-documents'

/**
 * receipt.ts — when an order has a receipt to offer, and its words (SF 10
 * task 4). Not the client button's module: server pages use both.
 *
 * An order still waiting for its money — a bank transfer not yet (fully)
 * received — has no receipt yet; every other order offers one, asked for on
 * the click.
 */

const UNPAID = new Set([
  'awaiting',
  'not_paid',
  'partially_captured',
  'requires_action',
])

export function receiptAvailable(paymentStatus: string | undefined): boolean {
  return !UNPAID.has((paymentStatus ?? '').toLowerCase())
}

type Translate = (_key: string) => string

export const receiptLabels = (t: Translate): ReceiptLabels => ({
  download: t('payments:receipt.download'),
  opening: t('payments:receipt.opening'),
  failed: t('payments:receipt.failed'),
  open: t('payments:receipt.open'),
  openCreditNote: t('payments:receipt.openCreditNote'),
})

/** Integrate-tax-providers task 30: the VAT invoices' and credit notes' words. */
export const taxDocumentLabels = (t: Translate): TaxDocumentLabels => ({
  show: t('payments:taxDocuments.show'),
  opening: t('payments:taxDocuments.opening'),
  failed: t('payments:taxDocuments.failed'),
  none: t('payments:taxDocuments.none'),
  invoice: t('payments:taxDocuments.invoice'),
  invoicePlain: t('payments:taxDocuments.invoicePlain'),
  creditNote: t('payments:taxDocuments.creditNote'),
  creditNotePlain: t('payments:taxDocuments.creditNotePlain'),
  noCopy: t('payments:taxDocuments.noCopy'),
  invoicePending: t('payments:taxDocuments.invoicePending'),
  creditNotePending: t('payments:taxDocuments.creditNotePending'),
  invoiceAttention: t('payments:taxDocuments.invoiceAttention'),
  creditNoteAttention: t('payments:taxDocuments.creditNoteAttention'),
})
