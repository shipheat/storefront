'use server'

/**
 * voucher-actions.ts — the customer's vouchers as the picker shows them
 * (SF 15).
 *
 * Each wrapper calls `@paakd/actions` and maps the answer into the design
 * system's models on the server, against the cart the browser has — its
 * currency, and its lines' own titles — so the client never sees wire types.
 * Never throws.
 */

import {
  existingCart,
  listMyVouchers,
  removeMyVoucher,
  saveMyVoucher,
} from '@paakd/actions'
import type { VoucherModel } from '@paakd/design'

import type { WireCart } from './adapters'
import { toVoucherModels } from './voucher-adapters'

export type LoadVouchersResult =
  | {
      ok: true
      vouchers: VoucherModel[]
      /** Absent when not known. */
      limit?: number
      canSave: boolean
    }
  | { ok: false; reason: 'signed-out' | 'failed' }

export type SaveVoucherResult =
  | { ok: true; code: string }
  | {
      ok: false
      reason:
        | 'signed-out'
        | 'invalid'
        | 'already-saved'
        | 'not-allowed'
        | 'too-many-attempts'
        | 'human-check-required'
        | 'failed'
    }

export type ForgetVoucherResult =
  | { ok: true }
  | { ok: false; reason: 'signed-out' | 'not-allowed' | 'failed' }

/** The customer's usable vouchers, each previewed against their cart. */
export async function loadVouchers(): Promise<LoadVouchersResult> {
  try {
    const [answer, found] = await Promise.all([
      listMyVouchers(),
      existingCart().catch(() => undefined),
    ])
    if (!answer.ok) return answer
    const cart = (found?.ok ? found.cart : {}) as WireCart
    return {
      ok: true,
      vouchers: toVoucherModels(answer.vouchers, {
        currency: (cart.currencyCode || 'GBP').toUpperCase(),
        lines: (cart.items ?? []).map(item => ({
          id: item.id ?? '',
          title: item.title ?? '',
        })),
      }),
      ...(answer.limit !== undefined ? { limit: answer.limit } : {}),
      canSave: answer.canSave,
    }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

/** Adds a code to the customer's account. */
export async function saveVoucher(
  code: string,
  /** B856: the widget's token, once the server has asked for one. */
  humanToken?: string
): Promise<SaveVoucherResult> {
  try {
    const answer = await saveMyVoucher(
      humanToken ? { code, humanToken } : { code }
    )
    if (!answer.ok) return answer
    return { ok: true, code: answer.voucher.code }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

/**
 * Takes a voucher the customer saved off their account (SF 19 W12). One
 * already gone counts as removed; the shop's own vouchers are refused.
 */
export async function forgetVoucher(id: string): Promise<ForgetVoucherResult> {
  try {
    return await removeMyVoucher({ id })
  } catch {
    return { ok: false, reason: 'failed' }
  }
}
