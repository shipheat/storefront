import { getPostsBySlugs, listPosts } from '@paakd/actions'
import type { BlogPost } from '@paakd/entities'
import type { PostSummary } from '@paakd/design'
import { toPostSummary } from '@paakd/design/cms-page'
import type { PostQuery } from './resolver'

/**
 * post-source.ts — where the page resolver's default sources read blog posts
 * (SF Phase 1, task 3; the seam task 2 left, D30).
 *
 * Both reads are `cms-pages.ts` card reads, so a post is tagged
 * `api/blog-posts` and a publish revalidates every page listing it. A failed
 * read *rejects*: the resolver's `settle` then logs every slug (or query) it
 * asked for with the trace id and leaves them absent, which is what a source
 * that could not answer is specified to do. A post with no publish date is a
 * draft and has no public page, so it is left out (`toPostSummary`).
 */

const summaries = (posts: readonly BlogPost[], locale: string) =>
  posts
    .map(post => toPostSummary(post, { locale }))
    .filter((post): post is PostSummary => post !== undefined)

/** Posts by slug, keyed by slug. One request for every slug. */
export async function loadPostsBySlugs(
  slugs: readonly string[],
  locale: string
): Promise<Record<string, PostSummary>> {
  const result = await getPostsBySlugs(slugs, locale)
  if (result.status !== 'success') throw new Error(result.reason)
  return Object.fromEntries(
    summaries(result.value, locale).map(post => [post.slug, post])
  )
}

/** The newest `limit` posts in any of `categorySlugs` (all when empty). */
export async function loadPostsForQuery(
  query: PostQuery,
  locale: string
): Promise<PostSummary[]> {
  const result = await listPosts({
    locale,
    categorySlugs: query.categorySlugs,
    pageSize: query.limit,
  })
  if (result.status !== 'success') throw new Error(result.reason)
  return summaries(result.value.posts, locale)
}
