'use client'

import { claimSupportViewLink, endSupportView } from '@paakd/actions'
import {
  Alert,
  AlertDescription,
  Button,
  SupportViewBanner,
} from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { useEffect, useRef, useState } from 'react'

/**
 * support-view.tsx — SF 12 task 7: the storefront's half of a support view
 * (Phase 105). Staff open the shop as a customer from a one-time link; the
 * backend refuses what a support session may not do (payment, orders, the
 * account's address or password, redeeming, downloads, saved cards), and
 * the storefront says, on every page, that this is a support view.
 *
 * The browser leaves with a full load: the cookie changes under it, and a
 * load is what drops every slice that still holds the previous customer.
 */
export type LeavePage = (_href: string) => void

const leaveByLoad: LeavePage = href => window.location.assign(href)

/**
 * `/support-view?token=…`: claim the link. Nothing is spent until the button
 * is pressed, and the page writes no cookie while it renders.
 */
export function SupportViewClaim({
  lang,
  token,
  leave = leaveByLoad,
}: {
  lang: string
  token: string
  leave?: LeavePage
}) {
  const { t } = createTranslation('common')
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(
    token.trim() ? undefined : t('supportView.claim.invalid-link')
  )

  const claim = () => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(undefined)
    void claimSupportViewLink(token)
      .then(result => {
        if (result.status === 'success') {
          leave(`/${lang}/account`)
          return
        }
        setError(
          t(
            result.kind === 'invalid-link'
              ? 'supportView.claim.invalid-link'
              : 'supportView.claim.unavailable'
          )
        )
      })
      .catch(() => setError(t('supportView.claim.unavailable')))
      .finally(() => {
        inFlight.current = false
        setBusy(false)
      })
  }

  return (
    <section
      className="mx-auto flex w-full max-w-md flex-col gap-4 py-8"
      data-testid="support-view-claim"
    >
      <h1 className="text-h3">{t('supportView.claim.heading')}</h1>
      <p className="text-body-sm text-muted-foreground">
        {t('supportView.claim.hint')}
      </p>
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {token.trim() ? (
        <Button className="self-start" disabled={busy} onClick={claim}>
          {t('supportView.claim.submit')}
        </Button>
      ) : null}
    </section>
  )
}

/**
 * The banner every page shows during a support view, from the session's
 * marker: whose account, the time left, and a way to end it now.
 */
export function SupportViewBar({
  lang,
  customerEmail,
  endsAt,
  renderedAt,
  leave = leaveByLoad,
}: {
  lang: string
  customerEmail: string
  endsAt: string
  /** The server's clock at render, so the first paint hydrates unchanged. */
  renderedAt: string
  leave?: LeavePage
}) {
  const { t } = createTranslation('common')
  const [now, setNow] = useState(renderedAt)
  const ending = useRef(false)

  // The countdown is the only thing that moves; it asks nothing of anyone.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date().toISOString()), 1000)
    return () => clearInterval(timer)
  }, [])

  const end = () => {
    if (ending.current) return
    ending.current = true
    void endSupportView()
      .catch(() => undefined)
      .finally(() => leave(`/${lang}`))
  }

  return (
    <SupportViewBanner
      view={{
        staffLabel: t('supportView.banner.staff'),
        customerLabel: customerEmail,
        endsAt,
      }}
      now={now}
      onEnd={end}
      labels={{
        region: t('supportView.banner.region'),
        viewing: t('supportView.banner.viewing'),
        remaining: t('supportView.banner.remaining'),
        expired: t('supportView.banner.expired'),
        end: t('supportView.banner.end'),
      }}
    />
  )
}
