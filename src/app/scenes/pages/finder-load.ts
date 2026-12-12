import 'server-only'

import { finderStep, type ActionResult, type FinderView } from '@paakd/actions'
import {
  FINDER_PARAM,
  finderModel,
  parseFinderAnswers,
  type FinderData,
} from './finder-state'
import {
  listingQueryFrom,
  type ListingSearchParams,
  type ListingSubject,
} from './listing-slot'

/**
 * finder-load.ts — the guided finder of a category landing, on the server
 * (SF Phase 9, task 06). `FinderStep` is asked once per prefix of the URL's
 * answers, in parallel — with none, that is the first question — so the
 * first paint holds the question the shopper is on and every one before it
 * (the block's back button walks them). Later answers are the client's
 * server actions (`finder-slot.tsx`).
 *
 * No finder is drawn — and nothing is reserved for one — where:
 *
 * - the listing is not a category's;
 * - the category has no finder of its own (`NotFound`, or the shop-wide
 *   finder, which would narrow the whole shop rather than this category);
 * - the listing carries filters: that is the finder's end state (or the
 *   shopper's own narrowing), and the listing is the answer;
 * - `FinderStep` cannot answer.
 */

export interface FinderSources {
  step: typeof finderStep
}

export const defaultFinderSources: FinderSources = { step: finderStep }

const failed = (error: unknown): ActionResult<FinderView | null> => ({
  status: 'failed',
  reason: error instanceof Error ? error.message : 'unknown',
})

export async function loadFinder(
  subject: ListingSubject,
  searchParams: ListingSearchParams,
  sources: FinderSources = defaultFinderSources
): Promise<FinderData | null> {
  if (subject.kind !== 'category') return null
  const query = listingQueryFrom(searchParams)
  if (Object.keys(query.filters).length > 0 || query.price) return null

  let answers = parseFinderAnswers(searchParams[FINDER_PARAM])
  const asked = await Promise.all(
    Array.from({ length: answers.length + 1 }, (_, i) =>
      sources
        .step({ categoryId: subject.id, answers: answers.slice(0, i) })
        .catch(failed)
    )
  )

  const views: FinderView[] = []
  for (let i = 0; i < asked.length; i++) {
    const result = asked[i]!
    if (result.status !== 'success' || !result.value) break
    const view = result.value
    if (i === 0 && view.categoryId.toLowerCase() !== subject.id.toLowerCase()) {
      return null
    }
    views.push(view)
    // An answer to a question this path did not ask (a stale or edited
    // link) ends the path there.
    if (i < answers.length && view.step?.id !== answers[i]!.stepId) break
  }
  if (views.length === 0) return null
  answers = answers.slice(0, views.length - 1)
  if (!finderModel(views, answers)) return null
  return { categoryId: subject.id, answers, views }
}
