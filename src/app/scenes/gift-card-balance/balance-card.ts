import type { GiftCardBalanceResult } from '@paakd/actions'
import type { GiftCardBalanceModel } from '@paakd/design'

/**
 * balance-card.ts — `checkGiftCardBalance`'s `found` as the design system's
 * `GiftCardBalanceModel` (SF 3 task 11).
 *
 * Not a `'use server'` module: sync helpers only.
 */

/**
 * "•••• 4242": the design system never shows a whole code it was not given,
 * and the app is what masks it. Upper-cased, because that is how the server
 * reads a code and how it is printed on the card.
 */
export function maskGiftCardCode(code: string): string {
  return `•••• ${code.trim().toUpperCase().slice(-4)}`
}

/**
 * `balanceMinor` is already minor units — the action converted the wire's
 * major-unit decimal once, from its digits.
 *
 * `customers/v1 CheckGiftCardBalance` answers the balance, its currency and
 * the expiry "and nothing else" (Phase 88), while the model requires an
 * `initialValue`. It is given the balance, and the scene relabels the card's
 * "originally" line so that no original value is claimed.
 */
export function toBalanceCard(
  found: Extract<GiftCardBalanceResult, { status: 'found' }>,
  code: string
): GiftCardBalanceModel {
  const balance = {
    amountMinor: found.balanceMinor,
    currency: found.currencyCode,
  }
  return {
    id: 'gift-card-balance',
    code: maskGiftCardCode(code),
    initialValue: balance,
    balance,
    // The server answers only for an enabled, started, unexpired card.
    enabled: true,
    ...(found.validUntil ? { validUntil: found.validUntil } : {}),
  }
}
