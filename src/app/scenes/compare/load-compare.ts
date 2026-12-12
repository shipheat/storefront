import { productHref } from '../../lib/product-href'
import { resolveCartContext } from '@paakd/actions'
import type { GetProductResponse } from '@paakd/api'
import type { ComparisonColumn, SpecGroup } from '@paakd/design'
import type { CompareEntry } from '@paakd/store'

import { toProductDetailModel } from '../product/adapters'
import { loadProducts } from '../product/load-product'

/**
 * load-compare.ts — `/compare`'s read (SF 9 task 03).
 *
 * The page renders on the server from the ids in its URL, so a link opened in
 * another browser compares the same products. The products are read in ONE
 * batch — `loadProducts`, the product page's own batched read, which is one
 * `GetProducts` call for the (at most four) ids (B230).
 *
 * The rows are the products' spec groups (`specGroups`, the same rows the
 * product page's spec tab shows), each label once, in the order they are first
 * met.
 */

/** One product's column, with what the page needs beyond the table. */
export interface CompareColumnModel extends ComparisonColumn {
  /** The one variant "add to cart" adds; absent when the shopper must choose. */
  variantId?: string
  /** What the compare bar keeps of it in this browser. */
  entry: CompareEntry
}

export interface CompareModel {
  columns: CompareColumnModel[]
  rowLabels: string[]
}

/** Where the page reads from — injectable, so the rules are specified against fakes. */
export interface CompareSources {
  /** The products, in the order asked; one that cannot be read is left out. */
  products: (_ids: string[]) => Promise<GetProductResponse[]>
  currency?: string
}

const valueOf = (value: SpecGroup['rows'][number]['value']): string =>
  Array.isArray(value) ? value.join(', ') : value

async function defaultSources(): Promise<CompareSources> {
  const context = await resolveCartContext()
  return {
    products: ids => loadProducts(ids, context),
    ...(context.ok ? { currency: context.value.currencyCode } : {}),
  }
}

export async function loadCompare(
  ids: string[],
  lang: string,
  sources?: CompareSources
): Promise<CompareModel> {
  if (ids.length === 0) {
    return { columns: [], rowLabels: [] }
  }
  const src = sources ?? (await defaultSources())
  const responses = await src.products(ids)

  const rowLabels: string[] = []
  const columns: CompareColumnModel[] = []
  for (const response of responses) {
    const model = toProductDetailModel(
      response,
      lang,
      src.currency ? { currency: src.currency } : {}
    )
    if (!model) {
      continue
    }
    const rows: Record<string, string> = {}
    for (const group of model.specGroups) {
      for (const row of group.rows) {
        if (!rowLabels.includes(row.label)) {
          rowLabels.push(row.label)
        }
        rows[row.label] ??= valueOf(row.value)
      }
    }
    const first = model.variants[0]
    const image = first?.images[0]
    const sellsOnItsOwn = model.kind === 'standard' || model.kind === 'digital'
    columns.push({
      id: model.id,
      title: model.title,
      href: productHref(lang, model.id, undefined, model.slug),
      rows,
      ...(image ? { image } : {}),
      ...(first ? { price: first.price } : {}),
      ...(first && model.variants.length === 1 && sellsOnItsOwn
        ? { variantId: first.id }
        : {}),
      entry: {
        id: model.id,
        title: model.title,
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
      },
    })
  }
  return { columns, rowLabels }
}
