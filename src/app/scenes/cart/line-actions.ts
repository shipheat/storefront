'use server'

/**
 * line-actions.ts — the cart's edits, answered with the cart they made (SF
 * Phase 2, Baymard C1).
 *
 * Each wrapper calls `@paakd/actions` and maps the cart `cart/v1` returned
 * into the design system's `CartModel` on the server, so the page renders the
 * service's totals after every edit and the client never sees wire types.
 * Never throws.
 */

import {
  applyPromoCode,
  cartItemCount,
  holdCartStock,
  removeCartLine,
  removePromoCode,
  setGiftCardRecipient,
  updateCartLine,
  type CartEditResult,
} from '@paakd/actions'
import type { GiftRecipient } from '@paakd/design'
import {
  toCartModel,
  type StorefrontCartModel,
  type WireCart,
} from './adapters'
import { requestLang } from '../../lib/request-lang'

export type CartLineActionResult =
  | {
      ok: true
      cart: StorefrontCartModel
      /** The items the header counts, computed here on the server (SF 4). */
      itemCount: number
    }
  | {
      ok: false
      message: string
      field?: string
      /** SF 15: why a discount code was refused. */
      reason?: string
      code?: string
      limit?: number
      codes?: string[]
    }

const UNREACHABLE = 'The cart could not be reached. Please try again.'

function toResult(
  answer: CartEditResult,
  lang: string | undefined
): CartLineActionResult {
  if (!answer.ok) return answer
  try {
    return {
      ok: true,
      cart: toCartModel(answer.cart as WireCart, lang),
      itemCount: cartItemCount(answer.cart),
    }
  } catch {
    return { ok: false, message: UNREACHABLE }
  }
}

async function guarded(
  run: () => Promise<CartEditResult>
): Promise<CartLineActionResult> {
  try {
    return toResult(await run(), await requestLang())
  } catch {
    return { ok: false, message: UNREACHABLE }
  }
}

/** A line's new quantity; zero takes it out. */
export async function updateLine(
  lineItemId: string,
  quantity: number
): Promise<CartLineActionResult> {
  return await guarded(() => updateCartLine({ lineItemId, quantity }))
}

export async function removeLine(
  lineItemId: string
): Promise<CartLineActionResult> {
  return await guarded(() => removeCartLine({ lineItemId }))
}

export async function applyCode(
  code: string,
  /** B856: the widget's token, once the cart has asked for one. */
  humanToken?: string
): Promise<CartLineActionResult> {
  try {
    const answer = await applyPromoCode(
      humanToken ? { code, humanToken } : { code }
    )
    const result = toResult(answer, await requestLang())
    if (!result.ok || !answer.ok) return result
    const replaced = answer.replacedCodes ?? []
    if (replaced.length === 0) return result
    // SF 15: under a limit of one the new code took the old one's place.
    // That is said once, as a replacement — not a second time as a code
    // that was dropped.
    const { droppedVouchers: _dropped, ...cart } =
      result.cart as StorefrontCartModel
    return {
      ...result,
      cart: {
        ...cart,
        promoNotice: {
          kind: 'replaced',
          oldCodes: replaced,
          newCode: code.trim().toUpperCase(),
          limit: cart.voucherLimit ?? 1,
        },
      },
    }
  } catch {
    return { ok: false, message: UNREACHABLE }
  }
}

/**
 * B730: puts the cart's units aside for 30 minutes (or extends the hold),
 * answered with the cart, each line saying whether it can be checked out.
 */
export async function holdStock(): Promise<CartLineActionResult> {
  return await guarded(() => holdCartStock())
}

export async function removeCode(code: string): Promise<CartLineActionResult> {
  return await guarded(() => removePromoCode({ code }))
}

/**
 * SF 6 task 4 — who a gift-card line is for (`SetLineItemGiftRecipient`). The
 * field's `deliverAt` is a calendar day; `@paakd/actions` sends it as that
 * day. A refusal names the line.
 */
export async function setRecipient(
  lineItemId: string,
  recipient: GiftRecipient
): Promise<CartLineActionResult> {
  return await guarded(() =>
    setGiftCardRecipient({
      lineItemId,
      recipient: {
        email: recipient.email,
        ...(recipient.name ? { name: recipient.name } : {}),
        ...(recipient.message ? { message: recipient.message } : {}),
        ...(recipient.deliverAt ? { deliverOn: recipient.deliverAt } : {}),
      },
    })
  )
}
