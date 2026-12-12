'use server'

/**
 * change-region.ts — the region switch's move (SF 11 task 2), with the moved
 * cart mapped into the design system's `CartModel` on the server, as the
 * product scene's `add-to-cart.ts` does, so the store can be reseeded with it.
 */

import { changeRegion as moveRegion } from '@paakd/actions'
import type { CartModel } from '@paakd/design'
import { toCartModel, type WireCart } from '../cart/adapters'
import { requestLang } from '../../lib/request-lang'

export type ChangeRegionResult =
  | { ok: true; cart: CartModel | null; itemCount: number }
  | { ok: false; message: string }

export async function changeRegion(input: {
  regionId: string
  removeUnsellable: boolean
}): Promise<ChangeRegionResult> {
  const result = await moveRegion(input)
  if (!result.ok) return { ok: false, message: result.message }
  if (!result.cart) return { ok: true, cart: null, itemCount: 0 }
  try {
    return {
      ok: true,
      cart: toCartModel(result.cart as WireCart, await requestLang()),
      itemCount: result.itemCount,
    }
  } catch {
    // The region moved; the page re-renders with the new cart regardless.
    return { ok: true, cart: null, itemCount: result.itemCount }
  }
}
