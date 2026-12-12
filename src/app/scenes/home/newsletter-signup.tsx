'use client'

import { subscribeNewsletter } from '@paakd/actions'
import {
  NewsletterForm,
  type ApplicableDocumentModel,
  type NewsletterStatus,
} from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { useState } from 'react'
import { newsletterFormLabels } from './newsletter-labels'

/**
 * The newsletter form with its sign-up (SF 11 task 4). `SubscribeNewsletter`
 * starts double opt-in — nothing is sent until the address confirms — so
 * success says "check your inbox". What the visitor agreed to is the shop's
 * newsletter document when they ticked it (`<id>@<version>`), else the form's
 * own wording, which the action names.
 */

/** The consent text version for what a submitted form agreed to. */
export function consentVersionOf(
  consent: ApplicableDocumentModel | undefined,
  agreedIds: string[]
): string | undefined {
  if (!consent || !agreedIds.includes(consent.id)) return undefined
  return consent.version ? `${consent.id}@${consent.version}` : consent.id
}

export function NewsletterSignup({
  consent,
  className,
}: {
  consent?: ApplicableDocumentModel
  className?: string
}) {
  const [status, setStatus] = useState<NewsletterStatus>('idle')
  // B690: the form's words in the page's language.
  const { t } = createTranslation('common')

  const submit = async (values: {
    email: string
    consentDocumentIds: string[]
  }) => {
    setStatus('loading')
    const version = consentVersionOf(consent, values.consentDocumentIds)
    try {
      const answer = await subscribeNewsletter({
        email: values.email,
        ...(version ? { consentTextVersion: version } : {}),
      })
      setStatus(answer.ok ? 'success' : 'error')
    } catch {
      setStatus('error')
    }
  }

  return (
    <NewsletterForm
      {...(consent ? { consent } : {})}
      labels={newsletterFormLabels(t)}
      status={status}
      onSubmit={values => void submit(values)}
      {...(className ? { className } : {})}
    />
  )
}
