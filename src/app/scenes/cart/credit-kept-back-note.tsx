import { formatPrice } from '@paakd/design'

/**
 * credit-kept-back-note.tsx — integrate-tax-providers task 39 (PRD-Q38).
 *
 * A gift card or store credit that would leave the card less than its
 * provider's minimum (Stripe: €0.50) covers a little less instead, and the
 * rest stays on the card or account. This line says so, in the shop's words,
 * beside the credit it is about. It is a polite live region: it appears after
 * the shopper applies the credit and is read out without taking the focus.
 * Body text on the page's own background, so it keeps the theme's AA
 * contrast.
 */

type Money = { amountMinor: number; currency: string }

export interface CreditKeptBackNoteProps {
  keptBack: { kept: Money; minimum: Money }
  locale: string
  /** The shop's sentence; `{kept}` and `{minimum}` are filled with money. */
  label: string
}

export function CreditKeptBackNote({
  keptBack,
  locale,
  label,
}: CreditKeptBackNoteProps) {
  const text = label
    .replace('{kept}', formatPrice(keptBack.kept, locale))
    .replace('{minimum}', formatPrice(keptBack.minimum, locale))
  return (
    <p
      data-testid="credit-kept-back"
      role="status"
      className="text-body-sm text-foreground"
    >
      {text}
    </p>
  )
}
