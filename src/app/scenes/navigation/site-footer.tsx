import { getStoreName, shopRegions } from '@paakd/actions'
import { getFooterData } from '@paakd/design/actions'
import createTranslation from 'next-translate/createTranslation'
import { newsletterFormLabels } from '../home/newsletter-labels'
import { storeRegions } from './navigation-data'
import { ShopRegionSwitch } from './shop-region-switch'
import { SiteFooterClient } from './site-footer-client'

/**
 * The storefront's footer: the design package's `Footer` block fed with the
 * Strapi footer menus, the store's locales and its name — and, B690, its
 * newsletter's words in the page's language (the block's own are English).
 */
export async function SiteFooter({ lang }: { lang: string }) {
  const { t } = createTranslation('common')
  const regions = await storeRegions()
  const [data, storeName, shop] = await Promise.all([
    getFooterData(lang, {
      regions,
      region: regions.find(region => region.locale === lang) ?? regions[0],
      newsletter: {
        title: t('footer.newsletterTitle'),
        text: t('footer.newsletterText'),
      },
    }),
    getStoreName(lang),
    shopRegions(),
  ])

  return (
    <SiteFooterClient
      data={data}
      lang={lang}
      storeName={storeName}
      labels={{ newsletter: newsletterFormLabels(t) }}
      regionSlot={
        shop.ok ? (
          <ShopRegionSwitch regions={shop.regions} currentId={shop.currentId} />
        ) : null
      }
    />
  )
}
