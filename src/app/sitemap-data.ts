import {
  currentTraceId,
  getContactPage,
  listBlogCategories,
  listPageEntries,
  listPosts,
  listProductURLs,
  type ProductURLsPage,
  type ActionResult,
  type PageEntry,
} from '@paakd/actions'
import type { MetadataRoute } from 'next'
import i18n from '../../i18n.json'
// CMS validation and sitemap filtering share the same URL rules.
import { productPath, validatePageUrl } from '@paakd/url-rules'
import { URL } from 'node:url'
import { collectionHrefOfPath } from './scenes/pages/collection-href'

/** Published sitemap entries for the supplied shop origin. */
type Entry = MetadataRoute.Sitemap[number]

/** The protocol's limit for one sitemap file. */
const MAX_URLS = 50_000
/** Strapi's `maxLimit`. */
const PAGE_SIZE = 100
/** Reads per list per locale: 1,000 meta-pages, 2,000 posts. */
const MAX_PAGE_READS = 10
const MAX_POST_READS = 20
/** At most 50,000 scanned products, including hidden rows, per generation. */
const MAX_PRODUCT_READS = 500

const LOCALES: readonly string[] = i18n.locales

function logLeftOut(kind: string, locale: string, reason: string): void {
  // eslint-disable-next-line no-console
  console.warn('[sitemap] unreadable; left out', {
    kind,
    locale,
    reason,
    traceId: currentTraceId(),
  })
}

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/**
 * Every page of one paginated list, until its last page or `maxReads`. A
 * failed page ends the list with what was read before it.
 */
async function readAll<T>(
  kind: string,
  locale: string,
  maxReads: number,
  read: (
    _page: number
  ) => Promise<ActionResult<{ items: T[]; pageCount: number }>>
): Promise<T[]> {
  const items: T[] = []
  for (let page = 1; page <= maxReads; page += 1) {
    let res: ActionResult<{ items: T[]; pageCount: number }>
    try {
      res = await read(page)
    } catch (error) {
      res = { status: 'failed', reason: reasonOf(error) }
    }
    if (res.status !== 'success') {
      logLeftOut(kind, locale, res.reason)
      break
    }
    items.push(...res.value.items)
    if (page >= res.value.pageCount) break
    if (page === maxReads) {
      logLeftOut(kind, locale, 'Read limit reached; this list is incomplete.')
    }
  }
  return items
}

/** Where a route serves this page, under the locale — or undefined if none does. */
function servedPath(page: PageEntry): string | undefined {
  if (page.noIndex || !validatePageUrl(page.url, page.pageType, LOCALES).ok) {
    return undefined
  }
  switch (page.pageType) {
    case 'landing':
    case 'custom':
      // `[lang]/[...slug]` serves accepted paths; the locale root is home.
      return page.url === '/' ? undefined : page.url
    // The home page is the locale root, which every locale already lists.
    case 'home':
      return undefined
    case 'help':
    case 'HelpPage':
      return page.url === '/help' ? page.url : undefined
    case 'category':
    case 'PLP':
      if (page.commerceRef?.kind !== 'category') return undefined
      if (page.commerceRef.handle) return `/c/${page.commerceRef.handle}`
      return page.url.startsWith('/c/') ? page.url : undefined
    case 'collection':
      // B873: stored at `/collections/<handle>`, served at `/co/<handle>`.
      return page.commerceRef?.kind === 'collection'
        ? collectionHrefOfPath(page.url)
        : undefined
    default:
      // `blog-index` frames `/blog`, which is listed as the index.
      return undefined
  }
}

async function localeEntries(
  locale: string,
  at: (_path: string, _lastModified?: string) => Entry
): Promise<Entry[]> {
  const [pages, posts, categories, contact] = await Promise.all([
    readAll('pages', locale, MAX_PAGE_READS, async page => {
      const res = await listPageEntries({ locale, page, pageSize: PAGE_SIZE })
      return res.status === 'success'
        ? {
            status: 'success',
            value: {
              items: res.value.entries,
              pageCount: res.value.pagination.pageCount,
            },
          }
        : res
    }),
    readAll('posts', locale, MAX_POST_READS, async page => {
      const res = await listPosts({ locale, page, pageSize: PAGE_SIZE })
      return res.status === 'success'
        ? {
            status: 'success',
            value: {
              items: res.value.posts,
              pageCount: res.value.pagination.pageCount,
            },
          }
        : res
    }),
    listBlogCategories(locale).catch(
      (error: unknown): Awaited<ReturnType<typeof listBlogCategories>> => ({
        status: 'failed',
        reason: reasonOf(error),
      })
    ),
    getContactPage(locale).catch(
      (error: unknown): Awaited<ReturnType<typeof getContactPage>> => ({
        status: 'failed',
        reason: reasonOf(error),
      })
    ),
  ])

  if (categories.status !== 'success') {
    logLeftOut('blog-categories', locale, categories.reason)
  }
  if (contact.status !== 'success') {
    logLeftOut('contact-page', locale, contact.reason)
  }

  return [
    at(''),
    at('/blog'),
    ...(contact.status === 'success' && contact.value
      ? [at('/contact-page', contact.value.updatedAt ?? undefined)]
      : []),
    ...pages.flatMap(page => {
      const path = servedPath(page)
      // A collection's served path is not a url its page type may be stored
      // at (`/co/` is the route's own); `servedPath` checked the stored one.
      return path &&
        (page.pageType === 'collection' ||
          validatePageUrl(path, page.pageType, LOCALES).ok)
        ? [at(path, page.updatedAt)]
        : []
    }),
    ...(categories.status === 'success'
      ? categories.value.map(category => at(`/blog/category/${category.slug}`))
      : []),
    ...posts.map(post =>
      at(`/blog/${post.slug}`, post.publishedAt ?? undefined)
    ),
  ]
}

/** Product failures cannot produce a cacheable, apparently complete sitemap. */
function incomplete(kind: string, reason: string): never {
  // eslint-disable-next-line no-console
  console.warn('[sitemap] incomplete; not published', {
    kind,
    reason,
    traceId: currentTraceId(),
  })
  throw new Error(`Sitemap incomplete: ${reason}`)
}

async function productEntries(
  origin: string
): Promise<ProductURLsPage['entries']> {
  const [locale, region] = i18n.defaultLocale.split('-')
  if (!locale || !region)
    incomplete(
      'products',
      'The default locale needs language and country context.'
    )
  const context = {
    host: new URL(origin).host,
    sitePath: '/sitemap.xml',
    locale,
    region,
  }
  const entries: ProductURLsPage['entries'] = []
  const cursors = new Set<string>()
  let cursor: string | undefined
  for (let page = 0; page < MAX_PRODUCT_READS; page += 1) {
    if (cursors.has(cursor ?? ''))
      incomplete('products', 'Repeated product cursor.')
    cursors.add(cursor ?? '')
    const result = await listProductURLs(
      {
        limit: PAGE_SIZE,
        ...(cursor ? { cursor } : {}),
      },
      context
    ).catch((error: unknown) => incomplete('products', reasonOf(error)))
    if (result.status !== 'success') incomplete('products', result.reason)
    entries.push(...result.value.entries)
    cursor = result.value.nextCursor
    if (!cursor) return entries
  }
  return incomplete('products', 'Product page read limit reached.')
}

export async function buildSitemap(
  origin: string
): Promise<MetadataRoute.Sitemap> {
  const [perLocale, products] = await Promise.all([
    Promise.all(
      LOCALES.map(locale =>
        localeEntries(locale, (path, lastModified) => ({
          url: new URL(`/${locale}${path}`, origin).href.replace(/\/$/, ''),
          ...(lastModified ? { lastModified } : {}),
        }))
      )
    ),
    productEntries(origin),
  ])

  const commerce: Entry[] = products.flatMap(row => {
    // This is the backend's actual edit time, never the generation time.
    const lastModified = row.updatedAt
      ? new Date(
          Number(row.updatedAt.seconds) * 1000 +
            Math.floor(row.updatedAt.nanos / 1e6)
        ).toISOString()
      : undefined
    return LOCALES.map(locale => ({
      url: new URL(productPath(locale, row.slug), origin).href,
      ...(lastModified ? { lastModified } : {}),
    }))
  })
  const seen = new Set<string>()
  const out: Entry[] = []
  for (const entry of [...perLocale.flat(), ...commerce]) {
    if (seen.has(entry.url)) continue
    if (out.length === MAX_URLS)
      incomplete('urls', 'The 50,000-URL limit was exceeded.')
    seen.add(entry.url)
    out.push(entry)
  }
  return out
}
