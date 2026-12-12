import type { Metadata } from 'next'
import {
  blogIndexMetadata,
  renderBlogIndex,
  type BlogIndexSearchParams,
} from '../../blog-index-page'

interface Props {
  params: Promise<{ lang: string; slug: string }>
  searchParams: Promise<BlogIndexSearchParams>
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { lang, slug } = await params
  return blogIndexMetadata(lang, await searchParams, slug)
}

/**
 * `/[lang]/blog/category/<slug>` — the blog index narrowed to one category
 * (SF Phase 1 §4). The category exists when `listBlogCategories` lists its
 * slug; an unknown one 404s.
 */
export default async function BlogCategoryPage({
  params,
  searchParams,
}: Props) {
  const { lang, slug } = await params
  return renderBlogIndex(lang, await searchParams, slug)
}
