import { isStorefrontLang } from '@app/lib/request-lang'
import {
  bookingsSwitchedOn,
  loadServiceLinks,
} from '@app/scenes/booking/services'
import { ServiceMenuScene } from '@app/scenes/booking/service-menu-scene'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound } from 'next/navigation'

interface Props {
  params: Promise<{ lang: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  if (!isStorefrontLang(lang)) notFound()
  if (!(await bookingsSwitchedOn())) notFound()
  const { t } = createTranslation('bookings')
  return { title: t('menu.title') }
}

/**
 * `/[lang]/book` — the salon's menu of services (SF 28; the Treatwell audit's
 * 1.1): every service the shop offers online, each opening its own page,
 * where the option, the professional and the time are chosen.
 *
 * `storefront.module.bookings` off, and the page answers 404 before it reads
 * anything (AF-Q3, AF-Q4). On with nothing bookable, it says so warmly. A menu
 * that cannot be read throws — the error page, not an empty menu.
 */
export default async function BookPage({ params }: Props) {
  const { lang } = await params
  if (!isStorefrontLang(lang)) notFound()
  if (!(await bookingsSwitchedOn())) notFound()

  const read = await loadServiceLinks(lang)
  if (!read.ok) throw new Error(read.reason)

  const { t } = createTranslation('bookings')
  const { t: tc } = createTranslation('common')
  return (
    <ServiceMenuScene
      services={read.services}
      locale={lang}
      labels={{
        title: t('menu.title'),
        intro: t('menu.intro'),
        book: t('menu.book'),
        empty: t('menu.empty'),
        durationRange: t('menu.durationRange'),
        // The price prefix the listing tiles already use.
        from: tc('listingTile.price.from'),
      }}
    />
  )
}
