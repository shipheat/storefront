'use server'

/**
 * credit-actions.ts — spending a gift card, answered with the cart it made
 * (SF Phase 7, task 2).
 *
 * Each wrapper calls `@paakd/actions` and maps the cart `cart/v1` returned
 * into the design system's `CartModel` on the server, as `line-actions.ts`
 * does for the line edits, so the cart page and the checkout render the
 * service's totals after every change. A refusal keeps its reason: the scene
 * puts the shop's words to it (`credit-labels.ts`), never the code. Never
 * throws.
 */

import {
  applyGiftCard,
  applyStoreCredit,
  cartItemCount,
  redeemPointsToCart,
  removeGiftCard,
  removeStoreCredit,
  setLineGiftOptions,
  type GiftCardRedeemFailureReason,
  type GiftOptionReason,
  type LineGiftOptionsInput,
  type GiftCardRedeemResult,
  type RedeemPointsToCartResult,
  type StoreCreditFailureReason,
  type StoreCreditResult,
} from '@paakd/actions'
import {
  toCartModel,
  type StorefrontCartModel,
  type WireCart,
} from './adapters'
import { requestLang } from '../../lib/request-lang'

export type CreditActionResult =
  | {
      ok: true
      cart: StorefrontCartModel
      /** The items the header counts, computed here on the server (SF 4). */
      itemCount: number
    }
  | {
      ok: false
      reason: GiftCardRedeemFailureReason
      message: string
      field: 'giftCard'
    }

const UNREACHABLE: CreditActionResult = {
  ok: false,
  reason: 'unreachable',
  message: 'The cart could not be reached. Please try again.',
  field: 'giftCard',
}

function toResult(
  answer: GiftCardRedeemResult,
  lang: string | undefined
): CreditActionResult {
  if (!answer.ok) {
    return {
      ok: false,
      reason: answer.reason,
      message: answer.message,
      field: 'giftCard',
    }
  }
  try {
    return {
      ok: true,
      cart: toCartModel(answer.cart as WireCart, lang),
      itemCount: cartItemCount(answer.cart),
    }
  } catch {
    return UNREACHABLE
  }
}

async function guarded(
  run: () => Promise<GiftCardRedeemResult>
): Promise<CreditActionResult> {
  try {
    return toResult(await run(), await requestLang())
  } catch {
    return UNREACHABLE
  }
}

/** Applies a gift card; the cart's totals drop by what it covers. */
export async function applyCredit(
  code: string,
  /** B856: the widget's token, once the cart has asked for one. */
  humanToken?: string
): Promise<CreditActionResult> {
  return await guarded(() =>
    applyGiftCard(humanToken ? { code, humanToken } : { code })
  )
}

/** Takes a gift card off; nothing on the card was spent. */
export async function removeCredit(code: string): Promise<CreditActionResult> {
  return await guarded(() => removeGiftCard({ code }))
}

export type PointsActionResult =
  | {
      ok: true
      cart: StorefrontCartModel
      itemCount: number
      voucherCode: string
      pointsBalance: number
    }
  | Extract<RedeemPointsToCartResult, { ok: false }>

/**
 * Task 3: points into a voucher on the cart, answered as the design model.
 * The key is the press's; the component keeps it for a retry after a failed
 * request, so the points are spent once.
 */
export async function redeemPointsForCart(
  points: number,
  idempotencyKey: string
): Promise<PointsActionResult> {
  try {
    const answer = await redeemPointsToCart({ points, idempotencyKey })
    if (!answer.ok) return answer
    return {
      ok: true,
      cart: toCartModel(answer.cart as WireCart, await requestLang()),
      itemCount: cartItemCount(answer.cart),
      voucherCode: answer.voucherCode,
      pointsBalance: answer.pointsBalance,
    }
  } catch {
    return { ok: false, reason: 'redeem_failed', redeemReason: 'failed' }
  }
}

export type StoreCreditActionResult =
  | { ok: true; cart: StorefrontCartModel; itemCount: number }
  | {
      ok: false
      reason: StoreCreditFailureReason
      message: string
      field: 'storeCredit'
    }

const STORE_CREDIT_UNREACHABLE: StoreCreditActionResult = {
  ok: false,
  reason: 'unreachable',
  message: 'The cart could not be reached. Please try again.',
  field: 'storeCredit',
}

function toStoreCreditResult(
  answer: StoreCreditResult,
  lang: string | undefined
): StoreCreditActionResult {
  if (!answer.ok) {
    return {
      ok: false,
      reason: answer.reason,
      message: answer.message,
      field: 'storeCredit',
    }
  }
  try {
    return {
      ok: true,
      cart: toCartModel(answer.cart as WireCart, lang),
      itemCount: cartItemCount(answer.cart),
    }
  } catch {
    return STORE_CREDIT_UNREACHABLE
  }
}

/** Task 4: the customer's store credit onto the cart, up to what it owes. */
export async function applyStoreCreditToCart(): Promise<StoreCreditActionResult> {
  try {
    return toStoreCreditResult(await applyStoreCredit(), await requestLang())
  } catch {
    return STORE_CREDIT_UNREACHABLE
  }
}

/** Task 4: the store credit off the cart; nothing was debited. */
export async function removeStoreCreditFromCart(): Promise<StoreCreditActionResult> {
  try {
    return toStoreCreditResult(await removeStoreCredit(), await requestLang())
  } catch {
    return STORE_CREDIT_UNREACHABLE
  }
}

export type GiftOptionsActionResult =
  | { ok: true; cart: StorefrontCartModel; itemCount: number }
  | { ok: false; reason: GiftOptionReason | 'unreachable'; message: string }

/** Task 6: a line's gift options, answered as the design model. */
export async function saveLineGiftOptions(
  input: LineGiftOptionsInput
): Promise<GiftOptionsActionResult> {
  try {
    const answer = await setLineGiftOptions(input)
    if (!answer.ok) return answer
    return {
      ok: true,
      cart: toCartModel(answer.cart as WireCart, await requestLang()),
      itemCount: cartItemCount(answer.cart),
    }
  } catch {
    return {
      ok: false,
      reason: 'unreachable',
      message: 'The cart could not be reached. Please try again.',
    }
  }
}
