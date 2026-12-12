'use client'

import type {
  CompareBarItem,
  CompareBarLabels,
  MediaImage,
  ProductTileModel,
} from '@paakd/design'
import { COMPARE_MAX, type CompareEntry } from '@paakd/store'
import type { Route } from 'next'
import useTranslation from 'next-translate/useTranslation'
import { useRouter } from 'next/navigation'

import { useStorefrontStore } from '../store/use-storefront-store'
import { compareHref } from './compare-ids'

/**
 * use-compare.ts — the comparison list as a page uses it (SF 9 task 03).
 *
 * The list is `@paakd/store`'s `compare` slice: kept in this browser and never
 * sent to the server. Ticking, unticking and clearing are store writes and
 * nothing else; only "Compare" leaves the page, for `/compare?ids=`.
 */

/** What the bar keeps of a product it may show on another page. */
export function entryOf(product: {
  id: string
  title: string
  image?: MediaImage | undefined
}): CompareEntry {
  const { image } = product
  return {
    id: product.id,
    title: product.title,
    ...(image
      ? {
          image: {
            src: image.src,
            alt: image.alt,
            width: image.width,
            height: image.height,
          },
        }
      : {}),
  }
}

export function useCompareLabels(): CompareBarLabels {
  const { t } = useTranslation('common')
  return {
    compare: t('compare.bar.compare'),
    clear: t('compare.bar.clear'),
    remove: t('compare.bar.remove'),
    emptySlot: t('compare.bar.emptySlot'),
    full: t('compare.bar.full'),
  }
}

export function useCompare(lang: string) {
  const router = useRouter()
  const ids = useStorefrontStore(state => state.compare.ids)
  const entries = useStorefrontStore(state => state.compare.entries)
  const add = useStorefrontStore(state => state.addToCompare)
  const remove = useStorefrontStore(state => state.removeFromCompare)
  const clear = useStorefrontStore(state => state.clearCompare)

  const selected: CompareBarItem[] = ids.map(id => {
    const entry = entries[id]
    return {
      id,
      title: entry?.title ?? id,
      images: entry?.image ? [entry.image] : [],
    }
  })

  /** A listing's new selection: what it added is kept with its tile, what it dropped is removed. */
  const change = (next: string[], products: ProductTileModel[]) => {
    for (const id of ids) {
      if (!next.includes(id)) {
        remove(id)
      }
    }
    for (const id of next) {
      if (ids.includes(id)) {
        continue
      }
      const tile = products.find(product => product.id === id)
      if (tile) {
        add(entryOf({ ...tile, image: tile.images[0] }))
      }
    }
  }

  return {
    compare: { ids, max: COMPARE_MAX },
    selected,
    change,
    remove,
    clear,
    open: () => router.push(compareHref(lang, ids) as Route),
  }
}
