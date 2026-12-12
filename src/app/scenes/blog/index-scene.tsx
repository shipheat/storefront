import 'server-only'

import {
  getBlogIndex,
  listBlogCategories,
  listPosts,
  type ActionResult,
} from '@paakd/actions'
import {
  BlogIndex,
  proseText,
  type BlogIndexLabels,
  type BlogIndexModel,
  type MediaImage,
  type SeoModel,
} from '@paakd/design'
import { cache } from 'react'
import { ClientLink } from '../../../lib/client-link'
import { localiseHref, toMediaImage } from '@paakd/design/cms-page'
import {
  composePage,
  PageScene,
  readPageByUrl,
  type ComposedPage,
} from '../pages/page-scene'
import { blogCategoryPath, blogIndexPath, toBlogIndexModel } from './adapters'

/**
 * index-scene.tsx — the blog's index and a category's filtered index (SF
 * Phase 1, task 5).
 *
 * URL state, so every page of the index is a link a crawler and the back
 * button can follow: the category is the path (`/blog/category/<slug>`), the
 * page is `?page=<n>` (page 1 is the bare path). The chips are the
 * categories' own links and the pager `hrefForPage`, so `BlogIndex` renders on
 * the server and works without JavaScript.
 *
 * A category exists when `listBlogCategories` lists its slug — one read that
 * also gives the chips, and the category's name and description for its
 * header; an unknown slug is `null` (the route's 404).
 *
 * Without a `blog-settings` title the index is called "Blog" — the word in
 * each of the storefront's languages, and `generateMetadata` (which runs
 * before next-translate loads a page's namespaces) needs it too.
 *
 * The blog-index meta-page (the seed stores one at url `/blog`) is the front
 * page's frame: its `above` sections render before the index and its `below`
 * sections after, on page 1; its SEO component is the index's. When its
 * `above` draws a hero — an `h1` — the index drops its own title so the page
 * keeps one `h1`. `pages/[...slug]` never serves it (D41).
 */

/** The url the blog-index meta-page is stored under (the seed's; D40). */
const BLOG_INDEX_PAGE_URL = '/blog'

/** A description is cut here — what a result snippet shows. */
const DESCRIPTION_LENGTH = 160

export interface BlogIndexView {
  index: BlogIndexModel
  /** The blog-index meta-page around the front page's first page. */
  page: ComposedPage | null
  /** Where this index is served under the locale: `/blog`, `/blog/category/news`. */
  path: string
  /** For `generateMetadata`: the index's own title, description and image. */
  title: string
  description?: string
  image?: MediaImage
  /** The blog-index meta-page's SEO component (the front page only). */
  seo?: SeoModel
}

/** `?page=` → a page number; anything but a positive integer is page 1. */
export function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value
  if (!raw || !/^\d+$/.test(raw)) return 1
  const page = Number(raw)
  return Number.isSafeInteger(page) && page >= 1 ? page : 1
}

/** Page `page` of the index at `path`: page 1 is the bare path. */
export function blogPageHref(locale: string, path: string, page: number) {
  const href = localiseHref(locale, path)
  return page <= 1 ? href : `${href}?page=${page}`
}

const shorten = (text: string): string | undefined => {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return undefined
  return clean.length <= DESCRIPTION_LENGTH
    ? clean
    : `${clean.slice(0, DESCRIPTION_LENGTH - 1).trimEnd()}…`
}

/** An editor's canonical names one page; page 3 is not the page they meant. */
function withoutCanonical(seo: SeoModel): SeoModel {
  const copy = { ...seo }
  delete copy.canonical
  return copy
}

const failed = (reason: string): ActionResult<never> => ({
  status: 'failed',
  reason,
})

/**
 * The index at `?page=<page>` — of the whole blog, or of `categorySlug`. Once
 * per request, so the metadata and the body share the reads. `null`: no such
 * category. `failed`: the CMS could not be read — an error, not a 404 (D41).
 */
export const loadBlogIndex = cache(
  async (
    locale: string,
    page: number,
    categorySlug?: string
  ): Promise<ActionResult<BlogIndexView | null>> => {
    const [settings, categories, metaPage] = await Promise.all([
      getBlogIndex(locale),
      listBlogCategories(locale),
      categorySlug
        ? Promise.resolve(null)
        : readPageByUrl(BLOG_INDEX_PAGE_URL, locale),
    ])
    if (settings.status !== 'success') return failed(settings.reason)
    if (categories.status !== 'success') return failed(categories.reason)
    if (metaPage && metaPage.status !== 'success') {
      return failed(metaPage.reason)
    }

    const category = categorySlug
      ? categories.value.find(one => one.slug === categorySlug)
      : undefined
    if (categorySlug && !category) return { status: 'success', value: null }

    const posts = await listPosts({
      locale,
      ...(category ? { category: category.slug } : {}),
      page,
      pageSize: settings.value?.pageSize ?? 12,
    })
    if (posts.status !== 'success') return failed(posts.reason)

    const index = toBlogIndexModel(settings.value, posts.value, {
      locale,
      categories: categories.value,
      ...(category ? { category } : {}),
    })

    const blogPage =
      metaPage?.value?.type === 'blog-index' ? metaPage.value : null
    const composed =
      blogPage && index.page === 1
        ? await composePage(blogPage, { locale })
        : null
    const heroAbove = Boolean(
      composed?.page.above.some(section => section.kind === 'hero')
    )
    const seo =
      blogPage?.seo && index.page > 1
        ? withoutCanonical(blogPage.seo)
        : blogPage?.seo
    const image = category
      ? toMediaImage(category.cover, { locale }, category.name)
      : undefined
    const description = shorten(
      category ? (category.description ?? '') : proseText(index.intro)
    )

    return {
      status: 'success',
      value: {
        index: heroAbove ? { ...index, title: '' } : index,
        page: composed,
        path: category ? blogCategoryPath(category.slug) : blogIndexPath(),
        title: index.title,
        ...(description ? { description } : {}),
        ...(image ? { image } : {}),
        ...(seo ? { seo } : {}),
      },
    }
  }
)

export interface BlogIndexSceneProps {
  view: BlogIndexView
  locale: string
  labels?: Partial<BlogIndexLabels>
}

/**
 * The index through `BlogIndex`, between the blog-index page's zones. Nothing
 * here opens a dialog on arrival (Baymard M3).
 */
export function BlogIndexScene({ view, locale, labels }: BlogIndexSceneProps) {
  const { page: composed } = view
  return (
    <>
      {composed && composed.page.above.length > 0 ? (
        <PageScene
          composed={{ ...composed, page: { ...composed.page, below: [] } }}
          locale={locale}
        />
      ) : null}
      <BlogIndex
        index={view.index}
        locale={locale}
        pagination="server"
        hrefForPage={page => blogPageHref(locale, view.path, page)}
        allHref={localiseHref(locale, blogIndexPath())}
        linkComponent={ClientLink}
        {...(labels ? { labels } : {})}
      />
      {composed && composed.page.below.length > 0 ? (
        <PageScene
          composed={{ ...composed, page: { ...composed.page, above: [] } }}
          locale={locale}
        />
      ) : null}
    </>
  )
}
