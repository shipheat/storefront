import { consentAllows } from '@paakd/actions/cookie-consent'
import {
  createStorefrontClient,
  finishSignIn,
  fromEnv,
  signOutUrl,
  startSignIn,
  type StorefrontClient,
  type StorefrontEnv,
} from '@paakd/storefront'
import { sealData, unsealData } from 'iron-session'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import authMessages from './auth-messages.json'

export const FLOW_COOKIE = 'paakd_auth_flow'
export const SESSION_COOKIE = 'heatse'
export const SESSION_EXPIRY_COOKIE = 'heatse_exp'
export const RECEIPT_COOKIE = 'paakd_order_receipt'

export interface HostedFlow {
  state: string
  verifier: string
  next: string
  redirectUri: string
}

export interface CustomerSession {
  accessToken: { token: string; expiresAt: string }
  refreshToken: {
    token: string
    expiresAt: string
    email: string
    customerId: string
  }
  email: string
}

let cached: { env: StorefrontEnv; client: StorefrontClient } | undefined

/** Resolve the server-only settings at request time, then reuse the RPC client. */
export function paakd() {
  const env = fromEnv()
  if (
    !cached ||
    cached.env.apiUrl !== env.apiUrl ||
    cached.env.storefrontKey !== env.storefrontKey ||
    cached.env.hostedUrl !== env.hostedUrl
  ) {
    cached = { env, client: createStorefrontClient(env) }
  }
  return { env, client: cached.client }
}

export function validLang(lang: string): boolean {
  return /^[a-z]{2}(?:-[A-Z]{2})?$/.test(lang)
}

/** Checkout and receipt paths must use one of the storefront's shipped locales. */
export function validStorefrontLang(lang: string): boolean {
  return ['en-GB', 'en-US', 'nl-NL', 'de-DE'].includes(lang)
}

/** The merchant origin is configuration, never a request Host or Origin. */
export function storefrontOrigin(): string {
  const value = process.env.PAAKD_STOREFRONT_URL ?? ''
  const url = new URL(value)
  if (
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && url.hostname === 'localhost')) ||
    (value !== url.origin && value !== `${url.origin}/`)
  ) {
    throw new Error('PAAKD_STOREFRONT_URL must be an HTTPS origin')
  }
  return url.origin
}

export function authMessage(
  lang: string,
  key: 'signInFailed' | 'signOutFailed' | 'notFound'
) {
  const language = lang.startsWith('nl')
    ? 'nl'
    : lang.startsWith('de')
      ? 'de'
      : 'en'
  return authMessages[language][key]
}

/** A local path only: the return cookie must never become an open redirect. */
export function localReturn(next: string | null, lang: string): string {
  if (
    !next?.startsWith('/') ||
    next.startsWith('//') ||
    next.includes('\\') ||
    Array.from(next).some(char => char.charCodeAt(0) < 32)
  ) {
    return `/${lang}`
  }
  const url = new URL(next, 'https://merchant.invalid')
  return url.pathname + url.search + url.hash
}

export async function sealFlow(flow: HostedFlow): Promise<string> {
  return sealData(flow, { password: paakd().env.sessionSecret, ttl: 600 })
}

export async function openFlow(
  value: string | undefined
): Promise<HostedFlow | null> {
  if (!value) return null
  try {
    const flow = await unsealData<Partial<HostedFlow>>(value, {
      password: paakd().env.sessionSecret,
    })
    if (!flow.state || !flow.verifier || !flow.next || !flow.redirectUri)
      return null
    return flow as HostedFlow
  } catch {
    return null
  }
}

export async function sealSession(tokens: {
  accessToken?: CustomerSession['accessToken']
  refreshToken?: CustomerSession['refreshToken']
  email: string
}): Promise<string> {
  const { accessToken, refreshToken } = tokens
  if (
    !accessToken?.token ||
    !accessToken.expiresAt ||
    !refreshToken?.token ||
    !refreshToken.email ||
    !refreshToken.customerId
  ) {
    throw new Error('hosted sign-in returned no customer session')
  }
  const expiresAt = Date.parse(refreshToken.expiresAt ?? '')
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new Error('hosted sign-in returned an expired refresh token')
  }
  const session: CustomerSession = {
    accessToken: {
      token: accessToken.token,
      expiresAt: accessToken.expiresAt,
    },
    refreshToken: {
      token: refreshToken.token,
      expiresAt: refreshToken.expiresAt,
      email: refreshToken.email,
      customerId: refreshToken.customerId,
    },
    email: tokens.email,
  }
  return sealData(session, {
    password: paakd().env.sessionSecret,
    ttl: Math.ceil((expiresAt - Date.now()) / 1000),
  })
}

export async function openSession(
  value: string | undefined
): Promise<CustomerSession | null> {
  if (!value) return null
  try {
    const session = await unsealData<Partial<CustomerSession>>(value, {
      password: paakd().env.sessionSecret,
    })
    const expiresAt = Date.parse(session.refreshToken?.expiresAt ?? '')
    if (
      !session.accessToken?.token ||
      !session.accessToken.expiresAt ||
      !session.refreshToken?.token ||
      !session.refreshToken.email ||
      !session.refreshToken.customerId ||
      !Number.isFinite(expiresAt) ||
      expiresAt <= Date.now()
    )
      return null
    return session as CustomerSession
  } catch {
    return null
  }
}

/**
 * Only a verified hosted return may mint this short-lived receipt proof. It
 * carries the order's number as well as its id: the number is what the shopper
 * quotes and what every other page shows (B1040).
 */
export async function sealReceipt(
  orderId: string,
  orderNumber = ''
): Promise<string> {
  return sealData(
    { orderId, orderNumber },
    { password: paakd().env.sessionSecret, ttl: 86400 }
  )
}

export interface ReceiptProof {
  orderId: string
  /** Empty for a proof sealed before the number was kept. */
  orderNumber: string
}

export async function openReceipt(
  value: string | undefined
): Promise<ReceiptProof | null> {
  if (!value) return null
  try {
    const proof = await unsealData<{ orderId?: string; orderNumber?: unknown }>(
      value,
      { password: paakd().env.sessionSecret }
    )
    return proof.orderId && /^ord_[0-9a-hjkmnp-tv-z]{26}$/.test(proof.orderId)
      ? {
          orderId: proof.orderId,
          orderNumber:
            typeof proof.orderNumber === 'string' ? proof.orderNumber : '',
        }
      : null
  } catch {
    return null
  }
}

export function clearFlow(response: NextResponse): void {
  response.cookies.set(FLOW_COOKIE, '', {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 0,
  })
}

export function clearSession(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, '', {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 0,
  })
  response.cookies.set(SESSION_EXPIRY_COOKIE, '', {
    path: '/',
    secure: true,
    sameSite: 'lax',
    maxAge: 0,
  })
}

export function noStore(response: NextResponse): NextResponse {
  response.headers.set('Cache-Control', 'no-store')
  return response
}

export async function beginHostedAuth(
  request: NextRequest,
  lang: string,
  mode: 'signin' | 'signup'
): Promise<NextResponse> {
  if (!validLang(lang))
    return noStore(
      new NextResponse(authMessage(lang, 'notFound'), { status: 404 })
    )
  const { env } = paakd()
  const consentCookie = request.cookies.get('paakd_cookie_consent')?.value
  const analytics = consentAllows(consentCookie, 'analytics')
  const marketing = consentAllows(consentCookie, 'marketing')
  const consent =
    analytics && marketing
      ? 'analytics.marketing'
      : analytics
        ? 'analytics'
        : marketing
          ? 'marketing'
          : 'declined'
  // The public address, never the request's: behind a proxy a standalone
  // server sees its own bind address (https://0.0.0.0:3000).
  const redirectUri = new URL(
    `/${lang}/auth/return`,
    storefrontOrigin()
  ).toString()
  const next = localReturn(new URL(request.url).searchParams.get('next'), lang)
  const started = await startSignIn({
    hostedUrl: env.hostedUrl,
    storefrontKey: env.storefrontKey,
    lang,
    mode,
    redirectUri,
    consent,
  })
  const response = NextResponse.redirect(started.url, 302)
  response.cookies.set(
    FLOW_COOKIE,
    await sealFlow({
      state: started.state,
      verifier: started.verifier,
      next,
      redirectUri,
    }),
    { path: '/', httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600 }
  )
  return noStore(response)
}

export { finishSignIn, signOutUrl }
