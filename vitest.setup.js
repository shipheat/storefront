import { vi } from 'vite-plus/test'
import '@testing-library/jest-dom/vitest'

// B769: the root layout's fonts are `next/font/local` calls (`app/fonts`),
// which only a Next build can run. Under test each call answers with the
// variable it was given, as its class name.
vi.mock('next/font/local', () => ({
  default: vi.fn(options => ({
    className: options.variable,
    variable: options.variable,
    style: { fontFamily: options.variable },
  })),
}))

// B794: a unit spec never starts Pkl. A real config read (`@paakd/config`)
// spawns `pkl server`, fails on the Vault read (a spec has no credential) and,
// as a first load that failed, is not kept: every call spawned another, 0.2 to
// 2 s each, and on a busy machine the test ran past its 5 s. So the evaluator
// refuses at once, and the test that asked fails below, naming the cause.
// Stub the read it reached: `@app/lib/extensions/config` for the proxy,
// `getHumanCheckSiteKey` for a page with a protected form.
const { pklStarts } = vi.hoisted(() => ({ pklStarts: [] }))
vi.mock('@pkl-community/pkl-typescript', async importOriginal => ({
  ...(await importOriginal()),
  newEvaluator: async () => {
    pklStarts.push(1)
    throw new Error('B794: no Pkl evaluator in a storefront unit spec')
  },
}))
afterEach(() => {
  const started = pklStarts.splice(0).length
  if (started > 0) {
    throw new Error(
      `B794: this test read the shop's config through Pkl ${started} time(s). ` +
        'Stub the read it reached (see vitest.setup.js).'
    )
  }
})

// next-translate 3's ESM useTranslation shares this module. Tests that supply
// translation state need its real translator; other tests keep key labels.
vi.mock('next-translate/createTranslation', async importOriginal => {
  const { default: createTranslation } = await importOriginal()
  return {
    default: vi.fn(namespace =>
      globalThis.__NEXT_TRANSLATE__?.config
        ? createTranslation(namespace)
        : { t: vi.fn(key => key), lang: 'en' }
    ),
  }
})

// Polyfill useLayoutEffect for testing environments
Object.defineProperty(require('react'), 'useLayoutEffect', {
  value: require('react').useEffect,
  writable: false,
  configurable: true,
})
