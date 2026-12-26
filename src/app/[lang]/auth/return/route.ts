import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import {
  authMessage,
  clearFlow,
  finishSignIn,
  FLOW_COOKIE,
  noStore,
  openFlow,
  paakd,
  sealSession,
  SESSION_COOKIE,
  SESSION_EXPIRY_COOKIE,
  storefrontOrigin,
  validLang,
} from '../../../lib/paakd'

function refused(lang: string): NextResponse {
  const response = new NextResponse(authMessage(lang, 'signInFailed'), {
    status: 400,
  })
  clearFlow(response)
  return noStore(response)
}

function notFound(lang: string): NextResponse {
  const response = new NextResponse(authMessage(lang, 'notFound'), {
    status: 404,
  })
  clearFlow(response)
  return noStore(response)
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ lang: string }> }
) {
  const { lang } = await params
  if (!validLang(lang)) return notFound(lang)
  const url = new URL(request.url)
  // The public address: a standalone server behind a proxy sees its bind address.
  const origin = storefrontOrigin()
  const code = url.searchParams.getAll('code')
  const state = url.searchParams.getAll('state')
  const flow = await openFlow(request.cookies.get(FLOW_COOKIE)?.value)
  if (
    !flow ||
    code.length !== 1 ||
    !code[0] ||
    state.length !== 1 ||
    !state[0] ||
    state[0] !== flow.state ||
    flow.redirectUri !== `${origin}/${lang}/auth/return`
  )
    return refused(lang)

  const [locale, countryFromLang] = lang.split('-')
  const region = countryFromLang ?? process.env.PAAKD_COUNTRY_REGION
  if (!locale || !region || !/^[A-Z]{2}$/.test(region)) return refused(lang)

  try {
    const tokens = await finishSignIn({
      client: paakd().client,
      code: code[0],
      state: state[0],
      expectedState: flow.state,
      verifier: flow.verifier,
      redirectUri: flow.redirectUri,
      requestContext: {
        sitePath: url.pathname,
        locale,
        region,
        originalHost: new URL(origin).host,
      },
    })
    const session = await sealSession(tokens)
    const accessExpiry = tokens.accessToken?.expiresAt
    if (!accessExpiry) return refused(lang)
    const response = NextResponse.redirect(new URL(flow.next, origin), 302)
    response.cookies.set(SESSION_COOKIE, session, {
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      expires: tokens.refreshToken?.expiresAt
        ? new Date(tokens.refreshToken.expiresAt)
        : undefined,
    })
    response.cookies.set(
      SESSION_EXPIRY_COOKIE,
      String(Date.parse(accessExpiry)),
      {
        path: '/',
        httpOnly: false,
        secure: true,
        sameSite: 'lax',
        expires: tokens.refreshToken?.expiresAt
          ? new Date(tokens.refreshToken.expiresAt)
          : undefined,
      }
    )
    clearFlow(response)
    return noStore(response)
  } catch {
    return refused(lang)
  }
}
