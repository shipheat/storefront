import {
  applyHomeSections,
  loadHomeData,
  type HomeCopy,
} from '@app/scenes/home/adapters'
import { loadHomeZones } from '@app/scenes/home/home-page'
import { HomeScene } from '@app/scenes/home/home-scene'
import { isStorefrontLang } from '@app/lib/request-lang'
import { servePlacement } from '@app/scenes/recommendations/serve-placement'
import { getStoreSettings } from '@paakd/actions'
import { notFound } from 'next/navigation'
import createTranslation from 'next-translate/createTranslation'

interface Props {
  params: Promise<{ lang: string }>
}

/**
 * The home page's own SEO component when the CMS holds one (SF Phase 14 §5),
 * else the store name and slogan as ever. `loadHomeZones` is cached per
 * request, so this shares the page's read.
 */
export async function generateMetadata({ params }: Props) {
  const { lang } = await params
  if (!isStorefrontLang(lang)) notFound()
  const [settings, zones] = await Promise.all([
    getStoreSettings(lang),
    loadHomeZones(lang),
  ])

  if (zones.seo) {
    return {
      title: zones.seo.title,
      ...(zones.seo.description ? { description: zones.seo.description } : {}),
    }
  }

  // SF 17: with no settings to read, the layout's store name stands — not a
  // placeholder in English.
  if (!settings.isOk()) return {}
  return {
    // B533: the store's name alone. As a plain title it went through the
    // layouts' template, "%s · <store>", and named the store twice.
    title: { absolute: settings.value.data.value.storeName },
    description: settings.value.data.value.slogan,
  }
}

/** The home page's own words, in the shopper's language (SF 25, SF 28). */
function homeCopy(): Partial<HomeCopy> {
  const { t } = createTranslation('common')
  return {
    heroCta: t('home.heroCta'),
    categoriesTitle: t('home.categoriesTitle'),
    productsTitle: t('home.productsTitle'),
    bookCta: t('home.bookCta'),
    bookingTitle: t('home.bookingTitle'),
    bookingText: t('home.bookingText'),
    bookingAll: t('home.bookingAll'),
    dealCta: t('home.dealCta'),
  }
}

/**
 * The home route: load, adapt, mount. Every section on the page comes from
 * `@paakd/design`, and the only mapping happens in `scenes/home/adapters`.
 *
 * SF Phase 14 §5: the fixed sections and the CMS zones are loaded together —
 * one await, not one after the other — then each fixed section reads the CMS
 * first. A shop with no home document gets exactly the page it got before.
 * SF 24 (W43): the shopper's `home_personalized` shelf is served in the same
 * await; no shelf draws nothing.
 */
export default async function HomePage({ params }: Props) {
  const { lang } = await params
  // B364: `/favicon.ico` and the proxy's other skipped paths land here with
  // that segment as the language. Next renders this page alongside the
  // layout, so the layout's own check cannot stop these reads.
  if (!isStorefrontLang(lang)) notFound()
  const copy = homeCopy()
  const [loaded, zones, shelf] = await Promise.all([
    loadHomeData(lang, copy),
    loadHomeZones(lang),
    servePlacement({ placement: 'home_personalized', locale: lang }),
  ])
  // SF Phase 14 §5: each fixed section takes its content from the block of its
  // kind in the home document, and keeps today's where the editor filled none.
  const model = applyHomeSections(
    loaded,
    { blocks: zones.sections, resolved: zones.resolved },
    copy
  )

  return (
    <div data-testid="home-page">
      <HomeScene model={model} zones={zones} {...(shelf ? { shelf } : {})} />
    </div>
  )
}
