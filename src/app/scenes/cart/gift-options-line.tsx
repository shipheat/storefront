'use client'

/**
 * gift-options-line.tsx — a physical line's gift options (SF Phase 7, task 6;
 * Phase 93), under the line in the cart.
 *
 * DS 20's `GiftOptionsField` draws the mark, the note and the wrap; this
 * saves them. A toggle saves at once; the note saves when the shopper stops
 * typing, so one edit is one `SetLineItemGiftOptions`. The wrap's charge
 * comes back as a companion line on the cart, so the answer is the whole
 * cart. A refusal keeps the last saved options and shows the shop's reason.
 */

import { GiftOptionsField, type GiftOptionsModel } from '@paakd/design'
import { useEffect, useRef, useState } from 'react'
import type { StorefrontCartLine, StorefrontCartModel } from './adapters'
import { saveLineGiftOptions } from './credit-actions'
import type { giftOptionsLabels } from './credit-labels'

/** How long the note rests before it is saved. */
export const MESSAGE_SAVE_DELAY_MS = 600

const optionsOf = (
  line: StorefrontCartLine,
  wrapPrice: { amountMinor: number; currency: string } | undefined
): GiftOptionsModel => ({
  isGift: line.isGift === true,
  message: line.giftMessage ?? '',
  wrapRequested: line.giftWrapRequested === true,
  wrapExcluded: line.giftWrapExcluded === true,
  ...(wrapPrice ? { wrapPrice } : {}),
})

export function GiftOptionsLine({
  line,
  wrapPrice,
  messagesEnabled = true,
  wrapEnabled = true,
  maxLength,
  locale,
  labels,
  onChange,
}: {
  line: StorefrontCartLine
  /**
   * The wrap's price: the cart's own charge for this line when it carries
   * one, else the shop's offer (B225).
   */
  wrapPrice?: { amountMinor: number; currency: string }
  /**
   * What the shop offers (B225, `getGiftOptionOffer`). Absent — the offer
   * could not be read — is everything on, and the refusal says what is not.
   */
  messagesEnabled?: boolean
  wrapEnabled?: boolean
  /** The server's cap on the note, in characters. */
  maxLength?: number
  locale: string
  labels: ReturnType<typeof giftOptionsLabels>
  onChange: (_cart: StorefrontCartModel, _itemCount: number) => void
}) {
  const [value, setValue] = useState<GiftOptionsModel>(() =>
    optionsOf(line, wrapPrice)
  )
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string>()
  const saved = useRef(optionsOf(line, wrapPrice))
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // The cart is the truth: a new answer (another line's edit, a reload)
  // replaces what is shown, unless the shopper is mid-edit on the note.
  useEffect(() => {
    const next = optionsOf(line, wrapPrice)
    saved.current = next
    setValue(current =>
      current.message !== next.message && timer.current ? current : next
    )
  }, [line, wrapPrice])

  useEffect(() => () => clearTimeout(timer.current), [])

  const save = async (next: GiftOptionsModel) => {
    setBusy(true)
    const answer = await saveLineGiftOptions({
      lineItemId: line.id,
      isGift: next.isGift,
      message: next.message,
      wrap: next.wrapRequested,
    })
    setBusy(false)
    if (answer.ok) {
      onChange(answer.cart, answer.itemCount)
      return
    }
    // A line that cannot be a gift at all shows only the reason (the field's
    // own way); any other refusal keeps the controls, and the last saved
    // options, with the reason under them.
    if (answer.reason !== 'unreachable' && FINAL_REASONS.has(answer.reason)) {
      setValue({ ...saved.current, refusedReason: answer.reason })
      return
    }
    setValue(saved.current)
    setRefusal(
      answer.reason === 'unreachable'
        ? answer.message
        : labels.reasons[answer.reason]
    )
  }

  const change = (next: GiftOptionsModel) => {
    const { refusedReason: _cleared, ...clean } = next
    setValue(clean)
    setRefusal(undefined)
    const toggled =
      clean.isGift !== value.isGift ||
      clean.wrapRequested !== value.wrapRequested
    clearTimeout(timer.current)
    timer.current = undefined
    if (toggled) {
      void save(clean)
      return
    }
    timer.current = setTimeout(() => {
      timer.current = undefined
      void save(clean)
    }, MESSAGE_SAVE_DELAY_MS)
  }

  return (
    <div className="flex flex-col gap-2">
      <GiftOptionsField
        value={value}
        onChange={change}
        locale={locale}
        messagesEnabled={messagesEnabled}
        wrapEnabled={wrapEnabled && !value.wrapExcluded}
        {...(maxLength ? { maxLength } : {})}
        disabled={busy}
        labels={labels}
      />
      {refusal ? (
        <p role="alert" className="text-caption text-destructive">
          {refusal}
        </p>
      ) : null}
    </div>
  )
}

/** Refusals no change of the options can get past: the field shows only these. */
const FINAL_REASONS = new Set(['gift_options_unavailable', 'gift_options_kind'])
