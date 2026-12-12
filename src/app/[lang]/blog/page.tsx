import type { Metadata } from 'next'
import {
  blogIndexMetadata,
  renderBlogIndex,
  type BlogIndexSearchParams,
} from './blog-index-page'

interface Props {
  params: Promise<{ lang: string }>
  searchParams: Promise<BlogIndexSearchParams>
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { lang } = await params
  return blogIndexMetadata(lang, await searchParams)
}

/**
 * `/[lang]/blog` — the blog's front page (SF Phase 1 §4): `blog-settings`,
 * the category chips and one page of posts (`?page=`), inside the blog-index
 * meta-page's zones when the CMS has one at url `/blog`. Reads are tagged
 * (`api/blog-posts`, `api/blog-settings`, `api/blog-categories`,
 * `api/meta-pages`) and revalidated on publish; no segment config (D49).
 */
export default async function BlogPage({ params, searchParams }: Props) {
  const { lang } = await params
  return renderBlogIndex(lang, await searchParams)
}
