import { NextResponse, type NextRequest } from 'next/server'

import { extensionConfig } from './config'
import {
  PREVIEW_COOKIE,
  PREVIEW_QUERY,
  PREVIEW_TTL_SECONDS,
  sealPreviewCookie,
  validToken,
} from './preview'
import { checkoutPolicy, newNonce } from '@/lib/csp/policy'

import { requestHost, sandboxHost, sandboxOrigin } from './sandbox'

/**
 * proxy-steps.ts — the proxy's two Phase 131 steps.
 *
 * - On the shop's sandbox host only `/sandbox/…` exists (the matcher leaves
 *   those requests to the route); anything else answers 404 — defence in
 *   depth behind the kiosk nginx (design §2).
 * - `/<lang>/checkout?extension_preview=<token>` trades the token once for
 *   the sealed `paakd_ext_preview` cookie and redirects to the same URL
 *   without it (design §8), so the token is never in a page's URL or history.
 */

const CHECKOUT_PATH = /^\/[^/]+\/checkout(?:\/|$)/

export async function sandboxHostRefusal(
  request: NextRequest
): Promise<NextResponse | null> {
  const config = await extensionConfig()
  const host = sandboxHost(config.shopId, config.sandboxDomain)
  if (!host || requestHost(request.headers, request.url) !== host) return null
  return new NextResponse('Not found', {
    status: 404,
    headers: { 'cache-control': 'no-store' },
  })
}

export async function extensionPreviewExchange(
  request: NextRequest
): Promise<NextResponse | null> {
  if (!request.nextUrl.searchParams.has(PREVIEW_QUERY)) return null
  if (!CHECKOUT_PATH.test(request.nextUrl.pathname)) return null
  const token = request.nextUrl.searchParams.get(PREVIEW_QUERY)
  const target = request.nextUrl.clone()
  target.searchParams.delete(PREVIEW_QUERY)
  const response = NextResponse.redirect(target)
  response.headers.set('cache-control', 'no-store')
  response.headers.set('referrer-policy', 'no-referrer')
  const config = await extensionConfig()
  if (!validToken(token) || !config.entitled || !config.sealPassword) {
    return response
  }
  response.cookies.set(
    PREVIEW_COOKIE,
    await sealPreviewCookie(token, config.sealPassword),
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: PREVIEW_TTL_SECONDS,
    }
  )
  return response
}

/** The checkout page's report-only policy, with a fresh nonce (design §11). */
export async function checkoutCsp(request: NextRequest): Promise<string> {
  const config = await extensionConfig()
  return checkoutPolicy({
    nonce: newNonce(),
    development: process.env.NODE_ENV === 'development',
    sandboxOrigin: sandboxOrigin(
      sandboxHost(config.shopId, config.sandboxDomain),
      request.headers
    ),
    assetsOrigin: config.assetsOrigin,
  })
}
