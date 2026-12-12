import { logout, validateStorefrontSignOut } from '@paakd/actions'
import { clearAuthorizeFlow, clearStorefrontReturn } from '@paakd/core'

import { merchantStorefronts } from '@app/lib/flags'
import { isStorefrontLang } from '@app/lib/request-lang'
import { sameSiteHop } from '@app/lib/same-site-hop'
import { validStorefrontClientId } from '@app/lib/storefront-client-id'

export const dynamic = 'force-dynamic'

function seeOther(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location, 'cache-control': 'no-store' },
  })
}

function registeredOrigin(uri: string, origin: string): boolean {
  try {
    const parsed = new URL(uri)
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.origin === origin
    )
  } catch {
    return false
  }
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ lang: string }> }
): Promise<Response> {
  if (!(await merchantStorefronts())) {
    return new Response('Not found', { status: 404 })
  }

  const { lang } = await params
  if (!isStorefrontLang(lang)) {
    return new Response('Not found', { status: 404 })
  }

  const url = new URL(req.url)
  if (!validStorefrontClientId(url)) url.searchParams.delete('client_id')
  if (url.searchParams.get('hop') !== '1') return sameSiteHop(url)

  const postLogoutRedirectUri =
    url.searchParams.get('post_logout_redirect_uri') ?? ''
  const validation = validStorefrontClientId(url)
    ? await validateStorefrontSignOut({
        clientId: url.searchParams.get('client_id') ?? '',
        postLogoutRedirectUri,
      }).catch(() => ({ status: 'refused' as const }))
    : { status: 'refused' as const }

  // A failed validation never keeps the shopper signed in on this host.
  let signedOut = false
  try {
    signedOut = (await logout()).ok
  } catch {
    // A failed local sign-out must not send the shopper to the merchant.
  }
  let returnCleared = false
  try {
    await clearStorefrontReturn()
    returnCleared = true
  } catch {
    // Stay here when we could not forget the merchant return cookie.
  }
  let authorizeCleared = false
  try {
    await clearAuthorizeFlow()
    authorizeCleared = true
  } catch {
    // A pending authorize request must not survive a completed sign-out.
  }

  const localCleared = signedOut && returnCleared && authorizeCleared
  const safeReturn = `/${lang}/sign-in-problem?reason=${localCleared ? 'signed-out' : 'sign-out-failed'}`
  if (
    !localCleared ||
    validation.status !== 'ok' ||
    !registeredOrigin(postLogoutRedirectUri, validation.returnOrigin)
  ) {
    return seeOther(safeReturn)
  }
  return seeOther(postLogoutRedirectUri)
}
