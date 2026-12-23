'use client'

import {
  finderStep,
  type FinderAnswerInput,
  type FinderView,
} from '@paakd/actions'
import { GuidedFinder } from '@paakd/design'
import type { Route } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useReducer, useRef, useState, useTransition } from 'react'
import {
  FINDER_PARAM,
  finderHref,
  finderModel,
  finderQuery,
  parseFinderAnswers,
  serializeFinderAnswers,
  stepsOf,
  type FinderData,
} from './finder-state'
import { listingHref } from './listing-controls'
import { cachedNumberFormat } from '@paakd/design/intl-cache'

/**
 * finder-slot.tsx — a category's guided finder (SF Phase 9, task 06):
 * `GuidedFinder` over `FinderStep`, above the listing.
 *
 * The questions on the path came with the page (`finder-load.ts` asked on
 * the server). Each later answer is the `finderStep` server action, called
 * from the block's callbacks — nothing is fetched on mount — and is written
 * to the URL (`?finder=`): a new question answered is a history entry, a
 * changed answer replaces it, so back walks the answers back.
 *
 * The URL is the state: the answers are read from it, so back and forward —
 * and back from the listing the finder ended on, which the router redraws
 * from the tree it held before the first answer — show the question the URL
 * names. What `FinderStep` answered is kept in this tab's memory by the
 * answers it was asked with, so those redraws need no request. The end
 * ("See N products") is the category listing with the answers as its own
 * filters (`finderQuery`).
 */

export interface FinderSlotProps {
  data: FinderData
  locale: string
}

/**
 * What `FinderStep` answered in this tab, by category and answers. Read on
 * the client only: on the server a render has its own `data`.
 */
const answered = new Map<string, FinderView>()
const memoryKey = (categoryId: string, answers: string) =>
  `${categoryId}#${answers}`

export function FinderSlot({ data, locale }: FinderSlotProps) {
  const { t } = createTranslation('common')
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [, remembered] = useReducer((n: number) => n + 1, 0)
  const [pending, startTransition] = useTransition()
  const latest = useRef(0)

  const seeded = useState(() => {
    const seed = new Map<string, FinderView>()
    data.views.forEach((view, i) => {
      const key = serializeFinderAnswers(data.answers.slice(0, i))
      seed.set(key, view)
      if (typeof window !== 'undefined') {
        answered.set(memoryKey(data.categoryId, key), view)
      }
    })
    return seed
  })[0]
  const lookup = (key: string): FinderView | undefined =>
    seeded.get(key) ??
    (typeof window === 'undefined'
      ? undefined
      : answered.get(memoryKey(data.categoryId, key)))

  const fromUrl = parseFinderAnswers(
    searchParams?.get(FINDER_PARAM) ?? undefined
  )
  // The views along the URL's answers, as far as they were asked.
  const views: FinderView[] = []
  for (let i = 0; i <= fromUrl.length; i++) {
    const view = lookup(serializeFinderAnswers(fromUrl.slice(0, i)))
    if (!view) break
    views.push(view)
  }
  // The answers to the questions held — the last one's included while its
  // next question is on its way.
  const answers = fromUrl.slice(0, views.length)
  const urlKey = serializeFinderAnswers(answers)

  // The block keeps which question shows. Our own answers move it; anything
  // else that changes the URL (back, forward) redraws it where the URL is.
  const ours = useRef(urlKey)
  const [mount, setMount] = useState({ key: 0, seen: urlKey })
  if (mount.seen !== urlKey) {
    setMount({
      key: ours.current === urlKey ? mount.key : mount.key + 1,
      seen: urlKey,
    })
  }

  const model = finderModel(views, answers)
  if (!model) return null
  const last = views.at(-1)!
  const steps = stepsOf(views)

  /** A skip moves the block on once the next question is known. */
  const moveOn = () =>
    setMount(current => ({ key: current.key + 1, seen: current.seen }))

  const ask = (next: FinderAnswerInput[], redraw: boolean) => {
    const key = serializeFinderAnswers(next)
    const href = finderHref(pathname, next)
    ours.current = key
    // A question answered for the first time is a step back can undo.
    if (next.length > fromUrl.length) window.history.pushState(null, '', href)
    else window.history.replaceState(null, '', href)
    // Draw from the URL just written (the router syncs its hooks to it too).
    remembered()
    const call = ++latest.current
    if (lookup(key)) {
      if (redraw) moveOn()
      return
    }
    startTransition(async () => {
      const res = await finderStep({
        categoryId: data.categoryId,
        answers: next,
      })
      if (res.status !== 'success' || !res.value) return
      answered.set(memoryKey(data.categoryId, key), res.value)
      if (call !== latest.current) return
      remembered()
      if (redraw) moveOn()
    })
  }

  const answer = (stepId: string, values: string[], redraw = false) => {
    const at = steps.findIndex(step => step.id === stepId)
    if (at < 0) return
    ask([...answers.slice(0, at), { stepId, values }], redraw)
  }

  const finish = () => {
    if (last.done) {
      router.push(listingHref(pathname, finderQuery(steps, answers)) as Route)
      return
    }
    const current = last.step
    if (!current) return
    // The block finishes on the last question it holds. Unanswered, the
    // shopper passed it by — redrawn on the next question once it is asked;
    // answered, its next question is on its way.
    if (!fromUrl.some(one => one.stepId === current.id)) {
      answer(current.id, [], true)
    }
  }

  const count = cachedNumberFormat(locale).format(last.total)
  return (
    <div data-testid="finder-slot">
      <GuidedFinder
        key={mount.key}
        initialStep={answers.length}
        model={pending ? { ...model, loading: true } : model}
        locale={locale}
        onAnswer={(stepId, ids) => answer(stepId, ids)}
        onComplete={finish}
        labels={{
          step: t('guidedFinder.step'),
          back: t('guidedFinder.back'),
          next: t('guidedFinder.next'),
          // The last question it holds is the end only once the server says
          // so; until then its button asks for the next question.
          finish: last.done
            ? t('guidedFinder.finish').replace('{count}', count)
            : t('guidedFinder.next'),
          skip: t('guidedFinder.skip'),
          optionCount: t('guidedFinder.optionCount'),
          matchCount: t('guidedFinder.matchCount'),
        }}
      />
    </div>
  )
}
