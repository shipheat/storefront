'use client'

import {
  askQuestion,
  listProductQuestions,
  markAnswerHelpful,
  type QuestionModel,
} from '@paakd/actions'
import {
  AskQuestionForm,
  QuestionList,
  toast,
  type AskQuestionValues,
} from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import * as React from 'react'
import { useHumanCheck, withHumanCheck } from '../human-check/human-check'
import { useSignedInRefusal } from '../session/access'

/**
 * product-questions.tsx — the product page's questions and answers (SF Phase
 * 9, task 7; Baymard P10), under the reviews anchor.
 *
 * The route reads the first page with the product (no fetch on mount); "show
 * more" asks for the next page. Asking is open to a signed-in shopper and to
 * a guest with an email; the backend wants a human check on every question
 * (Phase 98, `always`), so the widget is shown with the form when the shop
 * has a key. An asked question joins the list at once, marked as waiting for
 * a moderator, so the asker does not ask it again.
 *
 * A helpful vote is the review vote's rules: signed in only (a guest is sent
 * to sign in and brought back to this section), counted at once and taken
 * back if the service refuses it, and one per shopper — a vote the service
 * already holds is shown as voted. `questions/v1` has no way to withdraw a
 * vote, so a voted answer stays voted.
 */

export interface ProductQuestionsProps {
  productId: string
  locale: string
  initial: { items: QuestionModel[]; total: number; hasMore: boolean }
  signedIn: boolean
  /** The shop's Turnstile site key; `''` for a shop without one. */
  humanCheckSiteKey?: string
  /** Where a signed-out voter signs in; it brings them back here. */
  loginHref: string
  /** Injected in specs. */
  navigate?: (_href: string) => void
}

const PAGE = 5

type Helpful = { count: number; voted?: boolean }

function withHelpful(
  items: QuestionModel[],
  answerId: string,
  helpful: Helpful
): QuestionModel[] {
  return items.map(question =>
    question.answers.some(answer => answer.id === answerId)
      ? {
          ...question,
          answers: question.answers.map(answer =>
            answer.id === answerId ? { ...answer, helpful } : answer
          ),
        }
      : question
  )
}

function helpfulOf(
  items: QuestionModel[],
  answerId: string
): Helpful | undefined {
  for (const question of items) {
    const answer = question.answers.find(one => one.id === answerId)
    if (answer) return answer.helpful
  }
  return undefined
}

export function ProductQuestions({
  productId,
  locale,
  initial,
  signedIn,
  humanCheckSiteKey = '',
  loginHref,
  navigate = href => window.location.assign(href),
}: ProductQuestionsProps) {
  const { t } = useTranslation('common')
  const [items, setItems] = React.useState(initial.items)
  const [total, setTotal] = React.useState(initial.total)
  const [hasMore, setHasMore] = React.useState(initial.hasMore)
  const [loading, setLoading] = React.useState(false)
  const [asking, setAsking] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const itemsRef = React.useRef(items)
  itemsRef.current = items
  // SF 12 task 2: a support view asks and votes on nothing (Phase 105).
  const askRefused = useSignedInRefusal('questions.askQuestion')
  const voteRefused = useSignedInRefusal('questions.markAnswerHelpful')
  const check = useHumanCheck({
    siteKey: humanCheckSiteKey,
    policy: 'always',
    lang: locale,
  })

  const loadMore = () => {
    setLoading(true)
    void listProductQuestions({
      productId,
      limit: PAGE,
      offset: itemsRef.current.filter(
        question => question.status === 'approved'
      ).length,
    })
      .then(result => {
        if (!result.ok) {
          toast.error(t('productQuestions.loadFailed'))
          return
        }
        setItems(kept => [
          ...kept,
          ...result.page.items.filter(
            question => !kept.some(one => one.id === question.id)
          ),
        ])
        setTotal(result.page.total)
        setHasMore(result.page.hasMore)
      })
      .catch(() => toast.error(t('productQuestions.loadFailed')))
      .finally(() => setLoading(false))
  }

  const onVote = (answerId: string, voted: boolean) => {
    // No RPC withdraws a vote: a voted answer stays voted.
    if (!voted) return
    if (voteRefused) {
      toast.error(voteRefused)
      return
    }
    if (!signedIn) {
      navigate(loginHref)
      return
    }
    const before = helpfulOf(itemsRef.current, answerId)
    if (!before || before.voted) return
    setItems(kept =>
      withHelpful(kept, answerId, { count: before.count + 1, voted: true })
    )
    void markAnswerHelpful({ answerId })
      .then(result => {
        switch (result.status) {
          case 'voted':
            setItems(kept => withHelpful(kept, answerId, result.helpful))
            return
          case 'already_voted':
            setItems(kept =>
              withHelpful(kept, answerId, { count: before.count, voted: true })
            )
            return
          case 'not_signed_in':
            setItems(kept => withHelpful(kept, answerId, before))
            navigate(loginHref)
            return
          default:
            setItems(kept => withHelpful(kept, answerId, before))
            toast.error(t('productQuestions.voteFailed'))
        }
      })
      .catch(() => {
        setItems(kept => withHelpful(kept, answerId, before))
        toast.error(t('productQuestions.voteFailed'))
      })
  }

  const onAsk = async (values: AskQuestionValues) => {
    if (askRefused) {
      toast.error(askRefused)
      return
    }
    setBusy(true)
    try {
      const { result } = await withHumanCheck(
        check,
        humanToken =>
          askQuestion({
            productId,
            body: values.body,
            ...(values.email ? { email: values.email } : {}),
            locale,
            ...(humanToken ? { humanToken } : {}),
          }),
        answer => answer.status === 'human_check_required'
      )
      if (result.status === 'asked') {
        setItems(kept => [result.question, ...kept])
        setAsking(false)
        toast.success(t('productQuestions.asked'))
        return
      }
      toast.error(
        t(
          result.status === 'rate_limited'
            ? 'productQuestions.rateLimited'
            : result.status === 'human_check_required'
              ? 'productQuestions.humanCheck'
              : result.status === 'invalid' ||
                  result.status === 'email_required'
                ? 'productQuestions.invalid'
                : 'productQuestions.askFailed'
        )
      )
    } catch {
      toast.error(t('productQuestions.askFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      data-testid="product-questions"
      id="questions"
      className="scroll-mt-24"
    >
      <QuestionList
        items={items}
        locale={locale}
        total={total}
        canAsk={!asking && !askRefused}
        onAsk={() => setAsking(true)}
        hasMore={hasMore}
        onLoadMore={loadMore}
        loading={loading}
        onHelpfulVote={onVote}
        labels={{
          heading: t('productQuestions.heading'),
          ask: t('productQuestions.ask'),
          empty: t('productQuestions.empty'),
          loadMore: t('productQuestions.loadMore'),
          official: t('productQuestions.official'),
          verifiedBuyer: t('productQuestions.verifiedBuyer'),
          pending: t('productQuestions.pending'),
          unanswered: t('productQuestions.unanswered'),
          askedBy: t('productQuestions.askedBy'),
          askedOn: t('productQuestions.askedOn'),
          answered: t('productQuestions.answered'),
          count: {
            one: t('productQuestions.countOne'),
            other: t('productQuestions.countOther'),
          },
        }}
      />
      {asking ? (
        <div className="mt-6 flex flex-col gap-4">
          <AskQuestionForm
            signedIn={signedIn}
            onSubmit={values => void onAsk(values)}
            onCancel={() => setAsking(false)}
            maxLength={2000}
            busy={busy}
            labels={{
              body: t('productQuestions.form.body'),
              bodyPlaceholder: t('productQuestions.form.bodyPlaceholder'),
              bodyRequired: t('productQuestions.form.bodyRequired'),
              email: t('productQuestions.form.email'),
              emailPlaceholder: t('productQuestions.form.emailPlaceholder'),
              emailRequired: t('productQuestions.form.emailRequired'),
              emailInvalid: t('productQuestions.form.emailInvalid'),
              notice: t('productQuestions.form.notice'),
              submit: t('productQuestions.form.submit'),
              cancel: t('productQuestions.form.cancel'),
              remaining: t('productQuestions.form.remaining'),
            }}
          />
          {check.field}
        </div>
      ) : null}
    </div>
  )
}
