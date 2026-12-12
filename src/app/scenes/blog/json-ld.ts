import type { PostModel } from '@paakd/design'

/**
 * json-ld.ts — a post's schema.org `Article` (SF Phase 1, task 5).
 *
 * Search engines read it from a `<script type="application/ld+json">` the
 * post scene renders. What the post does not carry is left out rather than
 * guessed:
 *
 * - `dateModified` is `publishedAt`. The post read carries no `updatedAt`
 *   (`BlogPostSchema` keeps the Phase 59 fields only), and Strapi 5 stamps
 *   `publishedAt` again on every publish, so it is the last published change.
 * - `publisher` only with the shop's name; `url`, `mainEntityOfPage` and a
 *   relative cover only with the request's origin — a relative URL in JSON-LD
 *   is resolved against nothing.
 */

export interface ArticleJsonLdOptions {
  locale: string
  /** `https://shop.example`, from `requestOrigin()`. */
  origin?: string
  /** The shop's name, when the store settings could be read. */
  publisherName?: string
}

const isAbsolute = (url: string) => /^https?:\/\//i.test(url)

/** A URL a crawler can fetch, or undefined. */
function absolute(url: string, origin: string | undefined): string | undefined {
  if (isAbsolute(url)) return url
  if (!origin || !url.startsWith('/') || url.startsWith('//')) return undefined
  return `${origin.replace(/\/+$/, '')}${url}`
}

/** `PostModel` → a schema.org `Article`. */
export function toArticleJsonLd(
  post: PostModel,
  options: ArticleJsonLdOptions
): Record<string, unknown> {
  const url = absolute(post.href, options.origin)
  const image = post.cover
    ? absolute(post.cover.src, options.origin)
    : undefined
  const authorName = post.authorDetail?.name ?? post.author?.name
  const categories = post.categories.map(category => category.name)

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    ...(post.excerpt ? { description: post.excerpt } : {}),
    ...(image ? { image: [image] } : {}),
    datePublished: post.publishedAt,
    dateModified: post.publishedAt,
    ...(authorName
      ? { author: [{ '@type': 'Person', name: authorName }] }
      : {}),
    ...(options.publisherName
      ? { publisher: { '@type': 'Organization', name: options.publisherName } }
      : {}),
    ...(url
      ? { url, mainEntityOfPage: { '@type': 'WebPage', '@id': url } }
      : {}),
    inLanguage: options.locale,
    ...(categories.length > 0 ? { articleSection: categories } : {}),
    ...(post.tags.length > 0 ? { keywords: post.tags.join(', ') } : {}),
  }
}

/**
 * JSON for an inline `<script>`. `JSON.stringify` alone is not safe there:
 * `</script>` in a title closes the element, and `<!--` changes how the HTML
 * parser reads the rest. `<`, `>` and `&` become their `\u` escapes (still
 * the same JSON), as do U+2028/U+2029, which end a line in older JavaScript.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
