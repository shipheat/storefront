'use client'

import { Button, Container, HypeCountdown } from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import * as React from 'react'
import { claimOffer } from './claim-offer'

export interface ClaimSceneProps {
  /** The email's token; empty when the win is named by its event instead. */
  token: string
  /**
   * The event a signed-in winner was linked here by from the product page
   * (B304). Used only when there is no token.
   */
  eventId?: string
  locale: string
  /** The offer as `LookupRaffleOffer` answered, or `null` for a dead token. */
  offer: {
    eventId: string
    variantId: string
    /** The wire `HypeSignupStatus`; `4` is `OFFERED`, the only claimable one. */
    status: number
    /** ISO instant the offer lapses; empty when the wire sent none. */
    offerExpiresAt: string
  } | null
  /** The cart the won unit joins. Absent until the storefront holds one. */
  cartId?: string
  /** Freezes the countdown; the tests need stable digits. */
  now?: string | number
}

/** `HypeSignupStatus.OFFERED` — the only status a claim can still act on. */
const OFFERED = 4

/**
 * The page a raffle win's email links to: what was won, how long it is held,
 * and the one button that puts it in the cart.
 *
 * A spent, wrong or expired token is a flat "no longer valid" rather than a
 * form that fails on submit — the shopper cannot fix a token, so offering
 * them an action is offering them a dead end.
 */
export function ClaimScene({
  token,
  eventId,
  locale,
  offer,
  cartId,
  now,
}: ClaimSceneProps) {
  // SF 17: the email's language, from the `hype` bundle; the hold's
  // countdown words are the product page's (`common`).
  const { t } = useTranslation('hype')
  const { t: tc } = useTranslation('common')
  const [busy, setBusy] = React.useState(false)
  const [claimed, setClaimed] = React.useState(false)
  const [error, setError] = React.useState<string>()
  const [expired, setExpired] = React.useState(false)

  const claimable = offer !== null && offer.status === OFFERED && !expired

  const claim = () => {
    setBusy(true)
    setError(undefined)
    void claimOffer({
      ...(token || !eventId ? { token } : { eventId }),
      ...(cartId ? { cartId } : {}),
    })
      .then(result => {
        if (result.ok) setClaimed(true)
        else setError(result.message)
      })
      .catch(() => setError(t('claim.failed')))
      .finally(() => setBusy(false))
  }

  return (
    <Container className="flex flex-col items-start gap-4 py-10">
      <h1 data-testid="hype-claim-heading" className="text-h2">
        {offer === null ? t('claim.deadHeading') : t('claim.wonHeading')}
      </h1>

      {offer === null ? (
        <p data-testid="hype-claim-dead" className="text-body">
          {t('claim.dead')}
        </p>
      ) : claimed ? (
        <p data-testid="hype-claim-done" className="text-body text-success">
          {t('claim.done')}
        </p>
      ) : (
        <>
          <p data-testid="hype-claim-variant" className="text-body">
            {t('claim.held', { variant: offer.variantId })}
          </p>
          {offer.offerExpiresAt ? (
            <div className="flex items-center gap-2">
              <span className="text-body-sm">{t('claim.claimWithin')}</span>
              <HypeCountdown
                to={offer.offerExpiresAt}
                mode="hold"
                locale={locale}
                now={now}
                onElapsed={() => setExpired(true)}
                labels={{
                  minutes: tc('productPage.buyBox.countdownHold.minutes'),
                  seconds: tc('productPage.buyBox.countdownHold.seconds'),
                  elapsed: tc('productPage.buyBox.countdownHold.elapsed'),
                }}
              />
            </div>
          ) : null}
          {expired ? (
            <p
              data-testid="hype-claim-expired"
              role="alert"
              className="text-body"
            >
              {t('claim.expired')}
            </p>
          ) : null}
          <Button
            type="button"
            data-testid="hype-claim-cta"
            disabled={!claimable || busy}
            loading={busy}
            onClick={claim}
          >
            {t('claim.cta')}
          </Button>
          {error ? (
            <p
              role="alert"
              data-testid="hype-claim-error"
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
