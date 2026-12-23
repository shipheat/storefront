import {
  cartLineCount,
  getCustomerAccess,
  getCustomerBasicProfile,
  getCustomerSession,
  getStoreName,
  listApplicableDocuments,
  wishlistCount,
} from '@paakd/actions'
import { openSession } from '@app/lib/paakd'
import { UiTimingsProvider, UiWordsProvider, ZoneProvider } from '@paakd/design'
import type { BasicCustomer } from '@paakd/entities'
import { StoreProvider, type AppStoreSeed } from '@paakd/store'
import type { Metadata } from 'next'
import { cookies, draftMode } from 'next/headers'
import { notFound } from 'next/navigation'
import createTranslation from 'next-translate/createTranslation'
import type { ReactNode } from 'react'

import { LazyCookieBannerScene } from '@/app/scenes/legal/cookie-banner-lazy'
import { TermsNoticeScene } from '@/app/scenes/legal/terms-notice-scene'
import MaintenanceBanner from '@/app/scenes/maintenance/banner'
import { storeRegions } from '@/app/scenes/navigation/navigation-data'
import {
  CheckoutChromeFooter,
  CheckoutChromeHeader,
} from '@/app/scenes/navigation/checkout-chrome'
import { SiteChrome } from '@/app/scenes/navigation/site-chrome'
import { SiteFooter } from '@/app/scenes/navigation/site-footer'
import { SiteHeader } from '@/app/scenes/navigation/site-header'
import DraftBanner from '@/app/scenes/preview/draft-banner'
import { pageReadsCart } from '@/app/lib/cart-pages'
import { isStorefrontLang } from '@/app/lib/request-lang'
import { shopTimeZone } from '@/app/lib/shop-zone'
import { AccessProvider } from '@/app/scenes/session/access'
import { LazySessionRefresh } from '@/app/scenes/session/session-refresh-lazy'
import { LazySupportViewBar } from '@/app/scenes/session/support-view-lazy'
import { loadStorefrontPixelPlan } from '@/app/scenes/extensions/load'
import { PixelHost } from '@/app/scenes/extensions/pixel-host'
import { StorefrontPageView } from '@/app/scenes/extensions/storefront-events'
import { RankingAttributionConsent } from '@/app/scenes/ranking/ranking-grid-events'
import { storefrontUiTimings } from '@/app/lib/runtime-settings'

type RootLayoutProps = {
  children: ReactNode
  params: Promise<Record<string, string>>
}

export async function generateMetadata({
  params,
}: RootLayoutProps): Promise<Metadata> {
  const { lang } = await params
  if (!isStorefrontLang(lang)) notFound()
  const storeName = await getStoreName(lang)

  // SF 17: the store's name in the locale's language, and the template the
  // pages below show their own titles in. B533: `absolute`, not `default`:
  // Next applies the root layout's template to a `default`, so every page
  // without a title of its own was titled "Store · Store".
  return {
    title: { absolute: storeName, template: `%s · ${storeName}` },
  }
}

/**
 * Whether there is a customer session, for the cookie banner to know which of
 * the two records an acceptance belongs in — and, SF 12 task 7, whether it is
 * a support view (Phase 105), for the banner every page shows during one.
 *
 * A session that will not unseal is a guest, not an error: which record an
 * acceptance goes into must never be the thing that breaks every page in the
 * shop, scoped to the current request.
 */
async function sessionState(): Promise<{
  signedIn: boolean
  support?: { customerEmail: string; endsAt: string }
}> {
  try {
    const session = await openSession((await cookies()).get('heatse')?.value)
    if (!session) return { signedIn: false }
    return { signedIn: true }
  } catch {
    return { signedIn: false }
  }
}

/**
 * What the browser's store starts from (SF 4). Every read here is memoised per
 * request (Phase 79) and made by the header anyway, so seeding costs nothing
 * extra. The customer is copied field by field: the profile is a wire message.
 */
async function storeSeed(lang: string): Promise<AppStoreSeed> {
  const [profile, token, cartItems, saved, locales, storeName, timeZone] =
    await Promise.all([
      getCustomerBasicProfile(),
      getCustomerSession(),
      // B542: the cart and the checkout read the whole cart anyway; there
      // the count comes from that read, not from a second request.
      pageReadsCart().then(fromCart => cartLineCount({ fromCart })),
      wishlistCount(),
      storeRegions(),
      getStoreName(lang),
      shopTimeZone(),
    ])
  const customer: BasicCustomer | null = profile.isOk()
    ? {
        customerId: profile.value.customerId,
        email: profile.value.email,
        ...(profile.value.firstName
          ? { firstName: profile.value.firstName }
          : {}),
        ...(profile.value.lastName ? { lastName: profile.value.lastName } : {}),
        ...(profile.value.otherNames
          ? { otherNames: profile.value.otherNames }
          : {}),
      }
    : null

  return {
    customer,
    sessionTokenExpiresAt:
      token.status === 'success'
        ? (token.value?.accessToken.expiresAt ?? null)
        : null,
    cartItemCount: cartItems,
    wishlistCount: saved,
    shop: { storeName, locales, timeZone },
  }
}

export default async function RootLayout({
  children,
  params,
}: RootLayoutProps) {
  const { lang } = await params
  // B364: the proxy lets `/_next/static`, `/favicon.ico`, `/images` and a few
  // more through without a language. A file none of them has (a chunk from
  // before a redeploy, a favicon) then reached here with that segment as its
  // language: a 200 storefront page, every read failing with "Sitepath missing
  // from request". It is not a language, so it is not a page.
  if (!isStorefrontLang(lang)) notFound()
  const { t } = createTranslation('common')
  // Phase 58: an editor in draft mode is told so on every page.
  const { isEnabled: draft } = await draftMode()

  // DS 12: the shop's own `cookies` document, and whether there is a session
  // to record an acceptance against. Both are read here because neither is
  // knowable in the browser — the applicable list is an RPC and the session
  // cookie is sealed and httpOnly. A failed read means no banner, which is
  // the same as a shop that has published no cookie policy.
  const applicable = await listApplicableDocuments({})
  const cookieDocument =
    applicable.status === 'success'
      ? applicable.value.find(one => one.type === 'cookies')
      : undefined
  // SF 12 task 2: guest, support view or customer, for every control below
  // to read without a fetch. From the session alone: no request (D13).
  // B994: how long the controls wait before they ask, the shop config's `ui`;
  // a browser bundle cannot read the config, so it rides the provider.
  const [session, seed, access, pixels, timings] = await Promise.all([
    sessionState(),
    storeSeed(lang),
    getCustomerAccess(),
    loadStorefrontPixelPlan({ locale: lang }),
    storefrontUiTimings(),
  ])

  return (
    <UiWordsProvider
      words={{
        // B982: every dialog's and sheet's close, every spinner, search lists.
        close: t('ui.close'),
        loading: t('ui.loading'),
        suggestions: t('ui.suggestions'),
        carousel: {
          previousSlide: t('home.heroPreviousSlide'),
          nextSlide: t('home.heroNextSlide'),
          goToSlide: t('home.heroGoToSlide'),
          slidePosition: t('home.heroSlidePosition'),
          slide: t('home.heroSlide'),
          progress: t('home.heroProgress'),
        },
      }}
    >
      <UiTimingsProvider timings={timings}>
        <StoreProvider seed={seed}>
          {/* B487: every time below is read in the shop's zone and names it — a
          shopper may be abroad. */}
          <ZoneProvider zone={seed.shop.timeZone} named>
            <AccessProvider access={access}>
              {pixels ? <PixelHost plan={pixels} scope="storefront" /> : null}
              {pixels ? <StorefrontPageView /> : null}
              <RankingAttributionConsent />
              {session.support ? (
                <LazySupportViewBar
                  lang={lang}
                  customerEmail={session.support.customerEmail}
                  endsAt={session.support.endsAt}
                  renderedAt={new Date().toISOString()}
                />
              ) : null}
              {draft && <DraftBanner lang={lang} />}
              {/* Phase 52: read server-side, so a shop that has something to say says
          it on the first paint rather than after hydration. */}
              <MaintenanceBanner />
              {session.signedIn && !session.support ? (
                <TermsNoticeScene
                  {...(applicable.status === 'success'
                    ? { documents: applicable.value }
                    : {})}
                  lang={lang}
                />
              ) : null}
              {/* SF 4: the header and footer are mounted here, once, instead of by
          every page; the routes that never had them render without. */}
              <SiteChrome
                header={<SiteHeader lang={lang} />}
                footer={<SiteFooter lang={lang} />}
                // B694: the checkout's own, with nothing to wander off to.
                checkoutHeader={<CheckoutChromeHeader lang={lang} />}
                checkoutFooter={<CheckoutChromeFooter lang={lang} />}
              >
                  {children}
              </SiteChrome>
              <LazyCookieBannerScene
                {...(cookieDocument ? { document: cookieDocument } : {})}
                signedIn={session.signedIn}
              />
              <LazySessionRefresh />
            </AccessProvider>
          </ZoneProvider>
        </StoreProvider>
      </UiTimingsProvider>
    </UiWordsProvider>
  )
}
