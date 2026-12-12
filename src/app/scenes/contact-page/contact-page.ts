import 'server-only'

import { getContactPage, type ActionResult } from '@paakd/actions'
import { PageModelSchema, type PageModel } from '@paakd/design'
import { cache } from 'react'
import { toSectionModels } from '@paakd/design/cms-page'

/**
 * contact-page.ts — what `/[lang]/contact-page` reads (SF Phase 1 task 6).
 *
 * The contact page is Forest's `contact-page` collection type, not a
 * meta-page: one zone, `contacts`, holding `contact.customer-contact-tile` and
 * `article.article`. The page adapters already map both (DEVIATIONS D29:
 * the tile → `contact-cards`, its `cta` label the call button), so the
 * document becomes a `PageModel` whose zone is `above` and goes through the
 * same `composePage` → `PageRenderer` path as every composed page.
 *
 * Which document: the first in the locale, as the route has always read it
 * (DEVIATIONS D102).
 */

/** Where the contact page is served, under the locale. */
export const CONTACT_PAGE_PATH = '/contact-page'

/**
 * The contact page as a `PageModel`, once per request (`generateMetadata` and
 * the body share it). `null` when there is none; `failed` when the CMS could
 * not be read, or sent a document the adapters cannot build.
 */
export const readContactPage = cache(
  async (locale: string): Promise<ActionResult<PageModel | null>> => {
    const read = await getContactPage(locale)
    if (read.status !== 'success') return read
    const doc = read.value
    if (!doc) return { status: 'success', value: null }
    const parsed = PageModelSchema.safeParse({
      id: doc.documentId,
      // A page of its own with no commerce reference and no listing: the
      // composable vocabulary's `custom`.
      type: 'custom',
      title: doc.title,
      locale,
      href: `/${locale}${CONTACT_PAGE_PATH}`,
      above: toSectionModels(doc.contacts, { locale }),
      below: [],
      ...(doc.publishedAt ? { publishedAt: doc.publishedAt } : {}),
    })
    return parsed.success
      ? { status: 'success', value: parsed.data }
      : { status: 'failed', reason: 'Could not load the contact page.' }
  }
)
