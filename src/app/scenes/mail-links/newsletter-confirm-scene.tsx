'use client'

import { confirmNewsletter } from '@paakd/actions'
import { Alert, AlertDescription, Button } from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { useCallback, useEffect, useRef, useState } from 'react'

type Outcome = 'confirming' | 'confirmed' | 'invalid' | 'failed'

/**
 * newsletter-confirm-scene.tsx — SF 18 task 2 (W1). Where the newsletter's
 * double opt-in mail links (`membershipservice/preferences.go`), signed out:
 * the token is the only proof.
 *
 * Opening the link is the confirmation — that is what double opt-in asks of
 * the subscriber — so the scene confirms as soon as it is on screen. It does
 * so from the browser, not from the server render: a mail gateway that
 * fetches every link to scan it gets the page and confirms nothing.
 *
 * A token the backend does not accept (forged, or already spent) is said to
 * be no good; a call that failed can be tried again.
 */
export function NewsletterConfirmScene({
  lang,
  token,
}: {
  lang: string
  token: string
}) {
  const { t } = createTranslation('mail-links')
  const sent = useRef(false)
  const [outcome, setOutcome] = useState<Outcome>(
    token.trim() ? 'confirming' : 'invalid'
  )

  const send = useCallback(() => {
    void confirmNewsletter(token)
      .then(result => setOutcome(result.ok ? 'confirmed' : result.reason))
      .catch(() => setOutcome('failed'))
  }, [token])

  useEffect(() => {
    if (sent.current || !token.trim()) return
    sent.current = true
    send()
  }, [send, token])

  const retry = () => {
    setOutcome('confirming')
    send()
  }

  return (
    <section
      className="mx-auto flex w-full max-w-md flex-col gap-4 py-8"
      data-testid="newsletter-confirm"
    >
      <h1 className="text-h3">{t('newsletter.heading')}</h1>

      {outcome === 'confirming' ? (
        <p role="status" className="text-body">
          {t('newsletter.confirming')}
        </p>
      ) : null}

      {outcome === 'confirmed' ? (
        <>
          <p role="status" className="text-body">
            {t('newsletter.confirmed')}
          </p>
          <a className="text-sm underline" href={`/${lang}`}>
            {t('newsletter.next')}
          </a>
        </>
      ) : null}

      {outcome === 'invalid' || outcome === 'failed' ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t(`newsletter.${outcome}`)}</AlertDescription>
        </Alert>
      ) : null}

      {outcome === 'failed' ? (
        <Button className="self-start" onClick={retry}>
          {t('newsletter.retry')}
        </Button>
      ) : null}
    </section>
  )
}
