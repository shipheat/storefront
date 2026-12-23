import { loadSearch } from '@app/scenes/search/load-search'
import { SearchScene } from '@app/scenes/search/search-scene'
import type { ListingSearchParams } from '@app/scenes/pages/listing-slot'
import { Container } from '@paakd/design'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { redirect } from 'next/navigation'

interface Props {
  params: Promise<{ lang: string }>
  searchParams: Promise<ListingSearchParams>
}

/**
 * `/[lang]/search?q=&sort=&page=` — the search overlay's submit target (SF
 * Phase 3, task 8): products and help content for the query (L13), a
 * merchant's redirect followed (L14), synonyms applied by the backend (L12),
 * popular searches when nothing matched.
 *
 * Per query, so dynamic; and a results page is not a page to index.
 */
export const dynamic = 'force-dynamic'

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('search')
  return {
    title: t('meta.title'),
    robots: { index: false, follow: true },
  }
}

export default async function SearchPage({ params, searchParams }: Props) {
  const [{ lang }, query] = await Promise.all([params, searchParams])
  const data = await loadSearch(query, { lang })

  // Not permanent: a merchant moves a redirect whenever they like (L14).
  if (data.kind === 'redirect') redirect(data.href)

  return (
    <Container>
      <SearchScene
        q={data.q}
        query={data.query}
        page={data.page}
        model={data.model}
        rankingRevisionId={data.rankingRevisionId}
        content={data.content}
        contentTotal={data.contentTotal}
        popular={data.popular}
        locale={lang}
        {...(data.didYouMean ? { didYouMean: data.didYouMean } : {})}
        {...(data.shelf ? { shelf: data.shelf } : {})}
      />
    </Container>
  )
}
