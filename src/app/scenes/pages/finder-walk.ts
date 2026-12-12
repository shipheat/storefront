'use server'

import { finderStep, type FinderAnswerInput } from '@paakd/actions'
import type { FinderTurnModel } from '@paakd/design'
import i18n from '../../../../i18n.json'
import { requestLang } from '../../lib/request-lang'
import { defaultSources } from './resolver'
import { FINDER_MATCHES, finderTurnOf } from './finder-state'

/**
 * finder-walk.ts — a `guided-finder` section's next question (DS 27), over
 * `sitesearch/v1 FinderStep` by finder id. The section asks it from the
 * browser after each answer (`GuidedFinderWalkContext`, provided by
 * `section-signups.tsx`); its opening question came with the page
 * (`resolver.ts`'s `finders` source).
 *
 * At the end the matches are read as tiles, in the order `FinderStep` ranked
 * them. Never throws: an input it refuses, a finder it cannot read or a
 * failure is `null`, and the section keeps what it shows.
 */

const MAX_ID = 64
const MAX_ANSWERS = 10

export async function walkFinder(input: {
  finderId: string
  answers: FinderAnswerInput[]
}): Promise<FinderTurnModel | null> {
  try {
    const finderId = typeof input?.finderId === 'string' ? input.finderId : ''
    if (finderId === '' || finderId.length > MAX_ID) return null
    if (!Array.isArray(input.answers)) return null
    const answers = input.answers
      .slice(0, MAX_ANSWERS)
      .flatMap(answer =>
        answer &&
        typeof answer.stepId === 'string' &&
        Array.isArray(answer.values) &&
        answer.values.every(value => typeof value === 'string')
          ? [{ stepId: answer.stepId, values: answer.values }]
          : []
      )
    const res = await finderStep({ finderId, answers, size: FINDER_MATCHES })
    if (res.status !== 'success' || !res.value) return null
    const view = res.value
    const ids = view.productIds ?? []
    if (!view.done || ids.length === 0) return finderTurnOf(view)
    // The page the action was posted from names the tiles' language.
    const locale = (await requestLang()) ?? i18n.defaultLocale
    const tiles = await defaultSources.products(ids, { locale })
    return finderTurnOf(
      view,
      ids.flatMap(id => {
        const tile = tiles.values[id]
        return tile ? [tile] : []
      })
    )
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('[finder] walkFinder failed', error)
    return null
  }
}
