import { getStoreName, returnHref } from '@paakd/actions'
import { readHostedReturn } from '@paakd/core/hosted-return'
import { configPropFromEnv } from '@paakd/config'
import { CheckoutFooter } from '@paakd/design'
import { getFooterBottomMenu } from '@paakd/design/actions'
import { cookies } from 'next/headers'
import createTranslation from 'next-translate/createTranslation'

import { LazyCookieSettingsLink } from '../legal/cookie-banner-lazy'
import { LazyCheckoutHeaderClient } from './checkout-header-lazy'
import { MAIN_CONTENT_ID } from './main-content'

// The same server-only cookie contracts as Actions' cart-cookie/placed-cart.
const CART_COOKIE = 'heatca'
const PLACED_CART_COOKIE = 'heatpo'

/**
 * B694: the checkout's header and footer. The owner's words: "just the cart
 * icon for going back to cart and the shop name/logo. We do not want
 * distractions." Mounted by the locale layout beside the shop's own, and
 * drawn by `SiteChrome` on the checkout's routes.
 */

export async function CheckoutChromeHeader({ lang }: { lang: string }) {
  const { t } = createTranslation('common')
  const [storeName, jar, note] = await Promise.all([
    getStoreName(lang),
    cookies(),
    readHostedReturn(configPropFromEnv()).catch(() => null),
  ])
  let returnUrl = ''
  if (
    note?.cartId &&
    (note.cartId === jar.get(CART_COOKIE)?.value ||
      note.cartId === jar.get(PLACED_CART_COOKIE)?.value)
  ) {
    returnUrl = returnHref(note.returnUrl)
  }
  return (
    <LazyCheckoutHeaderClient
      storeName={storeName}
      homeHref={returnUrl || `/${lang}`}
      cartHref={`/${lang}/cart`}
      mainId={MAIN_CONTENT_ID}
      {...(returnUrl
        ? {
            returnLink: {
              href: returnUrl,
              label: t('checkoutChrome.backToShop', { shop: storeName }),
            },
          }
        : {})}
      labels={{
        skipToContent: t('checkoutChrome.skipToContent'),
        backToCart: t('checkoutChrome.backToCart'),
      }}
    />
  )
}

/**
 * The legal row of the shop's footer (Strapi `footer-bottom`: terms, privacy,
 * returns, imprint), which the law wants in reach while paying, and nothing
 * else of it. A menu that cannot be read draws the shop's name alone.
 */
export async function CheckoutChromeFooter({ lang }: { lang: string }) {
  const { t } = createTranslation('common')
  const [storeName, bottom] = await Promise.all([
    getStoreName(lang),
    getFooterBottomMenu(lang),
  ])
  const legal = bottom.isOk()
    ? bottom.value.data.value.items.map(link => ({
        label: link.title,
        href: link.url,
      }))
    : []
  return (
    <>
      <CheckoutFooter
        storeName={storeName}
        legal={legal}
        year={new Date().getFullYear()}
        labels={{ legal: t('checkoutChrome.legal') }}
      />
      {/* Phase 131: Cookie settings on the checkout too. */}
      <div className="flex justify-center pb-4">
        <LazyCookieSettingsLink />
      </div>
    </>
  )
}
