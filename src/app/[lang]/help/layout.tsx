import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import type { ReactNode } from 'react'

/** SF 17: the help pages' title in the page's language (`help`). */
export function generateMetadata(): Metadata {
  const { t } = createTranslation('help')
  return { title: t('title'), description: t('description') }
}

/**
 * `/[lang]/help`. SF 16 task 10: the search sheet over it served a hard-coded
 * list and was removed (user's decision, 2026-10-03), so the layout no longer
 * has a `modal` slot. `/help/<slug>` falls through to the CMS catch-all
 * (`[lang]/[...slug]`): the CMS page at that path, or the not-found page.
 */
export default function HelpLayout({ children }: { children: ReactNode }) {
  return children
}
