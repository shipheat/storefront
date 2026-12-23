/**
 * For specs: server-side translation as a page under the locale layout has it
 * (SF 17).
 *
 * `vitest.setup.js` replaces `next-translate/createTranslation` with a `t`
 * that answers every key with itself. A spec that reads words from a server
 * component or loader calls `serveBundles` to use the library's translator
 * over the storefront's own locale files — plurals and `{{x}}` as
 * next-translate does them — and `dropBundles` afterwards. Its `transCore`
 * also works outside React: 3.x's `createTranslation` uses a client hook in
 * this browser test environment, while these specs call server loaders too.
 */
import createTranslation from 'next-translate/createTranslation'
import transCore from 'next-translate/transCore'
import { vi } from 'vite-plus/test'
import { cachedPluralRules } from '@paakd/design/intl-cache'

type Bundles = Parameters<typeof transCore>[0]['allNamespaces']
type BundleState = {
  lang: string
  namespaces: Bundles
  config: Parameters<typeof transCore>[0]['config']
}

export async function serveBundles(lang: string, namespaces: Bundles) {
  const config = { defaultLocale: lang, locales: [lang] }
  ;(globalThis as { __NEXT_TRANSLATE__?: unknown }).__NEXT_TRANSLATE__ = {
    lang,
    namespaces,
    config,
  }
  vi.mocked(createTranslation).mockImplementation(namespace => {
    const current = (globalThis as { __NEXT_TRANSLATE__?: BundleState })
      .__NEXT_TRANSLATE__
    if (!current) throw new Error('Translation fixtures are not loaded')
    const t = transCore({
      config: current.config,
      allNamespaces: current.namespaces,
      pluralRules: cachedPluralRules(current.lang),
      lang: current.lang,
    })
    const translate = (
      key: Parameters<typeof t>[0],
      query?: Parameters<typeof t>[1],
      options?: Parameters<typeof t<string>>[2]
    ) => t<string>(key, query, { ns: namespace, ...options })
    return { lang: current.lang, t: translate }
  })
}

export function dropBundles() {
  delete (globalThis as { __NEXT_TRANSLATE__?: unknown }).__NEXT_TRANSLATE__
  vi.mocked(createTranslation).mockImplementation(
    () => ({ t: (key: string) => key, lang: 'en' }) as never
  )
}
