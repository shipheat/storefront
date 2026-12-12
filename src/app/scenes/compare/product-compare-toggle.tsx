'use client'

import { CompareCheckbox, type MediaImage } from '@paakd/design'
import { COMPARE_MAX } from '@paakd/store'
import type { Route } from 'next'
import useTranslation from 'next-translate/useTranslation'
import Link from 'next/link'
import { useState } from 'react'

import { useStorefrontStore } from '../store/use-storefront-store'
import { compareHref } from './compare-ids'
import { entryOf } from './use-compare'

export interface ProductCompareToggleProps {
  productId: string
  title: string
  image?: MediaImage | undefined
  lang: string
}

/**
 * product-compare-toggle.tsx — "Compare" on the product page (SF 9 task 03).
 * A store write and nothing else: the list never reaches the server. A fifth
 * product is refused, and the page says why and where the four are.
 */
export function ProductCompareToggle({
  productId,
  title,
  image,
  lang,
}: ProductCompareToggleProps) {
  const { t } = useTranslation('common')
  const ids = useStorefrontStore(state => state.compare.ids)
  const add = useStorefrontStore(state => state.addToCompare)
  const remove = useStorefrontStore(state => state.removeFromCompare)
  const [refused, setRefused] = useState(false)
  const checked = ids.includes(productId)

  return (
    <div data-testid="product-compare" className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <CompareCheckbox
          checked={checked}
          label={t('compare.checkbox')}
          onChange={next => {
            if (!next) {
              setRefused(false)
              remove(productId)
              return
            }
            setRefused(add(entryOf({ id: productId, title, image })) === 'full')
          }}
        />
        {ids.length > 0 ? (
          <Link
            href={compareHref(lang, ids) as Route}
            data-testid="product-compare-link"
            className="text-body-sm underline underline-offset-2"
          >
            {t('compare.bar.compare').replace('{count}', String(ids.length))}
          </Link>
        ) : null}
      </div>
      {refused ? (
        <p
          role="status"
          data-testid="product-compare-refused"
          className="text-body-sm text-destructive"
        >
          {t('compare.bar.full').replace('{max}', String(COMPARE_MAX))}
        </p>
      ) : null}
    </div>
  )
}
