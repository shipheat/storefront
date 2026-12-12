import type { AppStoreSeed } from '@paakd/store'

/** A guest's seed for specs that render a scene inside `<StoreProvider>`. */
export function testSeed(overrides: Partial<AppStoreSeed> = {}): AppStoreSeed {
  return {
    customer: null,
    sessionTokenExpiresAt: null,
    cartItemCount: 0,
    wishlistCount: 0,
    shop: {
      storeName: 'Storefront',
      locales: [{ code: 'GB', label: 'United Kingdom', locale: 'en-GB' }],
      timeZone: 'UTC',
    },
    ...overrides,
  }
}
