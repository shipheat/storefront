/**
 * language-path.ts — where a language switch goes (SF 11 task 3). Pure, and
 * not a `'use server'` module, so the client and the server action share it.
 *
 * The locale is the path's first segment; switching replaces it and keeps the
 * rest and the query, so `/en-GB/c/shoes?sort=price` becomes
 * `/de-DE/c/shoes?sort=price`.
 */

const LOCALE = /^[a-z]{2}-[A-Z]{2}$/

export function swapLocale(
  pathname: string,
  search: string,
  to: string
): string {
  const segments = pathname.split('/').filter(Boolean)
  if (segments.length > 0 && LOCALE.test(segments[0]!)) segments.shift()
  const rest = segments.length > 0 ? `/${segments.join('/')}` : ''
  return `/${to}${rest}${search}`
}

/**
 * The CMS document a path shows, when its slug is the CMS's and so may not
 * exist in another language: a landing page (`/pages/…`, by its stored url)
 * or a blog post (`/blog/<slug>`). Categories, collections and products are
 * the backend's and exist in every language.
 */
export type CmsTarget =
  | { kind: 'page'; url: string }
  | { kind: 'post'; slug: string }

export function cmsTarget(pathname: string): CmsTarget | null {
  const segments = pathname.split('/').filter(Boolean)
  if (segments.length > 0 && LOCALE.test(segments[0]!)) segments.shift()
  const [first, ...rest] = segments
  if (first === 'pages' && rest.length > 0) {
    return { kind: 'page', url: `/pages/${rest.join('/')}` }
  }
  if (first === 'blog' && rest.length === 1 && rest[0] !== 'category') {
    return { kind: 'post', slug: rest[0]! }
  }
  return null
}
