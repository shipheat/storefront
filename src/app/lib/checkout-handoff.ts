'use server'

import { parseConsent } from '@paakd/actions/cookie-consent'
import { jsonId } from '@paakd/actions/schema-id'
import { checkoutLink, type HostedConsent } from '@paakd/storefront'
import type { Route } from 'next'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import {
  openSession,
  paakd,
  storefrontOrigin,
  validStorefrontLang,
} from './paakd'

/** Submit the kept basket to hosted checkout without exposing a customer token. */
export async function checkoutHandoff(lang: string): Promise<void> {
  if (!validStorefrontLang(lang)) notFound()
  const jar = await cookies()
  const remembered = jar.get('heatca')?.value ?? ''
  // A forged cookie with another record prefix must never name a cart.
  const cartId =
    remembered.includes('_') && !remembered.startsWith('bsk_')
      ? undefined
      : jsonId('cart', remembered)
  if (!cartId) redirect(`/${lang}/cart`)

  let link: string
  // Values that must never reach the log, even inside an error message.
  const secrets = [cartId]
  try {
    const origin = storefrontOrigin()
    const answer = parseConsent(jar.get('paakd_cookie_consent')?.value)
    const categories = answer?.categories ?? []
    const consent: HostedConsent =
      categories.includes('analytics') && categories.includes('marketing')
        ? 'analytics.marketing'
        : categories.includes('analytics')
          ? 'analytics'
          : categories.includes('marketing')
            ? 'marketing'
            : 'declined'
    const session = await openSession(jar.get('heatse')?.value)
    if (session?.accessToken.token) secrets.push(session.accessToken.token)
    link = await checkoutLink({
      client: paakd().client,
      cartId,
      consent,
      consentVersion: answer?.version ?? '',
      returnUrl: `${origin}/${lang}/order/return`,
      locale: lang,
      requestContext: {
        sitePath: `/${lang}/cart`,
        locale: lang.slice(0, 2),
        region: lang.slice(-2),
        originalHost: new URL(origin).host,
      },
      ...(session?.accessToken.token
        ? { customerToken: session.accessToken.token }
        : {}),
    })
  } catch (error) {
    // The shopper only sees "checkout unavailable"; the cause goes to the log
    // (a message and a code, never the shopper token or the basket id).
    const failure = error as { message?: unknown; code?: unknown } | null
    let message = String(failure?.message ?? error)
    for (const secret of secrets)
      message = message.replaceAll(secret, '[redacted]')
    // eslint-disable-next-line no-console
    console.error('[checkout-handoff] could not start hosted checkout', {
      message,
      code: failure?.code,
    })
    redirect(`/${lang}/cart?checkout=unavailable`)
  }
  redirect(link as Route)
}
