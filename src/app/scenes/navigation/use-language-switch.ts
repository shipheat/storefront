'use client'

import type { RegionOption } from '@paakd/design'
import { useCallback } from 'react'
import { languageHref } from './language-href'
import { loadPage } from './load-page'

/**
 * The language selector's `onChange` (SF 11 task 3). The selector answers
 * with a region code; its locale is the language. Where to go is the server's
 * to say (`languageHref`: the same page and query, or the new language's home
 * when a CMS page is not written in it). The path and query are read when the
 * shopper chooses, not rendered in: the header outlives navigations. The
 * switch is a full page load: `<html lang>` is the root layout's, which a
 * client navigation between locales does not render again.
 */
export function useLanguageSwitch(regions: readonly RegionOption[]) {
  return useCallback(
    (code: string) => {
      const region = regions.find(entry => entry.code === code)
      if (!region) return
      void languageHref({
        to: region.locale,
        pathname: window.location.pathname,
        search: window.location.search,
      })
        .then(href => {
          if (href) loadPage(href)
        })
        .catch(() => undefined)
    },
    [regions]
  )
}
