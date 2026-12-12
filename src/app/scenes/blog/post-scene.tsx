import 'server-only'

import {
  currentTraceId,
  getPost,
  listPosts,
  type ActionResult,
} from '@paakd/actions'
import {
  BlogPostPage,
  sectionRegistry,
  type BlogPostPageLabels,
  type PostModel,
  type PostSummary,
  type ResolvedData,
  type SectionModel,
  type SectionRegistry,
  type SeoModel,
} from '@paakd/design'
import { cache } from 'react'
import { ClientLink } from '../../../lib/client-link'
import { toSeoModel } from '@paakd/design/cms-page'
import { pruneUnresolved } from '../pages/page-scene'
import {
  collectResolverNeeds,
  defaultSources,
  resolveNeeds,
  type ResolverSources,
} from '../pages/resolver'
import { toBlogPostSummary, toPostModel } from './adapters'
import { serializeJsonLd } from './json-ld'

/**
 * post-scene.tsx — one blog post, read, composed and rendered (SF Phase 1,
 * task 5).
 *
 *   `getPost` → `toPostModel` → the body through the page path (collect →
 *   resolve → prune) + related posts → `<BlogPostPage>`
 *
 * The body is the same dynamic zone a page's is, so it takes the same steps
 * `composePage` takes — `collectResolverNeeds`, `resolveNeeds`,
 * `pruneUnresolved` — called here on the one zone: a product spotlight in a
 * post resolves from `products/v1` exactly as it would on a landing page, and
 * one whose product failed is left out.
 *
 * Related posts (auto mode, D9): the newest posts in the post's categories,
 * never the post itself —
 * `listPosts({ categorySlugs, excludeSlug, pageSize })`. An editor's
 * `blog.related` block decides where they go: an auto block is filled with
 * them where it stands; a manual block keeps its picks and nothing is read;
 * without a block they go to the foot of the post (`PostModel.related`). So
 * related reading is drawn once, never twice.
 */

/** How many related posts the foot of a post shows (`RelatedPosts`' own). */
export const DEFAULT_RELATED_LIMIT = 3

/** A post as read: the model, and its SEO component for `generateMetadata`. */
export interface PostRead {
  post: PostModel
  seo?: SeoModel
}

/**
 * The post with this slug in `locale`, adapted, once per request — the
 * route's metadata and its body share one read. `null`: no such post (or,
 * outside draft mode, no published one). `failed`: the CMS could not be read,
 * so the route never turns an outage into a 404 (D41).
 */
export const readPost = cache(
  async (
    slug: string,
    locale: string
  ): Promise<ActionResult<PostRead | null>> => {
    const result = await getPost(slug, locale)
    if (result.status !== 'success') return result
    if (!result.value) return { status: 'success', value: null }
    try {
      const seo = toSeoModel(result.value.seo, { locale })
      return {
        status: 'success',
        value: {
          post: toPostModel(result.value, { locale }),
          ...(seo ? { seo } : {}),
        },
      }
    } catch {
      return { status: 'failed', reason: 'Could not load this post.' }
    }
  }
)

/**
 * The newest `limit` posts sharing a category with `post`, never `post`
 * itself. A post with no category gets the newest posts. A failed read is
 * logged with the trace id and answers none: related reading is never worth
 * failing a post for.
 */
export async function loadRelatedPosts(
  post: PostModel,
  limit: number,
  locale: string
): Promise<PostSummary[]> {
  const result = await listPosts({
    locale,
    categorySlugs: post.categories.map(category => category.slug),
    excludeSlug: post.slug,
    pageSize: limit,
  })
  if (result.status !== 'success') {
    // eslint-disable-next-line no-console
    console.warn('[composePost] related posts not read', {
      kind: 'related-posts',
      id: post.slug,
      traceId: currentTraceId(),
    })
    return []
  }
  return result.value.posts
    .filter(one => one.slug !== post.slug)
    .map(one => toBlogPostSummary(one, { locale }))
    .filter((one): one is PostSummary => one !== undefined)
    .slice(0, limit)
}

type RelatedSection = Extract<SectionModel, { kind: 'related-posts' }>

const isRelated = (section: SectionModel): section is RelatedSection =>
  section.kind === 'related-posts'

/**
 * How many auto-mode related posts the post needs: the largest auto block's
 * limit; none when the only blocks are manual picks; the foot's
 * `DEFAULT_RELATED_LIMIT` when the body has no block.
 */
function relatedLimit(body: readonly SectionModel[]): number {
  const blocks = body.filter(isRelated)
  if (blocks.length === 0) return DEFAULT_RELATED_LIMIT
  return Math.max(
    0,
    ...blocks.filter(block => block.mode === 'auto').map(block => block.limit)
  )
}

export interface ComposedPost {
  post: PostModel
  resolved: ResolvedData
}

export interface ComposePostOptions {
  locale: string
  /** Default: the storefront's catalogue, recommendation and CMS reads. */
  sources?: ResolverSources
  registry?: SectionRegistry
}

/**
 * A post ready to render: its body's needs resolved in one pass and pruned
 * to what resolved (D42), and its related posts read beside it. Never
 * rejects for a failed read — the resolver and `loadRelatedPosts` log and
 * leave that part out.
 */
export async function composePost(
  post: PostModel,
  options: ComposePostOptions
): Promise<ComposedPost> {
  const { locale, registry = sectionRegistry } = options
  const limit = relatedLimit(post.body)

  const [resolved, related] = await Promise.all([
    resolveNeeds(
      collectResolverNeeds(post.body, registry),
      locale,
      options.sources ?? defaultSources
    ),
    limit > 0 ? loadRelatedPosts(post, limit, locale) : Promise.resolve([]),
  ])

  const body = pruneUnresolved(post.body, resolved, registry).map(section =>
    isRelated(section) && section.mode === 'auto'
      ? { ...section, posts: related.slice(0, section.limit) }
      : section
  )

  return {
    post: {
      ...post,
      body,
      related: post.body.some(isRelated) ? [] : related,
    },
    resolved,
  }
}

export interface PostSceneProps {
  composed: ComposedPost
  locale: string
  /** The post's `Article` (`toArticleJsonLd`); none, no script. */
  jsonLd?: Record<string, unknown>
  /** The absolute URL the share bar offers. Default: the post's path. */
  shareUrl?: string
  labels?: Partial<BlogPostPageLabels>
}

/**
 * The post through `BlogPostPage`, with its JSON-LD. Nothing here opens a
 * dialog on arrival (Baymard M3). `ClientLink`, not `next/link`: the blocks
 * include client components (B59, D43).
 */
export function PostScene({
  composed,
  locale,
  jsonLd,
  shareUrl,
  labels,
}: PostSceneProps) {
  return (
    <>
      {jsonLd ? (
        <script
          type="application/ld+json"
          // Escaped for an inline script by `serializeJsonLd`.
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      ) : null}
      <BlogPostPage
        post={composed.post}
        resolved={composed.resolved}
        locale={locale}
        linkComponent={ClientLink}
        {...(shareUrl ? { shareUrl } : {})}
        {...(labels ? { labels } : {})}
      />
    </>
  )
}
