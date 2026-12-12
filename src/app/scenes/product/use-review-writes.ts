'use client'

/**
 * use-review-writes.ts — what a shopper does to reviews on the product page
 * (SF 9 task 02): the helpful vote, their own review ("your review" against
 * the write form), editing and deleting it, and its photos.
 *
 * - **Vote** — signed-in only. Counted at once and rolled back if the service
 *   refuses; `AlreadyExists` is a vote given before (the public read has no
 *   "did I vote" flag), shown as voted with the count unchanged. A vote cannot
 *   be taken back. A signed-out press — or a session that ran out — asks to
 *   sign in and comes back to the same review (`#review-<id>`).
 * - **Your review** — the route read it (`getMyReview`); it leads the list,
 *   once, marked as the shopper's. The form is offered only to a signed-in
 *   shopper with no review.
 * - **Write / edit** — photos first (`uploadReviewPhotos`), then the review
 *   with their ids. An edit keeps the photos it had — less any the shopper
 *   removed, the last one too (B229) — and adds the new ones. The answer's
 *   status decides the message: an edit always re-enters moderation.
 *   A refused write answers `false`, which keeps the form open.
 *
 * Nothing here fetches on mount: every request answers a press.
 */

import {
  createReview,
  deleteMyReview,
  markReviewHelpful,
  updateMyReview,
  uploadReviewPhotos,
  type MyReviewModel,
} from '@paakd/actions'
import type { ReviewModel, WriteReviewValues } from '@paakd/design'
import * as React from 'react'

import { useSignedInRefusal } from '../session/access'

export interface UseReviewWritesOptions {
  productId: string
  locale: string
  /** The route found a session. */
  signedIn: boolean
  /** The shopper's review of this product, as the route read it. */
  initial: MyReviewModel | null
  /** Sends a signed-out shopper to sign in, back to `#<anchor>`. */
  signIn: (_anchor: string) => void
  notify: {
    success: (_message: string) => void
    error: (_message: string) => void
  }
  /** `common` namespace. */
  t: (_key: string) => string
  /** Asks before a delete; the scene's is `window.confirm`. */
  confirm: (_message: string) => boolean
}

export interface UseReviewWrites {
  mine: MyReviewModel | null
  canWrite: boolean
  /**
   * The list to render: the shopper's review first (unless a filter is on —
   * it may not match), deleted ones gone, and every vote applied.
   */
  show: (
    _items: ReviewModel[],
    _options?: { filtered?: boolean }
  ) => ReviewModel[]
  onHelpfulVote: (_reviewId: string, _voted: boolean) => void
  onSubmitReview: (
    _values: WriteReviewValues & { id?: string }
  ) => Promise<boolean>
  onDeleteReview: (_reviewId: string) => Promise<void>
}

const anchorOf = (reviewId: string) => `review-${reviewId}`

export function useReviewWrites({
  productId,
  locale,
  signedIn,
  initial,
  signIn,
  notify,
  t,
  confirm,
}: UseReviewWritesOptions): UseReviewWrites {
  const [mine, setMine] = React.useState<MyReviewModel | null>(initial)
  // SF 12 task 2: what signing in would not fix — a support view writes no
  // review and casts no vote (Phase 105). Refused here, nothing is sent.
  const refused = {
    create: useSignedInRefusal('reviews.createReview'),
    update: useSignedInRefusal('reviews.updateMyReview'),
    remove: useSignedInRefusal('reviews.deleteMyReview'),
    vote: useSignedInRefusal('reviews.markReviewHelpful'),
  }
  const [deleted, setDeleted] = React.useState<ReadonlySet<string>>(new Set())
  // A review's count as this page knows it after a vote, and which it voted.
  const [counts, setCounts] = React.useState<Record<string, number>>({})
  const [voted, setVoted] = React.useState<ReadonlySet<string>>(new Set())
  // The counts last rendered: a vote counts from what the shopper saw.
  const seen = React.useRef<Record<string, number>>({})
  // Votes in flight; a second press while one is asking asks nothing.
  const asking = React.useRef(new Set<string>())

  const show: UseReviewWrites['show'] = (items, options = {}) => {
    // The shopper's own review carries no vote: nobody votes for their own.
    const own: ReviewModel | undefined = (() => {
      if (!mine || options.filtered) return undefined
      const { helpful: _unvoted, ...review } = mine
      return { ...review, mine: true }
    })()
    const rest = items.filter(
      item => !deleted.has(item.id) && item.id !== mine?.id
    )
    const list = own ? [own, ...rest] : rest
    return list.map(item => {
      if (item.mine || !item.helpful) return item
      seen.current[item.id] = item.helpful.count
      return {
        ...item,
        helpful: {
          count: counts[item.id] ?? item.helpful.count,
          voted: voted.has(item.id),
        },
      }
    })
  }

  const setVote = (reviewId: string, on: boolean) =>
    setVoted(current => {
      const next = new Set(current)
      if (on) next.add(reviewId)
      else next.delete(reviewId)
      return next
    })
  const setCount = (reviewId: string, count: number | undefined) =>
    setCounts(current => {
      const { [reviewId]: _dropped, ...rest } = current
      return count === undefined ? rest : { ...rest, [reviewId]: count }
    })

  const onHelpfulVote: UseReviewWrites['onHelpfulVote'] = (reviewId, want) => {
    // A vote cannot be taken back: the pressed button stays pressed.
    if (!want || voted.has(reviewId) || asking.current.has(reviewId)) return
    if (refused.vote) {
      notify.error(refused.vote)
      return
    }
    if (!signedIn) {
      signIn(anchorOf(reviewId))
      return
    }
    const before = counts[reviewId] ?? seen.current[reviewId] ?? 0
    asking.current.add(reviewId)
    setVote(reviewId, true)
    setCount(reviewId, before + 1)

    const rollBack = () => {
      setVote(reviewId, false)
      setCount(reviewId, undefined)
    }
    void markReviewHelpful(reviewId)
      .then(answer => {
        if (answer.ok && !answer.alreadyVoted) {
          setCount(reviewId, answer.helpfulCount)
        } else if (answer.ok) {
          // Counted before this page was drawn: voted, and the count stands.
          setCount(reviewId, undefined)
        } else {
          rollBack()
          if (answer.reason === 'not_signed_in') signIn(anchorOf(reviewId))
          else notify.error(t('reviews.voteFailed'))
        }
      })
      .catch(() => {
        rollBack()
        notify.error(t('reviews.voteFailed'))
      })
      .finally(() => asking.current.delete(reviewId))
  }

  const onSubmitReview: UseReviewWrites['onSubmitReview'] = async values => {
    const refusal = values.id ? refused.update : refused.create
    if (refusal) {
      notify.error(refusal)
      return false
    }
    if (!signedIn) {
      signIn('reviews')
      return false
    }
    try {
      let added: string[] = []
      if (values.photos && values.photos.length > 0) {
        const form = new FormData()
        for (const photo of values.photos) form.append('files', photo)
        const uploaded = await uploadReviewPhotos(form)
        if (!uploaded.ok) {
          if (uploaded.reason === 'not_signed_in') signIn('reviews')
          else notify.error(t(`reviews.photoErrors.${uploaded.reason}`))
          return false
        }
        added = uploaded.photos.map(photo => photo.fileId)
      }

      const editing = values.id !== undefined
      const answer = values.id
        ? await updateMyReview({
            reviewId: values.id,
            rating: values.rating,
            title: values.title,
            body: values.body,
            // Absent keeps the photos as they are. Once the shopper removed
            // one or added some, the list is what the review keeps then
            // gains — an empty one removes them all (B229).
            ...(values.keptPhotoIds !== undefined || added.length > 0
              ? {
                  imageFileIds: [
                    ...(values.keptPhotoIds ?? mine?.imageFileIds ?? []),
                    ...added,
                  ],
                }
              : {}),
          })
        : await createReview({
            productId,
            locale,
            rating: values.rating,
            title: values.title,
            body: values.body,
            imageFileIds: added,
            ...(values.fit ? { fit: values.fit } : {}),
          })
      if (!answer.ok) {
        if (answer.reason === 'not_signed_in') signIn('reviews')
        else notify.error(t(`reviews.errors.${answer.reason}`))
        return false
      }
      setMine(answer.review)
      notify.success(
        t(
          editing
            ? answer.awaitingModeration
              ? 'reviews.updatedPending'
              : 'reviews.updated'
            : answer.awaitingModeration
              ? 'reviews.postedPending'
              : 'reviews.posted'
        )
      )
      return true
    } catch {
      notify.error(t('reviews.errors.failed'))
      return false
    }
  }

  const onDeleteReview: UseReviewWrites['onDeleteReview'] = async reviewId => {
    if (refused.remove) {
      notify.error(refused.remove)
      return
    }
    if (!confirm(t('reviews.confirmDelete'))) return
    try {
      const answer = await deleteMyReview(reviewId)
      if (!answer.ok) {
        if (answer.reason === 'not_signed_in') signIn('reviews')
        else notify.error(t('reviews.errors.failed'))
        return
      }
      setMine(null)
      setDeleted(current => new Set(current).add(reviewId))
      notify.success(t('reviews.deleted'))
    } catch {
      notify.error(t('reviews.errors.failed'))
    }
  }

  return {
    mine,
    canWrite: signedIn && mine === null && !refused.create,
    show,
    onHelpfulVote,
    onSubmitReview,
    onDeleteReview,
  }
}
