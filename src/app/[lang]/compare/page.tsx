import { parseCompareIds } from '@app/scenes/compare/compare-ids'
import { CompareScene } from '@app/scenes/compare/compare-scene'
import { loadCompare } from '@app/scenes/compare/load-compare'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'

interface Props {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ ids?: string | string[] }>
}

/**
 * `/[lang]/compare?ids=` — up to four products side by side (SF 9 task 03,
 * Baymard P12). Rendered on the server from the ids in the URL, so a link
 * opened in another browser compares the same products; the products are one
 * batched read (`load-compare.ts`). Per URL, so dynamic; not a page to index.
 */
export const dynamic = 'force-dynamic'

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('common')
  return {
    title: t('compare.page.heading'),
    robots: { index: false, follow: true },
  }
}

export default async function ComparePage({ params, searchParams }: Props) {
  const [{ lang }, query] = await Promise.all([params, searchParams])
  const model = await loadCompare(parseCompareIds(query.ids), lang)

  return (
    <main data-testid="compare-route">
      <CompareScene
        lang={lang}
        columns={model.columns}
        rowLabels={model.rowLabels}
      />
    </main>
  )
}
