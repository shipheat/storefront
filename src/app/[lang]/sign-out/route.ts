import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import {
  authMessage,
  clearSession,
  noStore,
  openSession,
  paakd,
  SESSION_COOKIE,
  signOutUrl,
  storefrontOrigin,
  validLang,
} from '../../lib/paakd'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ lang: string }> }
) {
  const { lang } = await params
  if (!validLang(lang))
    return noStore(
      new NextResponse(authMessage(lang, 'notFound'), { status: 404 })
    )
  const session = await openSession(request.cookies.get(SESSION_COOKIE)?.value)
  const { client, env } = paakd()
  if (session) {
    try {
      await client.auth.logout(
        { refreshToken: session.refreshToken.token },
        { customerToken: session.accessToken.token }
      )
    } catch {
      const response = new NextResponse(authMessage(lang, 'signOutFailed'), {
        status: 503,
      })
      return noStore(response)
    }
  }
  const response = NextResponse.redirect(
    signOutUrl({
      hostedUrl: env.hostedUrl,
      storefrontKey: env.storefrontKey,
      lang,
      postLogoutRedirectUri: new URL(`/${lang}`, storefrontOrigin()).toString(),
    }),
    302
  )
  clearSession(response)
  return noStore(response)
}
