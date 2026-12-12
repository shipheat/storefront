'use client'

import {
  ModelSelector,
  RelatedStories,
  type ArticleModel,
  type NavLink,
} from '@paakd/design'
import type { Route } from 'next'
import useTranslation from 'next-translate/useTranslation'
import { ClientLink } from '../../../lib/client-link'
import type { ProductFamilyLoad } from './family'

/**
 * product-depth.tsx — what the product page shows beyond the product itself
 * (SF Phase 9, task 4): the family's other models and the stories filed under
 * the product. Both are read by the route; each renders only with its data,
 * so an absent one leaves neither a block nor its space.
 */

export function ProductFamilyModels({
  family,
  locale,
}: {
  family: ProductFamilyLoad
  locale: string
}) {
  const { t } = useTranslation('common')
  if (family.models.length === 0) return null
  return (
    <ModelSelector
      models={family.models}
      locale={locale}
      title={t('productDepth.family').replace('{name}', family.title)}
    />
  )
}

export function ProductStories({
  stories,
  locale,
}: {
  stories: ArticleModel[]
  locale: string
}) {
  const { t } = useTranslation('common')
  if (stories.length === 0) return null
  return (
    <RelatedStories
      title={t('productDepth.stories')}
      articles={stories}
      locale={locale}
      labels={{ readMore: t('productDepth.readMore') }}
    />
  )
}

/**
 * The product's tags (SF 23, W38), each a link to the products that share
 * it. Drawn after the overview, beside the family; no tags, nothing drawn.
 */
export function ProductTags({ tags }: { tags: NavLink[] }) {
  const { t } = useTranslation('common')
  if (tags.length === 0) return null
  return (
    <nav
      aria-label={t('productDepth.tags')}
      data-testid="product-tags"
      className="mt-6"
    >
      <ul className="flex flex-wrap gap-2">
        {tags.map(tag => (
          <li key={tag.href}>
            <ClientLink
              href={tag.href as Route}
              className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-body-sm focus-ring hover:bg-accent"
            >
              {tag.label}
            </ClientLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
