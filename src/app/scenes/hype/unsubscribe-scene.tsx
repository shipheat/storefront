'use client'

import { leaveSignup } from '@paakd/actions'
import { Button, Container } from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import * as React from 'react'

export interface UnsubscribeSceneProps {
  /** The token the alert email carried; empty when the link had none. */
  token: string
}

/**
 * The page a hype alert's "leave the list" link goes to.
 *
 * Leaving is one click and not one that happens on page load: a link
 * pre-fetched by a mail client would otherwise unsubscribe someone who never
 * opened it.
 */
export function UnsubscribeScene({ token }: UnsubscribeSceneProps) {
  // SF 17: the email's language, from the `hype` bundle.
  const { t } = useTranslation('hype')
  const [busy, setBusy] = React.useState(false)
  const [left, setLeft] = React.useState(false)
  const [error, setError] = React.useState<string>()

  const leave = () => {
    setBusy(true)
    setError(undefined)
    void leaveSignup({ token })
      .then(result => {
        if (result.status === 'success') setLeft(true)
        else setError(result.reason)
      })
      .catch(() => setError(t('unsubscribe.failed')))
      .finally(() => setBusy(false))
  }

  return (
    <Container className="flex flex-col items-start gap-4 py-10">
      <h1 data-testid="hype-unsubscribe-heading" className="text-h2">
        {t('unsubscribe.heading')}
      </h1>

      {!token ? (
        <p data-testid="hype-unsubscribe-dead" className="text-body">
          {t('unsubscribe.dead')}
        </p>
      ) : left ? (
        <p data-testid="hype-unsubscribe-done" className="text-body">
          {t('unsubscribe.done')}
        </p>
      ) : (
        <>
          <p className="text-body">{t('unsubscribe.intro')}</p>
          <Button
            type="button"
            data-testid="hype-unsubscribe-cta"
            disabled={busy}
            loading={busy}
            onClick={leave}
          >
            {t('unsubscribe.cta')}
          </Button>
          {error ? (
            <p
              role="alert"
              data-testid="hype-unsubscribe-error"
              className="text-body-sm text-destructive"
            >
              {error}
            </p>
          ) : null}
        </>
      )}
    </Container>
  )
}
