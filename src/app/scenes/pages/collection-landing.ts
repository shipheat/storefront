import 'server-only'

import { Code } from '@connectrpc/connect'
import { getCollectionsByIds, type ActionResult } from '@paakd/actions'
import type { GetCollectionByIDResponse } from '@paakd/api'
import type { PageModel } from '@paakd/design'
import { cache } from 'react'
import { readPageByUrl } from './page-scene'

export { collectionHref, collectionHrefOfPath } from './collection-href'

/**
 * collection-landing.ts — what `/[lang]/co/<handle>` reads (SF Phase
 * 1, task 4), once per request. The home page asks it too, about the buttons
 * that link to a collection (B689).
 *
 * `products/v1` has no `GetCollectionBySlug` (and no RPC lists collections),
 * so a handle resolves through the CMS: the page stored at
 * `/collections/<handle>` (a page's `url` is its storefront path, D40) names
 * the collection in its `commerceRef`, which `GetCollectionByID` reads. No
 * such page, no collection: 404 (DEVIATIONS D62).
 */

export interface CollectionLanding {
  collection: GetCollectionByIDResponse
  /** The CMS page stored at the collection's path — always there. */
  page: PageModel
}

/** The `url` the collection's CMS page is stored at. Not a link: the
 * storefront serves it at `collectionHref`, and this path answers 308. */
export const collectionPath = (handle: string) => `/collections/${handle}`

/**
 * The collection at `handle` with its page. `null` when no page there
 * references a collection, or the collection it references does not exist —
 * a placeholder such as the seed's `col_placeholder` included (B689);
 * `failed` when the CMS or the catalogue could not be read.
 */
export const readCollectionLanding = cache(
  async (
    handle: string,
    locale: string
  ): Promise<ActionResult<CollectionLanding | null>> => {
    const read = await readPageByUrl(collectionPath(handle), locale)
    if (read.status !== 'success') return read
    const page = read.value
    if (!page || page.commerce?.kind !== 'collection') {
      return { status: 'success', value: null }
    }

    const id = page.commerce.id
    const batch = await getCollectionsByIds([id])
    const collection = batch.values[id]
    if (collection) return { status: 'success', value: { collection, page } }
    const failure = batch.errors[id]
    if (failure?.code === Code.NotFound) {
      return { status: 'success', value: null }
    }
    return {
      status: 'failed',
      reason: failure?.reason ?? 'Could not load this collection.',
    }
  }
)
