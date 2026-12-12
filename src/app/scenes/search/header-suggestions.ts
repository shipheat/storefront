'use server'

/**
 * header-suggestions.ts — what the header search shows as the shopper types
 * (SF 23, W34): `sitesearch/v1 Suggest`'s four groups in the overlay's
 * models. `Suggest` names a product with no image and no currency, so the
 * suggested products are tiled the way `/search` tiles its hits (one
 * `GetProducts` through the resolver), in `Suggest`'s order; one that cannot
 * be tiled is left out, and tiles that cannot be read cost the products
 * group, not the others. Never throws: `suggest` answers nothing on failure.
 */

import { suggest } from '@paakd/actions'
import type { ProductTileModel, SearchSuggestions } from '@paakd/design'
import { defaultSources } from '../pages/resolver'

/** How many of each group the overlay shows. */
const LIMITS = { terms: 5, categories: 4, products: 4, content: 3 }

export async function headerSuggestions(
  query: string,
  lang: string
): Promise<SearchSuggestions> {
  const res = await suggest({ query, locale: lang, limits: LIMITS })
  const value =
    res.status === 'success'
      ? res.value
      : { terms: [], categories: [], products: [], content: [] }

  const ids = value.products.map(product => product.id)
  let products: ProductTileModel[] = []
  if (ids.length > 0) {
    try {
      const batch = await defaultSources.products(ids, { locale: lang })
      products = ids.flatMap(id => {
        const tile = batch.values[id]
        return tile ? [tile] : []
      })
    } catch {
      products = []
    }
  }

  return {
    terms: value.terms.map(term => term.text),
    categories: value.categories.map(category => ({
      label: category.name,
      href: `/${lang}/c/${category.slug || category.id}`,
    })),
    products,
    content: value.content.map(({ id, kind, title, url }) => ({
      id,
      kind,
      title,
      href: url,
    })),
  }
}
