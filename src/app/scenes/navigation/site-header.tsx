import {
  getCategoryTree,
  getPopularSearches,
  shopRegions,
} from '@paakd/actions'
import { USPBar } from '@paakd/design'
import { getHeaderData, getUspItems } from '@paakd/design/actions'
import createTranslation from 'next-translate/createTranslation'
import { bookingsOffered } from '../booking/services'
import { toCategoryPanels } from './category-menu'
import { storeRegions, utilityLinks } from './navigation-data'
import { ShopRegionSwitch } from './shop-region-switch'
import { StoreHeader } from './store-header'

/** How many popular searches the header search offers. */
const POPULAR_SEARCHES = 6

/**
 * The storefront's header: the design package's `Header` block fed with this
 * app's navigation and regions. `primary` is the shop's category tree, two
 * levels (SF 23, W33); a catalogue that cannot be read renders no worlds
 * rather than a broken header.
 *
 * SF 4: mounted once, by the locale layout. The customer, the badges and the
 * active world are read from `@paakd/store` in `StoreHeader`, so they move
 * without this server component rendering again; a page names its world with
 * `HeaderActive`.
 *
 * SF 28 (DB-Q1): while the shop offers bookings, the header leads with "Book
 * an appointment" (`bookingsOffered`); a switched-off module draws none.
 */
export async function SiteHeader({ lang }: { lang: string }) {
  const { t: tc } = createTranslation('common')
  const [regions, tree, popularSearches, offered] = await Promise.all([
    storeRegions(),
    getCategoryTree(),
    // SF 23 (W35): what the search overlay offers before anything is typed.
    getPopularSearches(POPULAR_SEARCHES),
    // SF 28 (DB-Q1): "Book an appointment", while the shop offers bookings
    // (`storefront.module.bookings` on and a service to book).
    bookingsOffered(),
  ])
  const [data, usps, shop] = await Promise.all([
    getHeaderData(lang, {
      primary:
        tree.status === 'success'
          ? toCategoryPanels(tree.value, lang, name =>
              tc('navigation.viewAll', { name })
            )
          : [],
      utilityLinks: utilityLinks(lang, tc),
      regions,
      region: regions.find(region => region.locale === lang) ?? regions[0],
      searchPlaceholder: tc('navigation.searchPlaceholder'),
      popularSearches,
      logoHref: `/${lang}`,
    }),
    getUspItems(lang),
    // SF 11: the shop regions, each with its currency.
    shopRegions(),
  ])

  // SF 3: shown by `StoreHeader` only while the store holds a customer.
  const { t } = createTranslation('account-shell')

  return (
    <>
      <StoreHeader
        signOut={{ label: t('signOut'), href: `/${lang}/sign-out` }}
        utilitySlot={
          shop.ok ? (
            <ShopRegionSwitch
              regions={shop.regions}
              currentId={shop.currentId}
            />
          ) : null
        }
        data={data}
        lang={lang}
        {...(offered
          ? { book: { href: `/${lang}/book`, label: tc('navigation.book') } }
          : {})}
        hrefs={{
          account: `/${lang}/account`,
          wishlist: `/${lang}/wishlist`,
          cart: `/${lang}/cart`,
        }}
      />
      <USPBar
        items={usps}
        className="hidden border-b border-border py-2 md:block"
      />
      {/* SF 16 task 7 (plan V9): phones had no delivery or returns promise at
          all; the compact bar shows one at a time. */}
      <USPBar
        items={usps}
        variant="compact"
        className="border-b border-border py-2 md:hidden"
      />
    </>
  )
}
