import type { BlogIndexLabels, BlogPostPageLabels } from '@paakd/design'

/**
 * The blog blocks' labels from the `blog` namespace
 * (`locales/<lang>/blog.json`, loaded for the three blog routes by
 * `i18n.json`). The blocks' own English defaults are a design-system
 * fallback; the storefront speaks four languages.
 */

type Translate = (_key: string) => string

export const blogIndexLabels = (t: Translate): BlogIndexLabels => ({
  featured: t('index.featured'),
  latest: t('index.latest'),
  all: t('index.all'),
  categories: t('index.categories'),
  pagination: t('index.pagination'),
  previous: t('index.previous'),
  next: t('index.next'),
  // `{page}` is the block's own placeholder, not next-translate's `{{…}}`.
  goToPage: t('index.goToPage'),
  empty: t('index.empty'),
  emptyDescription: t('index.emptyDescription'),
})

export const blogPostLabels = (t: Translate): BlogPostPageLabels => ({
  tools: t('post.tools'),
  tableOfContents: t('post.tableOfContents'),
  tags: t('post.tags'),
  related: t('post.related'),
})
