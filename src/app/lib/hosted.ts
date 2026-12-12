import { fromEnv } from '@paakd/storefront'

/** A paakd-owned account destination, never a merchant or third-party URL. */
export function hosted(path: string, lang: string): string {
  if (!/^\/[A-Za-z0-9/_-]*$/.test(path) || path.startsWith('//')) {
    throw new Error('hosted path must be a local absolute path')
  }
  if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(lang)) {
    throw new Error('invalid storefront language')
  }
  const origin = fromEnv().hostedUrl
  return new URL(`/${lang}${path}`, origin).toString()
}
