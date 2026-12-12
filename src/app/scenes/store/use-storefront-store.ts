'use client'

/**
 * use-storefront-store.ts — the storefront's view of `@paakd/store` (SF 4).
 *
 * The store is generic over the cart model because `@paakd/design`, which
 * owns `CartModel`, itself depends on `@paakd/store`. This is the one place the
 * app binds the two; scenes read and write the store through these hooks.
 */

import type { CartModel } from '@paakd/design'
type CheckoutData = never
import {
  useAppStore,
  useAppStoreApi,
  type AppState,
  type AppStoreApi,
} from '@paakd/store'

export type StorefrontState = AppState<CartModel, CheckoutData>
export type StorefrontStoreApi = AppStoreApi<CartModel, CheckoutData>

export function useStorefrontStore<T>(
  selector: (_state: StorefrontState) => T
): T {
  return useAppStore<T, CartModel, CheckoutData>(selector)
}

export function useStorefrontStoreApi(): StorefrontStoreApi {
  return useAppStoreApi<CartModel, CheckoutData>()
}
