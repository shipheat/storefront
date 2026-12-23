'use client'

import type { TaxCorrectionView } from '@paakd/actions/tax'
import { TaxBreakdown, type TaxBreakdownLabels } from '@paakd/design'
import { cachedNumberFormat } from '@paakd/design/intl-cache'

/**
 * tax-correction.tsx — the tax on a return or an exchange, as the shop stored
 * it (integrate-tax-providers task 30).
 *
 * Every figure is the server's decimal text, formatted and never added up:
 * the VAT credited back at the rates the shopper paid, the delivery refunded
 * with it (or that it is not), what is credited in all and, for an exchange,
 * the replacement's accepted tax through the shared `TaxBreakdown`. The credit
 * note has its own line, apart from the refund: a credit note still being
 * prepared is not a refund being held, and the page says each in its own
 * words.
 */

export interface TaxCorrectionLabels {
  returnHeading: string
  exchangeHeading: string
  /** The leg going back, on an exchange. */
  sentBack: string
  /** The replacement's leg, on an exchange. */
  replacement: string
  credit: string
  /** Under the credit: it is at the sale's rates. */
  creditNote: string
  creditTotal: string
  delivery: string
  deliveryNone: string
  creditNotePending: string
  creditNoteIssued: string
  creditNoteAttention: string
}

export const defaultTaxCorrectionLabels: TaxCorrectionLabels = {
  returnHeading: 'VAT on this return',
  exchangeHeading: 'VAT on this exchange',
  sentBack: 'What you send back',
  replacement: 'Your replacement',
  credit: 'VAT credited back',
  creditNote: 'At the rates you paid when you ordered.',
  creditTotal: 'Credited, including VAT',
  delivery: 'Delivery refunded',
  deliveryNone: 'Not refunded',
  creditNotePending: 'Your credit note is being prepared.',
  creditNoteIssued: 'Your credit note has been issued.',
  creditNoteAttention:
    'Your credit note is taking longer than usual. The shop is looking into it.',
}

/** Translate's shape, for the `returns` namespace's `tax.*` words. */
type Translate = (key: string) => string

export const taxCorrectionLabels = (t: Translate): TaxCorrectionLabels => ({
  returnHeading: t('tax.returnHeading'),
  exchangeHeading: t('tax.exchangeHeading'),
  sentBack: t('tax.sentBack'),
  replacement: t('tax.replacement'),
  credit: t('tax.credit'),
  creditNote: t('tax.creditNote'),
  creditTotal: t('tax.creditTotal'),
  delivery: t('tax.delivery'),
  deliveryNone: t('tax.deliveryNone'),
  creditNotePending: t('tax.creditNotePending'),
  creditNoteIssued: t('tax.creditNoteIssued'),
  creditNoteAttention: t('tax.creditNoteAttention'),
})

const money = (amount: string, currency: string, locale: string) =>
  cachedNumberFormat(locale, {
    style: 'currency',
    currency: currency || 'EUR',
  }).format(amount as Intl.StringNumericLiteral)

function Row({
  id,
  label,
  value,
  note,
}: {
  id: string
  label: string
  value: string
  note?: string
}) {
  return (
    <div data-testid={`tax-correction-${id}`} className="flex flex-col">
      <div className="flex items-baseline justify-between gap-4 text-body">
        <span className="text-muted-foreground">{label}</span>
        <span className="text-right tabular-nums">{value}</span>
      </div>
      {note ? (
        <span className="text-body-sm text-muted-foreground">{note}</span>
      ) : null}
    </div>
  )
}

export interface TaxCorrectionSummaryProps {
  kind: 'return' | 'exchange'
  correction: TaxCorrectionView
  locale: string
  labels?: Partial<TaxCorrectionLabels>
  /** The replacement leg's words (`TaxBreakdown`), on an exchange. */
  breakdownLabels?: Partial<TaxBreakdownLabels>
}

export function TaxCorrectionSummary({
  kind,
  correction,
  locale,
  labels,
  breakdownLabels,
}: TaxCorrectionSummaryProps) {
  const l = { ...defaultTaxCorrectionLabels, ...labels }
  const format = (amount: string) => money(amount, correction.currency, locale)
  const note =
    correction.creditNote === 'pending'
      ? { id: 'pending', text: l.creditNotePending }
      : correction.creditNote === 'issued'
        ? { id: 'issued', text: l.creditNoteIssued }
        : correction.creditNote === 'needs_attention'
          ? { id: 'attention', text: l.creditNoteAttention }
          : undefined
  const headingId = `tax-correction-${kind}-heading`

  return (
    <section
      aria-labelledby={headingId}
      data-testid="tax-correction"
      data-status={correction.status}
      className="flex flex-col gap-3 rounded-md border p-4"
    >
      <h3 id={headingId} className="text-body font-medium">
        {kind === 'exchange' ? l.exchangeHeading : l.returnHeading}
      </h3>
      {kind === 'exchange' ? (
        <h4 className="text-body-sm font-medium">{l.sentBack}</h4>
      ) : null}
      <Row
        id="credit"
        label={l.credit}
        value={format(correction.credit.tax)}
        note={l.creditNote}
      />
      <Row
        id="delivery"
        label={l.delivery}
        value={
          correction.deliveryRefunded
            ? format(correction.deliveryCredit.gross)
            : l.deliveryNone
        }
      />
      <Row
        id="total"
        label={l.creditTotal}
        value={format(correction.credit.gross)}
      />
      {kind === 'exchange' && correction.replacement ? (
        <div
          data-testid="tax-correction-replacement"
          className="flex flex-col gap-2 border-t pt-3"
        >
          <h4 className="text-body-sm font-medium">{l.replacement}</h4>
          <TaxBreakdown
            breakdown={correction.replacement}
            locale={locale}
            announce={false}
            {...(breakdownLabels ? { labels: breakdownLabels } : {})}
          />
        </div>
      ) : null}
      {note ? (
        <p data-testid={`tax-credit-note-${note.id}`} className="text-body-sm">
          {note.text}
        </p>
      ) : null}
    </section>
  )
}
