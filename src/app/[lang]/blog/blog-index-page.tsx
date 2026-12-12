import { blogIndexLabels } from '@app/scenes/blog/labels'
import {
  BlogIndexScene,
  loadBlogIndex,
  parsePageParam,
  type BlogIndexView,
} from '@app/scenes/blog/index-scene'
import { HeaderActive } from '@app/scenes/navigation/header-active'
import { activeNavId } from '@app/scenes/pages/page-scene'
import { requestOrigin, toMetadata } from '@app/scenes/pages/seo'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound } from 'next/navigation'

/**
 * What `/[lang]/blog` and `/[lang]/blog/category/[slug]` share, kept beside
 * the routes (a `page.tsx` may export only what Next expects of a page).
 * The two differ only in the category: the path names it, `?page=` pages it.
 */

export interface BlogIndexSearchParams {
  page?: string | string[]
}

/**
 * The index view, or null for an unknown category. A CMS that cannot be read
 * throws — the error page, not a 404 a crawler would believe (D41).
 */
async function readView(
  lang: string,
  page: number,
  category?: string
): Promise<BlogIndexView | null> {
  const read = await loadBlogIndex(lang, page, category)
  if (read.status === 'failed') throw new Error(read.reason)
  return read.value
}

/** `generateMetadata` for either index: its SEO, and a canonical per page. */
export async function blogIndexMetadata(
  lang: string,
  searchParams: BlogIndexSearchParams,
  category?: string
): Promise<Metadata> {
  const page = parsePageParam(searchParams.page)
  // A CMS outage is the body's to report; the metadata simply adds nothing.
  const view = await readView(lang, page, category).catch(() => null)
  if (!view) return {}
  const origin = await requestOrigin()
  return toMetadata(view.seo, {
    title: view.title,
    ...(view.description ? { description: view.description } : {}),
    ...(view.image ? { image: view.image } : {}),
    path: page > 1 ? `${view.path}?page=${page}` : view.path,
    locale: lang,
    ...(origin ? { origin } : {}),
  })
}

/**
 * The index between the site header (in the blog's world, L7) and footer.
 * A function the route awaits, not a component it renders, so the 404 and
 * the error are thrown by the route itself.
 */
export async function renderBlogIndex(
  lang: string,
  searchParams: BlogIndexSearchParams,
  category?: string
) {
  const view = await readView(lang, parsePageParam(searchParams.page), category)
  if (!view) notFound()
  const { t } = createTranslation('blog')

  return (
    <div data-testid="blog-index-route">
      <HeaderActive id={activeNavId(null, view.path)} />
      <main>
        <BlogIndexScene view={view} locale={lang} labels={blogIndexLabels(t)} />
      </main>
    </div>
  )
}
