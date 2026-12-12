import {
  accountBookings,
  accountDownloads,
  accountLoyalty,
} from '@app/lib/flags'
import { AccountFrame } from '@app/scenes/account/account-frame'
import { accountNav, type AccountNavLabels } from '@app/scenes/account/nav'
import { hosted } from '@app/lib/hosted'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { ConsentGateScene } from '@app/scenes/legal/consent-gate-scene'
import { getCustomerBasicProfile } from '@paakd/actions'
import { openSession } from '@app/lib/paakd'
import { cookies } from 'next/headers'
import createTranslation from 'next-translate/createTranslation'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

interface LayoutProps {
  children: ReactNode
  params: Promise<Record<string, string>>
}

/** A session that will not unseal is a visitor, not an error. */
async function signedIn(): Promise<boolean> {
  try {
    return Boolean(await openSession((await cookies()).get('heatse')?.value))
  } catch {
    return false
  }
}

/**
 * Every account page (SF 3 task 3): the consent gate (DS 12), then the
 * account shell with its menu (Baymard A1), then the page.
 *
 * A signed-out visitor is sent to login with the path they asked for, which
 * the proxy hands every request as `x-sitepath`; login validates it again
 * before following it. Both reads are the request's memoised ones (Phase 79):
 * the locale layout's store seed already unsealed the session and read the
 * profile, so the guard and the customer's name cost no request.
 *
 * The password-reset page is not under this layout: the mail's
 * `/account/reset` is redirected by the proxy to `/reset-password` before any
 * layout runs, so a visitor with no session can always reach it.
 */
export default async function Layout({ children, params }: LayoutProps) {
  const { lang = '' } = await params

  if (!(await signedIn())) {
    const path = (await headers()).get('x-sitepath')
    redirect(loginWithReturnPath(lang, path))
  }

  const profile = await getCustomerBasicProfile()
  const customerName = profile.isOk()
    ? (profile.value.firstName ?? '').trim()
    : ''

  // B210: which optional sections this shop shows. Three reads of the flag
  // payload the process already holds — no request of their own — so a shop
  // with no digital goods, points or bookings does not offer the pages.
  const [downloads, loyalty, bookings] = await Promise.all([
    accountDownloads(),
    accountLoyalty(),
    accountBookings(),
  ])

  const { t } = createTranslation('account-shell')
  const labels: AccountNavLabels = {
    orders: t('nav.orders'),
    cases: t('nav.cases'),
    reviews: t('nav.reviews'),
    addresses: t('nav.addresses'),
    paymentMethods: t('nav.paymentMethods'),
    wishlist: t('nav.wishlist'),
    downloads: t('nav.downloads'),
    giftCardBalance: t('nav.giftCardBalance'),
    loyalty: t('nav.loyalty'),
    bookings: t('nav.bookings'),
    questions: t('nav.questions'),
    profile: t('nav.profile'),
    security: t('nav.security'),
    privacy: t('nav.privacy'),
    agreements: t('nav.agreements'),
  }

  return (
    // SF 16 task 7 (plan V2): the theme's background. A fixed near-white
    // (rgb 247 248 252) sat on top of `--surface`/`--muted`, so the shell's
    // active item and every muted panel all but vanished.
    <div className="bg-background">
      {/* DS 12: a required document published since the last visit is asked
          about here, once, in front of every account page. */}
      <ConsentGateScene>
        <AccountFrame
          nav={accountNav({
            lang,
            labels,
            modules: { downloads, loyalty, bookings },
          }).map(item =>
            item.id === 'security'
              ? { ...item, href: hosted('/account/security', lang) }
              : item.id === 'paymentMethods'
                ? { ...item, href: hosted('/account/payment-methods', lang) }
                : item
          )}
          signOutHref={`/${lang}/sign-out`}
          labels={{
            heading: t('heading'),
            nav: t('navLabel'),
            signedInAs: t('signedInAs'),
            signOut: t('signOut'),
          }}
          {...(customerName ? { customerName } : {})}
        >
          {children}
        </AccountFrame>
      </ConsentGateScene>
    </div>
  )
}
