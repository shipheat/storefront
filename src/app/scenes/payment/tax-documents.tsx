'use client'

import { orderTaxDocuments, type ReceiptSelector } from '@paakd/actions'
import type { OrderTaxDocumentView } from '@paakd/actions/tax'
import { Button } from '@paakd/design'
import * as React from 'react'
import { RECEIPT_LINKS_LAST_MS } from './receipt-button'

/**
 * tax-documents.tsx — an order's VAT invoices and credit notes on the
 * confirmation, the account's order and a guest's tracked order
 * (integrate-tax-providers task 30).
 *
 * Asked for on the click, as the receipt is: the proof is the receipt's (the
 * owner's session with the order id, a guest's order number and email), the
 * request names no document, and each issued document links to the shop's
 * own archived copy through a short-lived link — never a provider's address.
 * A document still being prepared says so in its own words, apart from any
 * refund the page shows; one not issued is left out.
 */

export interface TaxDocumentLabels {
  show: string
  opening: string
  failed: string
  none: string
  /** `{number}` is filled in; the `…Plain` words when there is none. */
  invoice: string
  invoicePlain: string
  creditNote: string
  creditNotePlain: string
  /** An issued document with no copy to offer here. */
  noCopy: string
  invoicePending: string
  creditNotePending: string
  invoiceAttention: string
  creditNoteAttention: string
}

export interface TaxDocumentsProps {
  selector: ReceiptSelector
  labels: TaxDocumentLabels
}

function name(document: OrderTaxDocumentView, labels: TaxDocumentLabels) {
  const number = document.state === 'issued' ? document.number : undefined
  if (document.kind === 'credit_note') {
    return number
      ? labels.creditNote.replaceAll('{number}', number)
      : labels.creditNotePlain
  }
  return number
    ? labels.invoice.replaceAll('{number}', number)
    : labels.invoicePlain
}

function Line({
  document,
  labels,
}: {
  document: OrderTaxDocumentView
  labels: TaxDocumentLabels
}) {
  const invoice = document.kind === 'invoice'
  switch (document.state) {
    case 'issued':
      return document.href ? (
        <Button asChild variant="outline" className="self-start">
          <a
            href={document.href}
            download={invoice ? 'vat-invoice.pdf' : 'credit-note.pdf'}
            data-testid={`tax-document-${document.kind}-link`}
          >
            {name(document, labels)}
          </a>
        </Button>
      ) : (
        <p
          className="text-body-sm"
          data-testid={`tax-document-${document.kind}-issued`}
        >
          {name(document, labels)} · {labels.noCopy}
        </p>
      )
    case 'pending':
      return (
        <p
          className="text-body-sm"
          data-testid={`tax-document-${document.kind}-pending`}
        >
          {invoice ? labels.invoicePending : labels.creditNotePending}
        </p>
      )
    case 'needs_attention':
      return (
        <p
          className="text-body-sm"
          data-testid={`tax-document-${document.kind}-attention`}
        >
          {invoice ? labels.invoiceAttention : labels.creditNoteAttention}
        </p>
      )
    default:
      return null
  }
}

export function TaxDocuments({ selector, labels }: TaxDocumentsProps) {
  const [busy, setBusy] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const [documents, setDocuments] = React.useState<OrderTaxDocumentView[]>()

  // The links go before the server's do, as the receipt's: the button is
  // back, and asks again.
  React.useEffect(() => {
    if (!documents) return
    const expiry = window.setTimeout(
      () => setDocuments(undefined),
      RECEIPT_LINKS_LAST_MS
    )
    return () => window.clearTimeout(expiry)
  }, [documents])

  const ask = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const result = await orderTaxDocuments(selector)
      if (!result.ok) {
        setFailed(true)
        return
      }
      setDocuments(
        result.documents.filter(document => document.state !== 'not_issued')
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-testid="order-tax-documents" className="flex flex-col gap-2">
      {documents ? (
        documents.length === 0 ? (
          <p className="text-body-sm" data-testid="tax-documents-none">
            {labels.none}
          </p>
        ) : (
          <ul className="flex flex-col gap-2" aria-live="polite">
            {documents.map(document => (
              <li key={document.id} className="flex flex-col">
                <Line document={document} labels={labels} />
              </li>
            ))}
          </ul>
        )
      ) : (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={busy}
          data-testid="order-tax-documents-show"
          onClick={() => void ask()}
        >
          {busy ? labels.opening : labels.show}
        </Button>
      )}
      {failed ? (
        <p role="alert" className="text-body-sm text-destructive">
          {labels.failed}
        </p>
      ) : null}
    </div>
  )
}
