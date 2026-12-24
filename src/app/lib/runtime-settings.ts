import { configPropFromEnv, getCheckoutConfig } from '@paakd/config'

/**
 * runtime-settings.ts — the shop config's settings this app reads outside the
 * actions package (B994, root AGENTS.md rule 14): the cookie lifetimes the
 * proxy and the return routes set, and the timings the browser's controls wait
 * for (handed to `UiTimingsProvider` by the `[lang]` layout). The values and
 * each one's reason live in `CheckoutTmpl.pkl`; nothing here holds a number.
 * `getCheckoutConfig` keeps the config per process, so a read costs no Vault
 * call. `vitest.setup.js` mocks this module with the values Pkl renders.
 */

type Checkout = Awaited<ReturnType<typeof getCheckoutConfig>>

export type StorefrontCookieLifetimes = Checkout['cookies']
export type StorefrontUiTimings = Checkout['ui']

/** How long the browser keeps each cookie the storefront sets. */
export async function storefrontCookies(): Promise<StorefrontCookieLifetimes> {
  return (await getCheckoutConfig(configPropFromEnv())).cookies
}

/** How long the storefront's controls wait before they ask the server. */
export async function storefrontUiTimings(): Promise<StorefrontUiTimings> {
  return (await getCheckoutConfig(configPropFromEnv())).ui
}
