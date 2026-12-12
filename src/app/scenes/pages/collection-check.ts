import { Code } from '@connectrpc/connect'
import { getPageByUrl, readableCollectionId } from '@paakd/actions'
import { createProductsServiceAPIClient } from '@paakd/api'
import { configPropFromEnv, type GetConfigProp } from '@paakd/config'

/**
 * collection-check.ts — B689: the proxy asks whether a collection page has a
 * collection before the page streams, so a missing one answers a real HTTP
 * 404. Under `[lang]/loading.tsx` the page's own `notFound()` comes after the
 * shell's 200 (B521, `sf-phase-14` D7); products got the same check in B521.
 *
 * It reads what the page reads: the CMS page stored at `/collections/<handle>`
 * and the collection its `commerceRef` names. No page, a page anchored to no
 * collection, an id that names none (the seed's `col_placeholder`) or one the
 * catalogue does not have: `missing`. A read that fails or is slow: `unknown`,
 * and the page answers as it always did.
 */

export type CollectionCheck = 'present' | 'missing' | 'unknown'

/** As long as the product check waits (B521): the shell waits for the proxy. */
export const COLLECTION_CHECK_TIMEOUT_MS = 1_500

/** The request headers the page's reads send (`createHeadersInterceptor`). */
const PAGE_HEADERS = [
  'x-original-host',
  'x-sitepath',
  'x-locale',
  'x-region',
] as const

function configFromEnv(): GetConfigProp {
  return configPropFromEnv()
}
async function readCollection(
  handle: string,
  lang: string,
  pageHeaders: Headers
): Promise<CollectionCheck> {
  try {
    const page = await getPageByUrl(`/collections/${handle}`, lang)
    if (page.status !== 'success') return 'unknown'
    const ref = page.value?.commerceRef
    const id = ref?.kind === 'collection' ? ref.collectionId : undefined
    if (!id || !readableCollectionId(id)) return 'missing'

    const client = await createProductsServiceAPIClient({
      conf: configFromEnv(),
      headers: Object.fromEntries(
        PAGE_HEADERS.map(name => [name, pageHeaders.get(name)])
      ),
    })
    const answer = await client.getCollectionByID({ id })
    if (answer.isOk()) return 'present'
    const { code, reason } = answer.error
    return code === Code.NotFound ||
      (code === Code.InvalidArgument &&
        typeof reason === 'string' &&
        reason.startsWith('invalid collection ID'))
      ? 'missing'
      : 'unknown'
  } catch {
    return 'unknown'
  }
}

/** One bounded read of the collection at `handle`, in `lang`. */
export async function checkCollection(
  handle: string,
  lang: string,
  pageHeaders: Headers
): Promise<CollectionCheck> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<CollectionCheck>(resolve => {
    timer = setTimeout(() => resolve('unknown'), COLLECTION_CHECK_TIMEOUT_MS)
  })
  try {
    return await Promise.race([
      readCollection(handle, lang, pageHeaders),
      timeout,
    ])
  } finally {
    clearTimeout(timer)
  }
}
