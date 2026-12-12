'use client'

import {
  cancelEmailChange,
  confirmEmailChange,
  type AccountFailureKind,
} from '@paakd/actions'
import { Alert, AlertDescription, Button } from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { useRef, useState } from 'react'

export type EmailChangeStep = 'confirm' | 'cancel'

type Outcome =
  | { kind: 'idle' }
  | { kind: 'done' }
  | { kind: 'failed'; reason: AccountFailureKind }

/**
 * email-change-link-scene.tsx — SF 12 task 4. Where the two email-change
 * links land (Phase 101): the new address's link confirms the change, the old
 * address's link cancels it. Both carry their own token and work signed out.
 *
 * Opening the page spends nothing. Mail scanners fetch links before a person
 * does, and a fetch that confirmed or cancelled a change would decide it for
 * them — so the shopper presses the button.
 */
export function EmailChangeLinkScene({
  lang,
  step,
  token,
}: {
  lang: string
  step: EmailChangeStep
  token: string
}) {
  const { t } = createTranslation('security')
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome>(
    token.trim() ? { kind: 'idle' } : { kind: 'failed', reason: 'invalid-link' }
  )

  const spend = () => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)

    const action = step === 'confirm' ? confirmEmailChange : cancelEmailChange
    void action(token)
      .then(result =>
        setOutcome(
          result.status === 'success'
            ? { kind: 'done' }
            : { kind: 'failed', reason: result.kind }
        )
      )
      .catch(() => setOutcome({ kind: 'failed', reason: 'unavailable' }))
      .finally(() => {
        inFlight.current = false
        setBusy(false)
      })
  }

  return (
    <section
      className="mx-auto flex w-full max-w-md flex-col gap-4 py-8"
      data-testid="email-change-link"
    >
      <h1 className="text-h3">{t(`emailLink.${step}.heading`)}</h1>

      {outcome.kind === 'done' ? (
        <>
          <p role="status" className="text-body">
            {t(`emailLink.${step}.done`)}
          </p>
          <a
            className="text-sm underline"
            href={step === 'confirm' ? `/${lang}/sign-in` : `/${lang}/account`}
          >
            {t(`emailLink.${step}.next`)}
          </a>
        </>
      ) : null}

      {outcome.kind === 'failed' ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t(`errors.${outcome.reason}`)}</AlertDescription>
        </Alert>
      ) : null}

      {outcome.kind === 'idle' ? (
        <>
          <p className="text-body-sm text-muted-foreground">
            {t(`emailLink.${step}.hint`)}
          </p>
          <Button className="self-start" disabled={busy} onClick={spend}>
            {t(`emailLink.${step}.submit`)}
          </Button>
        </>
      ) : null}
    </section>
  )
}
