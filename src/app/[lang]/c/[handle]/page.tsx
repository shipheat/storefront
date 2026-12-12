import { HeaderActive } from '@app/scenes/navigation/header-active'
import { loadFinder } from '@app/scenes/pages/finder-load'
import { FinderSlot } from '@app/scenes/pages/finder-slot'
import {
  ListingSlot,
  loadListing,
  type ListingSearchParams,
} from '@app/scenes/pages/listing-slot'
import {
  activeNavId,
  composePage,
  PageScene,
} from '@app/scenes/pages/page-scene'
import { requestOrigin, toMetadata } from '@app/scenes/pages/seo'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import {
  categoryPath,
  categorySubject,
  readCategoryLanding,
  worldOf,
} from './category'
import { StorefrontEvent } from '@app/scenes/extensions/storefront-events'

interface Props {
  params: Promise<{ lang: string; handle: string }>
  searchParams: Promise<ListingSearchParams>
}

/** The live category at this handle, or null. A catalogue outage throws. */
async function categoryLanding(lang: string, handle: string) {
  const read = await readCategoryLanding(handle, lang)
  if (read.status === 'failed') throw new Error(read.reason)
  return read.value
}

/**
 * The CMS page's SEO over the category's own name and description. One
 * canonical for every sort, filter and page of the listing: the query is the
 * listing's, not a different page.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, handle } = await params
  // A catalogue outage is the body's to report; the metadata adds nothing.
  const landing = await categoryLanding(lang, handle).catch(() => null)
  if (!landing) return {}
  const origin = await requestOrigin()
  return toMetadata(landing.page?.seo, {
    title: landing.category.name,
    ...(landing.category.description
      ? { description: landing.category.description }
      : {}),
    path: categoryPath(handle),
    locale: lang,
    ...(origin ? { origin } : {}),
  })
}

/**
 * `/[lang]/c/<handle>` — a category landing (SF Phase 1 §4): the shop
 * category by its handle (`GetProductCategoryBySlug`), and the CMS page that
 * references it (`getPageByCommerceRef`). With a page: its `above`, the
 * product listing, its `below`. Without one: the listing alone, the category
 * as its header.
 *
 * The listing owns `searchParams` (sort, filters, page — DS 4's URL
 * contract); the CMS page is read and composed without them, so a change to
 * the query re-renders the same page around a different listing. Like the
 * landing route, no segment config: the `[lang]` layout renders per request,
 * CMS reads are tagged `api/meta-pages`, and the catalogue is read live.
 */
export default async function CategoryPage({ params, searchParams }: Props) {
  const { lang, handle } = await params
  const landing = await categoryLanding(lang, handle)
  if (!landing) notFound()

  const subject = categorySubject(landing, handle, lang)
  const query = await searchParams
  const [composed, listing, finder] = await Promise.all([
    landing.page
      ? composePage(
          // The listing slot is drawn only for a page with a commerce ref;
          // this one was found by it, so it is this category's.
          {
            ...landing.page,
            commerce: {
              kind: 'category',
              id: landing.category.id,
              handle,
            },
          },
          { locale: lang, href: subject.href }
        )
      : null,
    loadListing(subject, query, { locale: lang }),
    // SF 9: the category's guided finder — its first question in the first
    // paint; none (and no space kept) where the category has no finder.
    loadFinder(subject, query),
  ])

  return (
    <div data-testid="category-page">
      <StorefrontEvent
        name="collection_viewed"
        context={{
          collection: { id: landing.category.id, title: landing.category.name },
        }}
      />
      <HeaderActive id={activeNavId(worldOf(landing), categoryPath(handle))} />
      <main>
        <PageScene
          composed={composed}
          locale={lang}
          slots={{
            listing: (
              <>
                {finder ? <FinderSlot data={finder} locale={lang} /> : null}
                <ListingSlot data={listing} locale={lang} />
              </>
            ),
          }}
        />
      </main>
    </div>
  )
}
