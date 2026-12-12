import { blogPostPath } from '@app/scenes/blog/adapters'
import { toArticleJsonLd } from '@app/scenes/blog/json-ld'
import { blogPostLabels } from '@app/scenes/blog/labels'
import { composePost, PostScene, readPost } from '@app/scenes/blog/post-scene'
import { HeaderActive } from '@app/scenes/navigation/header-active'
import { activeNavId } from '@app/scenes/pages/page-scene'
import { requestOrigin, toMetadata } from '@app/scenes/pages/seo'
import { getStoreName } from '@paakd/actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound } from 'next/navigation'

interface Props {
  params: Promise<{ lang: string; slug: string }>
}

/** What `getStoreName` answers when the store settings cannot be read. */
const STORE_NAME_FALLBACK = 'Storefront'

/**
 * The post with this slug, or null. `readPost` is cached per request, so the
 * metadata and the body read it once. A CMS that cannot be read throws — the
 * error page, not a 404 (D41).
 */
async function post(lang: string, slug: string) {
  const read = await readPost(slug, lang)
  if (read.status === 'failed') throw new Error(read.reason)
  return read.value
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params
  // A CMS outage is the body's to report; the metadata simply adds nothing.
  const read = await post(lang, slug).catch(() => null)
  if (!read) return {}
  const origin = await requestOrigin()
  const { post: model, seo } = read
  return toMetadata(seo, {
    title: model.title,
    ...(model.excerpt ? { description: model.excerpt } : {}),
    ...(model.cover ? { image: model.cover } : {}),
    path: blogPostPath(model.slug),
    locale: lang,
    ...(origin ? { origin } : {}),
    type: 'article',
  })
}

/**
 * `/[lang]/blog/<slug>` — one post (SF Phase 1 §4): its body sections (a
 * product spotlight resolved from `products/v1` like any page's), the table
 * of contents, the author, related posts from the same categories and its
 * `Article` JSON-LD.
 *
 * Draft preview needs nothing here: in draft mode `forestServiceRequest`
 * reads the draft, uncached, and the `[lang]` layout draws the banner; outside
 * it Strapi returns published posts only, so a draft-only post 404s.
 */
export default async function BlogPostRoute({ params }: Props) {
  const { lang, slug } = await params
  const read = await post(lang, slug)
  if (!read) notFound()

  const [composed, origin, storeName] = await Promise.all([
    composePost(read.post, { locale: lang }),
    requestOrigin(),
    getStoreName(lang),
  ])
  const { t } = createTranslation('blog')
  const path = blogPostPath(read.post.slug)

  return (
    <div data-testid="blog-post-route">
      <HeaderActive id={activeNavId(null, path)} />
      <main>
        <PostScene
          composed={composed}
          locale={lang}
          jsonLd={toArticleJsonLd(composed.post, {
            locale: lang,
            ...(origin ? { origin } : {}),
            ...(storeName !== STORE_NAME_FALLBACK
              ? { publisherName: storeName }
              : {}),
          })}
          {...(origin ? { shareUrl: `${origin}${composed.post.href}` } : {})}
          labels={blogPostLabels(t)}
        />
      </main>
    </div>
  )
}
