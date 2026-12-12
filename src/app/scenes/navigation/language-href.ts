'use server'

/**
 * language-href.ts — the page a language switch lands on (SF 11 task 3).
 *
 * The same page in the other language, with its query: a listing keeps its
 * filters. A CMS page's slug is the CMS's, and a page or post may not exist in
 * every language, so for those the target locale is asked first and a missing
 * one sends the shopper to that language's home rather than a 404. When the
 * CMS cannot answer, the path is kept: the page itself will say.
 *
 * `null` for a locale the store does not offer.
 */

import { servesPageType } from '../../[lang]/pages/[...slug]/landing'
import { readPost } from '../blog/post-scene'
import { readPageByUrl } from '../pages/page-scene'
import { cmsTarget, swapLocale } from './language-path'
import { storeRegions } from './navigation-data'

export async function languageHref(input: {
  to: string
  pathname: string
  search: string
}): Promise<string | null> {
  const locales = (await storeRegions()).map(region => region.locale)
  if (!locales.includes(input.to)) return null

  const href = swapLocale(input.pathname, input.search, input.to)
  const target = cmsTarget(input.pathname)
  if (!target) return href

  try {
    if (target.kind === 'page') {
      const read = await readPageByUrl(target.url, input.to)
      if (read.status !== 'success') return href
      return read.value && servesPageType(read.value.type)
        ? href
        : `/${input.to}`
    }
    const read = await readPost(target.slug, input.to)
    if (read.status !== 'success') return href
    return read.value ? href : `/${input.to}`
  } catch {
    return href
  }
}
