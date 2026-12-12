import 'server-only'

import type { ActionResult } from '@paakd/actions'
import type { PageModel } from '@paakd/design'
import { readPageByUrl } from '../pages/page-scene'

/**
 * help-page.ts — what `/[lang]/help` reads (SF Phase 1 task 6).
 *
 * The help centre is a meta-page like any other, stored at the storefront path
 * it is served on (DEVIATIONS D40): url `/help`, so an editor's preview link
 * (`/<lang>/preview?url=/help`) lands on this route unchanged. Its `contents`
 * — the legacy `help.*` tiles and `article.article` included — are adapted by
 * the shared page adapters and drawn by `PageRenderer`; this scene no longer
 * owns a block of its own.
 *
 * SF 16 task 10 removed the help search (`help/[...slug]`) and the category
 * sheet (`help/@modal`): both served a hard-coded list. `/help/<slug>` now
 * falls through to the CMS catch-all (`[lang]/[...slug]`).
 */

/** Where the help page is stored and served. */
export const HELP_PAGE_URL = '/help'

/**
 * The help page, once per request (`readPageByUrl` is cached). `null` when no
 * page of type `help` is stored at `/help` — another page type there has a
 * route of its own; `failed` when the CMS could not be read.
 */
export async function readHelpPage(
  locale: string
): Promise<ActionResult<PageModel | null>> {
  const read = await readPageByUrl(HELP_PAGE_URL, locale)
  if (read.status !== 'success') return read
  return {
    status: 'success',
    value: read.value?.type === 'help' ? read.value : null,
  }
}
