'use client'

import { joinSignup, subscribeNewsletter } from '@paakd/actions'
import {
  GuidedFinderWalkContext,
  HypeSignupContext,
  NewsletterContext,
  RecommendationsTelemetryContext,
  type ApplicableDocumentModel,
  type GuidedFinderWalk,
  type HypeSignupContextValue,
  type NewsletterContextValue,
  type NewsletterSubmitValues,
  type NotifyMeKind,
  type NotifyMeResult,
} from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import * as React from 'react'
import { newsletterFormLabels } from '../home/newsletter-labels'
import { consentVersionOf } from '../home/newsletter-signup'
import { recommendationTelemetry } from '../recommendations/telemetry'
import { walkFinder } from './finder-walk'

/**
 * section-signups.tsx — what the CMS's sections hand an address to (SF 22).
 *
 * A section takes four props and no callback — the renderer walks a CMS
 * document, not a hand-written tree — so the one thing a section has to do
 * reaches it through context. Nobody provided one, and every hype section on
 * a composed page answered "Signups are not available here" (W31). This is
 * that provider, around every composed page and the home zones. It provides
 * the newsletter section's subscription too (W32), which submitted nothing,
 * and the recommendation shelves' telemetry (SF 24, W40): a CMS-placed shelf
 * reported its impressions and clicks to `noopTelemetry` until it did.
 *
 * `joinSignup` names the event for a launch alert and the variant for a
 * restock alert, as `hype/v1`'s `join_signup.subject_required` demands; the
 * section only knows it has a subject id, so the kind decides which it is.
 */
async function join(
  kind: NotifyMeKind,
  subjectId: string,
  email: string
): Promise<NotifyMeResult> {
  try {
    const result = await joinSignup({
      kind,
      ...(kind === 'launch_alert'
        ? { eventId: subjectId }
        : { variantId: subjectId }),
      email,
    })
    return result.status === 'success'
      ? { status: 'joined' }
      : { status: 'error', message: result.reason }
  } catch {
    return { status: 'error' }
  }
}

const hypeSignup: HypeSignupContextValue = { onJoin: join }

export interface SectionSignupsProps {
  children: React.ReactNode
  /**
   * The shop's newsletter consent document, read by the page only when it
   * places a newsletter section: what a ticked box agreed to, as the home
   * band names it (`consentVersionOf`).
   */
  newsletterConsent?: ApplicableDocumentModel
}

export function SectionSignups({
  children,
  newsletterConsent,
}: SectionSignupsProps) {
  const { t } = createTranslation('common')
  // DS 27: a `guided-finder` section asks its next question here.
  const finder = React.useMemo<GuidedFinderWalk>(
    () => ({
      walk: walkFinder,
      labels: {
        step: t('guidedFinder.step'),
        back: t('guidedFinder.back'),
        next: t('guidedFinder.next'),
        finish: t('guidedFinder.finish'),
        skip: t('guidedFinder.skip'),
        optionCount: t('guidedFinder.optionCount'),
        matchCount: t('guidedFinder.matchCount'),
        results: t('guidedFinder.results'),
        restart: t('guidedFinder.restart'),
      },
      messages: {
        failed: t('guidedFinder.failed'),
        retry: t('guidedFinder.retry'),
      },
    }),
    [t]
  )
  const newsletter = React.useMemo<NewsletterContextValue>(
    () => ({
      // `SubscribeNewsletter` has one list per shop; the section's `listId`
      // is not sent (design.md W32).
      subscribe: async (values: NewsletterSubmitValues) => {
        const version = consentVersionOf(
          newsletterConsent,
          values.consentDocumentIds
        )
        try {
          const answer = await subscribeNewsletter({
            email: values.email,
            ...(version ? { consentTextVersion: version } : {}),
          })
          return answer.ok
        } catch {
          return false
        }
      },
      ...(newsletterConsent ? { consent: newsletterConsent } : {}),
      // B690: the form's words in the page's language; the section's own
      // title and text are the editor's.
      labels: newsletterFormLabels(t),
    }),
    [newsletterConsent, t]
  )
  return (
    <HypeSignupContext.Provider value={hypeSignup}>
      <NewsletterContext.Provider value={newsletter}>
        <RecommendationsTelemetryContext.Provider
          value={recommendationTelemetry}
        >
          <GuidedFinderWalkContext.Provider value={finder}>
            {children}
          </GuidedFinderWalkContext.Provider>
        </RecommendationsTelemetryContext.Provider>
      </NewsletterContext.Provider>
    </HypeSignupContext.Provider>
  )
}
