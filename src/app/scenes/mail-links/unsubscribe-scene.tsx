'use client'

import { unsubscribeMarketing } from '@paakd/actions'
import { Alert, AlertDescription, Button } from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { useRef, useState } from 'react'

type Outcome = 'idle' | 'done' | 'invalid' | 'failed'

/**
 * unsubscribe-scene.tsx — SF 18 task 3 (W2). Where the unsubscribe link in a
 * marketing mail lands (`notificationservice/service.go`), signed out: the
 * token is the only proof, and the account guard would send the reader to a
 * login they may not have.
 *
 * Opening the page unsubscribes nobody. Mail gateways fetch links to scan
 * them, and a fetch that unsubscribed would decide for the reader — so the
 * reader presses the button.
 */
export function UnsubscribeScene({
  lang,
  token,
}: {
  lang: string
  token: string
}) {
  const { t } = createTranslation('mail-links')
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome>(
    token.trim() ? 'idle' : 'invalid'
  )

  const unsubscribe = () => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    void unsubscribeMarketing(token)
      .then(result => setOutcome(result.ok ? 'done' : result.reason))
      .catch(() => setOutcome('failed'))
      .finally(() => {
        inFlight.current = false
        setBusy(false)
      })
  }

  return (
    <section
      className="mx-auto flex w-full max-w-md flex-col gap-4 py-8"
      data-testid="marketing-unsubscribe"
    >
      <h1 className="text-h3">{t('unsubscribe.heading')}</h1>

      {outcome === 'done' ? (
        <>
          <p role="status" className="text-body">
            {t('unsubscribe.done')}
          </p>
          <a className="text-sm underline" href={`/${lang}`}>
            {t('unsubscribe.next')}
          </a>
        </>
      ) : null}

      {outcome === 'invalid' || outcome === 'failed' ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t(`unsubscribe.${outcome}`)}</AlertDescription>
        </Alert>
      ) : null}

      {outcome === 'idle' || outcome === 'failed' ? (
        <>
          <p className="text-body-sm text-muted-foreground">
            {t('unsubscribe.hint')}
          </p>
          <Button className="self-start" disabled={busy} onClick={unsubscribe}>
            {t('unsubscribe.submit')}
          </Button>
        </>
      ) : null}
    </section>
  )
}
