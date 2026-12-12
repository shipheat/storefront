'use client'

import type { ProductListingLabels } from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import {
  listingPageLabels,
  listingTileLabels,
  withoutMissing,
} from './product-page-labels'

/**
 * B231: a listing's tile words — "Compare", "Configure", the price's — from
 * `common.json` (`listingTile`). B618: and the listing's own words — the
 * toolbar, the filters, "See more", the sort names (`listing`). A word the
 * bundle lacks keeps the block's own default.
 */
export function useListingLabels(): Partial<ProductListingLabels> {
  const { t } = useTranslation('common')
  return {
    ...withoutMissing(listingPageLabels(t)),
    grid: { tile: withoutMissing(listingTileLabels(t)) },
  }
}
