'use client'

import { orderReceipt, type ReceiptSelector } from '@paakd/actions'
import { Button } from '@paakd/design'
import * as React from 'react'

/**
 * receipt-button.tsx — "Download receipt" on the confirmation, the account's
 * order and a guest's tracked order (SF 10 task 4, Phase 90). The link is
 * short-lived, so it is asked for on the click; nothing is rendered ahead.
 *
 * The server resolves a short-lived PDF link on demand. The resolved links are
 * downloads, so browsers do not try to render the receipt as an HTML page or
 * block a delayed new tab after the server action returns.
 */

export interface ReceiptLabels {
  download: string
  opening: string
  failed: string
  /** The link to the receipt, once the server has answered. */
  open: string
  /** The link to the order's credit note, when it has one. */
  openCreditNote: string
}

export interface ReceiptButtonProps {
  selector: ReceiptSelector
  labels: ReceiptLabels
}

/**
 * How long the links stay on the page. The server's last an hour
 * (`orderDocumentTTL`); ours go sooner, so a tab left open never offers a
 * link that has stopped working — the button is back, and asks again.
 */
export const RECEIPT_LINKS_LAST_MS = 50 * 60 * 1000

interface ReceiptLinks {
  url: string
  creditNoteUrl?: string
}

export function ReceiptButton({ selector, labels }: ReceiptButtonProps) {
  const [busy, setBusy] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const [links, setLinks] = React.useState<ReceiptLinks>()
  const receipt = React.useRef<React.ComponentRef<'a'>>(null)

  // The shopper asked for the receipt: the link takes the focus the button
  // had, so the next press is one key away, and it goes before it expires.
  React.useEffect(() => {
    if (!links) return
    receipt.current?.focus()
    const expiry = window.setTimeout(
      () => setLinks(undefined),
      RECEIPT_LINKS_LAST_MS
    )
    return () => window.clearTimeout(expiry)
  }, [links])

  const ask = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const result = await orderReceipt(selector)
      if (!result.ok) {
        setFailed(true)
        return
      }
      setLinks({
        url: result.url,
        ...(result.creditNoteUrl
          ? { creditNoteUrl: result.creditNoteUrl }
          : {}),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-testid="order-receipt" className="flex flex-col gap-1">
      {links ? (
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a
              ref={receipt}
              href={links.url}
              download="receipt.pdf"
              data-testid="order-receipt-link"
            >
              {labels.open}
            </a>
          </Button>
          {links.creditNoteUrl ? (
            <Button asChild variant="outline">
              <a
                href={links.creditNoteUrl}
                download="credit-note.pdf"
                data-testid="order-credit-note-link"
              >
                {labels.openCreditNote}
              </a>
            </Button>
          ) : null}
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={busy}
          data-testid="order-receipt-download"
          onClick={() => void ask()}
        >
          {busy ? labels.opening : labels.download}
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
