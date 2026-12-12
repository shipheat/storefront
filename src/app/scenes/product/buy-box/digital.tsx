import { Alert, AlertDescription, AlertTitle } from '@paakd/design'
import { DownloadIcon } from 'lucide-react'
import useTranslation from 'next-translate/useTranslation'

import type { BuyBoxContext, BuyBoxSlots } from './slots'

/**
 * SF 6 task 07 — how a digital product arrives: by download, as soon as the
 * payment is taken (design §5's `DigitalDeliveryNote` string pair). A note,
 * not an alert: it is read before the add, and announces nothing.
 */
export function DigitalDeliveryNote() {
  const { t } = useTranslation('common')
  return (
    <Alert role="note" data-testid="digital-delivery-note">
      <DownloadIcon aria-hidden="true" className="size-4" />
      <AlertTitle>{t('digital.note.title')}</AlertTitle>
      <AlertDescription>{t('digital.note.body')}</AlertDescription>
    </Alert>
  )
}

/**
 * SF 6 — a digital product's buy box: the plain cart row, since a download
 * needs nothing more on its line, and no delivery promise or store
 * availability — nothing is shipped.
 *
 * The note goes in `bookingSlot`, just above the cart row, so it is read
 * before the add. Not in `renderDeliveryPromise`: that place is the delivery
 * promise's (`buy-box-delivery-promise`), which a download does not have.
 */
export function digitalBuyBox(context: BuyBoxContext): BuyBoxSlots {
  return {
    onAddToCart: context.addToCart,
    bookingSlot: <DigitalDeliveryNote />,
  }
}
