'use server'

import { joinSignup } from '@paakd/actions'
import { hypeEnabled, hypePreorders, hypeRaffles } from '@app/lib/flags'
import {
  addToCart,
  type AddToCartInput,
  type AddToCartResult,
} from './add-to-cart'

/** Refuse a stale raffle form before its signup reaches Enterprise. */
export async function enterRaffle(input: { eventId: string; email: string }) {
  if (!(await hypeEnabled()) || !(await hypeRaffles())) {
    return { status: 'failed' as const, reason: 'raffles_disabled' }
  }
  return joinSignup({ kind: 'raffle_entry', ...input })
}

/** Keep a stale pre-order cart action behind the same switch as its buy box. */
export async function addPreorderToCart(
  input: AddToCartInput
): Promise<AddToCartResult> {
  if (!(await hypeEnabled()) || !(await hypePreorders())) {
    return { ok: false, message: 'preorders_disabled' }
  }
  return addToCart(input)
}
