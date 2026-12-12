'use server'

import { cookies } from 'next/headers'
import {
  openSession,
  paakd,
  sealSession,
  SESSION_COOKIE,
  SESSION_EXPIRY_COOKIE,
  storefrontOrigin,
  validLang,
} from './paakd'

/** Rotate the merchant-owned session through Storefront API v2. */
export async function checkToken(lang: string) {
  if (!validLang(lang)) throw new Error('invalid storefront language')
  const [locale, countryFromLang] = lang.split('-')
  const region = countryFromLang ?? process.env.PAAKD_COUNTRY_REGION
  if (!region || !/^[A-Z]{2}$/.test(region)) {
    throw new Error('storefront country region is missing')
  }
  const jar = await cookies()
  const current = await openSession(jar.get(SESSION_COOKIE)?.value)
  if (!current) throw new Error('customer session is missing')
  const tokens = await paakd().client.auth.refreshToken(
    { refreshToken: current.refreshToken.token },
    {
      requestContext: {
        sitePath: `/${lang}/session/refresh`,
        locale,
        region,
        originalHost: new URL(storefrontOrigin()).host,
      },
    }
  )
  if (!tokens.accessToken?.expiresAt || !tokens.refreshToken?.expiresAt) {
    throw new Error('customer session renewal returned no tokens')
  }
  const sealed = await sealSession(tokens)
  const expires = new Date(tokens.refreshToken.expiresAt)
  jar.set(SESSION_COOKIE, sealed, {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    expires,
  })
  jar.set(
    SESSION_EXPIRY_COOKIE,
    String(Date.parse(tokens.accessToken.expiresAt)),
    {
      path: '/',
      httpOnly: false,
      secure: true,
      sameSite: 'lax',
      expires,
    }
  )
  return { accessToken: tokens.accessToken }
}

/** Drop a refused merchant session without presenting its token again. */
export async function forgetSession(): Promise<{ ok: true }> {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
  jar.delete(SESSION_EXPIRY_COOKIE)
  jar.delete('heatca')
  return { ok: true }
}
