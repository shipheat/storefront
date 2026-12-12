import { listPosts } from '@paakd/actions'
import type { ProductResponse } from '@paakd/api'
import type { ArticleModel, PostSummary } from '@paakd/design'
import { toBlogPostSummary } from '../blog/adapters'
import { familyCategory } from './family'

/**
 * stories.ts — the journal entries about a product, for `RelatedStories` on
 * its page (SF Phase 9, task 4; `evidence/04-family.txt`).
 *
 * The relation is the one SF 1 already resolves for a post's related reading:
 * a post's blog categories (`listPosts({ categorySlugs })`). A story belongs
 * to a product when it is filed under a blog category whose slug is one of
 * the product's live categories' — or its family's — so an editor files a
 * story once, under "Trail Shell", and every model shows it. A product in no
 * such category asks the CMS nothing; a failed read shows no stories.
 */

/** At most this many stories, the rail's first screenful. */
export const STORY_LIMIT = 3

/** The category slugs a story may be filed under for this product. */
export function storyCategorySlugs(product: ProductResponse): string[] {
  const live = product.categories.filter(
    category => category.isActive && !category.isInternal
  )
  const family = familyCategory(product)
  const slugs = [...live, ...(family ? [family] : [])]
    .map(category => category.slug.trim())
    .filter(slug => slug !== '')
  return slugs.filter((slug, index) => slugs.indexOf(slug) === index)
}

function toArticle(summary: PostSummary): ArticleModel | null {
  if (!summary.cover) return null
  const category = summary.categories[0]?.name
  return {
    title: summary.title,
    href: summary.href,
    image: summary.cover,
    date: summary.publishedAt,
    ...(category ? { category } : {}),
  }
}

export async function loadProductStories(
  product: ProductResponse,
  locale: string
): Promise<ArticleModel[]> {
  const categorySlugs = storyCategorySlugs(product)
  if (categorySlugs.length === 0) return []
  try {
    const result = await listPosts({
      locale,
      categorySlugs,
      pageSize: STORY_LIMIT,
    })
    if (result.status !== 'success') return []
    return result.value.posts
      .map(post => toBlogPostSummary(post, { locale }))
      .filter((summary): summary is PostSummary => summary !== undefined)
      .map(toArticle)
      .filter((article): article is ArticleModel => article !== null)
  } catch {
    return []
  }
}
