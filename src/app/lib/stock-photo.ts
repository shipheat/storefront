import type { MediaImage } from '@paakd/design'
import { STOCK_PHOTOS, type StockKey } from './stock-keys'

export type { StockKey } from './stock-keys'

/**
 * A stock photo the repository holds (SF 16 task 4): sample photos bundled
 * once by `scripts/fetch-stock-photos.mjs` and served from
 * `public/images/stock/`. Nothing fetches a stock photo at run or test time.
 *
 * Demo and fallback content only: a real product image or a CMS upload is
 * never replaced. The alt text is empty by default because a stock photo
 * illustrates, it does not show what the copy beside it names; pass `alt`
 * only when the photo really shows something.
 */
export function stockPhoto(key: StockKey, alt = ''): MediaImage {
  const { width, height } = STOCK_PHOTOS[key]
  return { src: `/images/stock/${key}.webp`, alt, width, height }
}

/** The `index`-th of a numbered family (`home-deal-1`…`n`), wrapping round. */
export function stockPhotoOf(
  family: string,
  count: number,
  index: number
): StockKey {
  const key = `${family}-${(index % count) + 1}`
  if (!(key in STOCK_PHOTOS)) throw new Error(`no stock photo ${key}`)
  return key as StockKey
}
