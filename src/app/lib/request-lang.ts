import { headers } from 'next/headers'

import i18n from '../../../i18n.json'

/**
 * request-lang.ts — the language of the page a server action was posted from
 * (SF 16 task 8), for the links an action's answer carries (a cart line's
 * product page). An action has no route params; the proxy hands every request
 * its path as `x-sitepath`, and an action is posted to the page's own URL.
 *
 * `undefined` when the path names no locale: the links then have none and the
 * proxy adds the shopper's.
 */
export function langOfPath(
  path: string | null | undefined
): string | undefined {
  const first = (path ?? '').split('/')[1] ?? ''
  return isStorefrontLang(first) ? first : undefined
}

export async function requestLang(): Promise<string | undefined> {
  try {
    return langOfPath((await headers()).get('x-sitepath'))
  } catch {
    // Outside a request (a unit test, a script): no locale to name.
    return undefined
  }
}

/**
 * B577: the language of the page this request is for, from the headers the
 * proxy sets on every page request: the locale the path names (`x-sitepath`),
 * else the one it chose for an address that names none (`x-locale` and
 * `x-region`, as `nl` and `NL`). `undefined` for a locale the storefront does
 * not have.
 */
export function langOfRequestHeaders(headers: {
  get(name: string): string | null
}): string | undefined {
  const fromPath = langOfPath(headers.get('x-sitepath'))
  if (fromPath) return fromPath
  const locale = headers.get('x-locale') ?? ''
  const region = headers.get('x-region') ?? ''
  const chosen = locale && region ? `${locale}-${region}` : ''
  return isStorefrontLang(chosen) ? chosen : undefined
}

/**
 * B577: the language of the page being rendered, for a segment that gets no
 * `lang` param (the root layout's `<html lang>`). next-translate's global is
 * the request's own now (`translation-scope.ts`), and a segment without a
 * `lang` fills it with the default locale; the request's headers know better.
 * `undefined` outside a request.
 */
export async function pageLang(): Promise<string | undefined> {
  try {
    return langOfRequestHeaders(await headers())
  } catch {
    return undefined
  }
}

/**
 * Whether `lang` is one of the storefront's locales (`i18n.json`), the list the
 * proxy redirects by.
 */
export const isStorefrontLang = (lang: string): boolean =>
  (i18n.locales as string[]).includes(lang)
