import { getSupportedLocale } from '@paakd/actions'
import type { NavLink, RegionOption } from '@paakd/design'
import { cache } from 'react'

/**
 * The service links in the utility bar and the mobile drawer. Strapi has no
 * header-menu collection, so this is the storefront's own list; when one is
 * added, `getHeaderData`'s `utilityLinks` option is where it plugs in. SF 17:
 * worded by `t`, the `common` bundle's (`navigation.utility.*`).
 */
export function utilityLinks(
  lang: string,
  t: (_key: string) => string
): NavLink[] {
  return [
    { label: t('navigation.utility.help'), href: `/${lang}/help` },
    { label: t('navigation.utility.trackOrder'), href: `/${lang}/track-order` },
    {
      label: t('navigation.utility.giftCardBalance'),
      href: `/${lang}/gift-card-balance`,
    },
    { label: t('navigation.utility.contact'), href: `/${lang}/contact-page` },
  ]
}

/**
 * The store's published locales, as the region selector's options. Mapped
 * once per request: the header and the footer both ask (Phase 79).
 */
export const storeRegions = cache(async (): Promise<RegionOption[]> => {
  const result = await getSupportedLocale()
  if (!result.isOk()) return []

  return result.value.data.value.locales.map(locale => ({
    // A BCP 47 tag's region subtag is the second part: `en-GB` → `GB`.
    code: locale.code.split('-')[1] ?? locale.code.slice(0, 2).toUpperCase(),
    label: locale.name,
    locale: locale.code,
  }))
})
