/**
 * translation-scope.ts — next-translate's one global, one per request (B577).
 *
 * next-translate's app-dir mode keeps the words in one global,
 * `globalThis.__NEXT_TRANSLATE__`. Every segment's server wrapper and its
 * `AppDirI18nProvider` set it as they render, and every `createTranslation`,
 * `useTranslation` and `getT` reads it at render time (`apps/checkout/
 * AGENTS.md`, B561). On the server that global is the process's. A render
 * waits — a fetch, a lazy chunk, a Suspense boundary — and another request's
 * wrapper runs in between. Two shoppers on one worker in two languages could
 * then get each other's words, and the root layout's `<html lang>` the other
 * request's language.
 *
 * Next runs each request (its server components, its server-side render of
 * the client components, its actions) inside its own `workAsyncStorage`
 * context. `scopeTranslationsPerRequest` turns the global into an accessor
 * that keeps one value per such context: a request reads only what its own
 * segments set. Outside any request (start-up, a script) it is one plain
 * value, as before. The browser is untouched: it renders one shopper's page.
 *
 * A language's dictionaries are the same for every shopper, so what one
 * request loaded in a language is kept for the next request in that language:
 * a client navigation renders only the page's segment on the server, and its
 * server components still find the words their layouts loaded, as they did
 * when the global was the process's. Never another language's words, and a
 * request's language is only ever its own.
 *
 * Installed once per server process, by `instrumentation.ts`.
 */

const KEY = '__NEXT_TRANSLATE__'

/** What Next's `workAsyncStorage` (an AsyncLocalStorage) offers. */
export interface RequestStorage {
  getStore(): object | undefined
}

type ScopedGetter = (() => unknown) & { paakdRequestScoped?: true }

/**
 * Makes `globalThis.__NEXT_TRANSLATE__` one value per `storage` context. A
 * second call changes nothing.
 */
export function scopeTranslationsPerRequest(storage: RequestStorage): void {
  const current = Object.getOwnPropertyDescriptor(globalThis, KEY)
  if ((current?.get as ScopedGetter | undefined)?.paakdRequestScoped) return

  // What was there before, outside any request, stays the outside value.
  let outside: unknown =
    current && 'value' in current ? current.value : undefined
  const perRequest = new WeakMap<object, unknown>()
  // Every namespace loaded so far, by language: static words, one shop.
  const loaded = new Map<string, Record<string, unknown>>()

  /** `value` with the namespaces its language has loaded so far. */
  const withLoaded = (value: unknown): unknown => {
    const translations = value as
      | { lang?: unknown; namespaces?: unknown }
      | null
      | undefined
    const lang = translations?.lang
    const namespaces = translations?.namespaces
    if (
      typeof lang !== 'string' ||
      !namespaces ||
      typeof namespaces !== 'object'
    )
      return value
    // Phase 171: a shop's words may have changed since they were kept.
    const kept = Object.fromEntries(
      Object.entries(loaded.get(lang) ?? {}).map(([namespace, words]) => [
        namespace,
        globalThis.__PAAKD_WORDING__?.sync(lang, namespace, words as object) ??
          words,
      ])
    )
    const known = { ...kept, ...(namespaces as object) }
    loaded.set(lang, known)
    return { ...(value as object), namespaces: known }
  }

  const get: ScopedGetter = () => {
    const request = storage.getStore()
    return request ? perRequest.get(request) : outside
  }
  get.paakdRequestScoped = true

  Object.defineProperty(globalThis, KEY, {
    configurable: true,
    enumerable: false,
    get,
    set(value: unknown) {
      const request = storage.getStore()
      if (request) perRequest.set(request, withLoaded(value))
      else outside = value
    },
  })
}
