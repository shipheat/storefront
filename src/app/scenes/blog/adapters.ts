import type { BlogSettingsData, PostPage } from '@paakd/actions'
import {
  BlogIndexModelSchema,
  PostModelSchema,
  type AuthorModel,
  type BlogCategoryModel,
  type BlogIndexModel,
  type PostModel,
  type PostSummary,
  type ProseNode,
} from '@paakd/design'
import type { Author, BlogCategory, BlogPost } from '@paakd/entities'
import {
  localiseHref,
  toContentLink,
  toMediaImage,
  toPostCardSummary,
  toPostSummary,
  toProseBody,
  toSectionModels,
  type AdaptOptions,
} from '@paakd/design/cms-page'

/**
 * adapters.ts — Strapi's blog → the design system's `PostModel` and
 * `BlogIndexModel` (SF Phase 1, task 5).
 *
 * Nothing here is new translation: a post's body is the same dynamic zone as
 * a page's and goes through `toSectionModels`; media, prose, links and cards
 * go through the page adapters too. What this adds is the shape of a whole
 * post and of an index page.
 *
 * The table of contents is not built here. `BlogPostPage` derives it from the
 * body's prose headings with `lib/prose` — the same function that ids the
 * headings — so the model only has to keep the headings, which it does.
 *
 * Drafts. Outside draft mode Strapi returns published documents only; inside
 * it (`status=draft`) every document comes back as its draft version, with no
 * `publishedAt`. The page adapters leave such a card out ("no public page"),
 * which would leave an editor's preview of the blog empty, so the blog dates
 * a draft with the time it is read instead (`now`).
 */

export interface BlogAdaptOptions extends AdaptOptions {
  /** The clock a draft is dated by in draft preview. Default: `new Date()`. */
  now?: () => Date
}

/** Where the blog lives under the locale. */
export const blogIndexPath = (): string => '/blog'
export const blogPostPath = (slug: string): string => `/blog/${slug}`
export const blogCategoryPath = (slug: string): string =>
  `/blog/category/${slug}`

const str = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined

const defined = <T>(value: T | undefined): value is T => value !== undefined

const paragraph = (text: string): ProseNode[] => [
  { type: 'paragraph', children: [{ type: 'text', text }] },
]

/** A post dated for draft preview: a draft is "published" when it is read. */
function dated<T extends { publishedAt?: string | null }>(
  post: T,
  options: BlogAdaptOptions
): T {
  return str(post.publishedAt)
    ? post
    : { ...post, publishedAt: (options.now?.() ?? new Date()).toISOString() }
}

/**
 * A card read (`listPosts`) → `PostSummary`: `toPostSummary`, with a draft
 * dated rather than left out (module note).
 */
export const toBlogPostSummary = (
  post: BlogPost,
  options: BlogAdaptOptions
): PostSummary | undefined => toPostSummary(dated(post, options), options)

/**
 * `api::author.author` → `AuthorModel`. No `href`: the storefront has no
 * author page. `links` is what the read populated — a single post's read
 * populates the author's avatar, not their links (a component), so on a post
 * page it is usually empty.
 */
export function toAuthorModel(
  author: Author | null | undefined,
  options: AdaptOptions
): AuthorModel | undefined {
  if (!author) return undefined
  const avatar = toMediaImage(author.avatar, options, author.name)
  return {
    id: author.documentId,
    slug: author.slug,
    name: author.name,
    bio: toProseBody(author.bio, options),
    ...(avatar ? { avatar } : {}),
    links: author.links
      .map(link => toContentLink(link, options))
      .filter(defined),
  }
}

/**
 * A whole post (`getPost`) → `PostModel`: the card fields `toPostSummary`
 * reads (cover, author, categories linked to their index, reading time), the
 * body as sections, the tags, the author's card. `related` is empty: it is
 * read separately, and only by the post route (`composePost`).
 */
export function toPostModel(
  post: BlogPost,
  options: BlogAdaptOptions
): PostModel {
  const summary = toBlogPostSummary(post, options)!
  const authorDetail = toAuthorModel(post.author, options)
  return PostModelSchema.parse({
    ...summary,
    body: toSectionModels(post.body, options),
    tags: (post.tags ?? []).filter(tag => str(tag)),
    ...(authorDetail ? { authorDetail } : {}),
    related: [],
  })
}

/** `api::blog-category.blog-category` → a chip linked to its filtered index. */
export function toBlogCategoryModel(
  category: BlogCategory,
  options: AdaptOptions
): BlogCategoryModel {
  const description = str(category.description)
  const cover = toMediaImage(category.cover, options, category.name)
  return {
    name: category.name,
    slug: category.slug,
    href: localiseHref(options.locale, blogCategoryPath(category.slug)),
    ...(description ? { description } : {}),
    ...(cover ? { cover } : {}),
  }
}

export interface BlogIndexAdaptOptions extends BlogAdaptOptions {
  /** Every category, for the chips (`listBlogCategories`). */
  categories?: readonly BlogCategory[]
  /** The category a filtered index (`blog/category/[slug]`) shows. */
  category?: BlogCategory
  /** The title when `blog-settings` has none (the translated "Blog"). */
  fallbackTitle?: string
}

/**
 * `blog-settings` + one page of `listPosts` → `BlogIndexModel`.
 *
 * - The front page (`/blog`) takes its title and intro from `blog-settings`;
 *   a category's index takes the category's name and description, and marks
 *   its chip active.
 * - The editor's featured picks show on the front page's first page only —
 *   not on page 3, not in a category.
 * - The page, its size and the total are Strapi's, so the pager counts what
 *   the CMS counted; `index.posts` is already the page (`pagination:
 *   'server'`).
 */
export function toBlogIndexModel(
  settings: BlogSettingsData | null,
  postsPage: PostPage,
  options: BlogIndexAdaptOptions
): BlogIndexModel {
  const { category } = options
  const { pagination } = postsPage
  const page = pagination.page > 0 ? pagination.page : 1
  const frontPage = !category && page === 1
  const description = str(category?.description)

  return BlogIndexModelSchema.parse({
    title: category
      ? category.name
      : (str(settings?.title) ?? options.fallbackTitle ?? 'Blog'),
    intro: category
      ? description
        ? paragraph(description)
        : []
      : toProseBody(settings?.intro, options),
    featured: frontPage
      ? (settings?.featured ?? [])
          .map(card => toPostCardSummary(dated(card, options), options))
          .filter(defined)
      : [],
    posts: postsPage.posts
      .map(post => toBlogPostSummary(post, options))
      .filter(defined),
    categories: (options.categories ?? []).map(one =>
      toBlogCategoryModel(one, options)
    ),
    ...(category ? { activeCategory: category.slug } : {}),
    page,
    pageSize:
      pagination.pageSize > 0
        ? pagination.pageSize
        : (settings?.pageSize ?? 12),
    total: Math.max(0, pagination.total),
  })
}
