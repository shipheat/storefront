'use client'

import {
  guestClaim,
  guestReturn,
  type CaseOrder,
  type ClaimView,
  type ReturnView,
} from '@paakd/actions'
import useTranslation from 'next-translate/useTranslation'
import { useEffect, useRef, useState } from 'react'

import { ClaimDetail } from '../account/blocks/case-detail'
import { ReturnDetail } from '../account/blocks/return-detail'
import {
  type TurnstileApi,
  useHumanCheck,
  withHumanCheck,
} from '../human-check/human-check'
import type { WatchedCase } from './watched-case'

type Shown =
  | { state: 'reading' }
  | { state: 'return'; value: ReturnView }
  | { state: 'claim'; value: ClaimView }
  /** No such case on this order: one message for every miss. */
  | { state: 'missing' }
  | { state: 'failed' }

export interface GuestCaseStatusProps {
  lang: string
  /** What the guest proved the order with; the case is read with it too. */
  proof: { orderNumber: string; email: string }
  /** The order, to name what is going back. */
  order: CaseOrder
  watched: WatchedCase
  /** The return as its request has just answered it: drawn with no read. */
  opened?: ReturnView
  /** The shop's Turnstile site key; without one no widget is ever shown. */
  humanCheckSiteKey?: string
  /** Injected in specs; the page loads Cloudflare's script. */
  turnstile?: TurnstileApi
}

/**
 * Where a guest's return or claim has got to (SF 21, W19): its status, what to
 * do next, the merchant's label and the code to show at the drop-off — the
 * account's own blocks, read with the number and email the order was found by.
 * A guest is offered no Cancel: that call needs a session.
 *
 * Both reads count toward the backend's human check (a wrong id is a miss), so
 * the read carries the token and, when the backend asks for one, challenges
 * and reads again — the creates' pattern.
 */
export function GuestCaseStatus({
  lang,
  proof,
  order,
  watched,
  opened,
  humanCheckSiteKey = '',
  turnstile,
}: GuestCaseStatusProps) {
  const { t } = useTranslation('returns')
  const [shown, setShown] = useState<Shown>(
    opened ? { state: 'return', value: opened } : { state: 'reading' }
  )
  const humanCheck = useHumanCheck({
    siteKey: humanCheckSiteKey,
    policy: 'after_failures',
    lang,
    ...(turnstile ? { api: turnstile } : {}),
  })
  // The controller is a new object each render; the read runs once per case.
  const check = useRef(humanCheck)
  useEffect(() => {
    check.current = humanCheck
  })

  const { orderNumber, email } = proof
  const { kind, id } = watched
  useEffect(() => {
    if (opened) return
    let stale = false
    const asked = (answer: { status: string; humanCheckRequired?: true }) =>
      answer.status === 'failed' && answer.humanCheckRequired === true
    const read = async (): Promise<Shown> => {
      if (kind === 'return') {
        const { result } = await withHumanCheck(
          check.current,
          humanToken =>
            guestReturn({
              orderNumber,
              email,
              returnId: id,
              ...(humanToken ? { humanToken } : {}),
            }),
          asked
        )
        if (result.status === 'success') {
          return { state: 'return', value: result.value }
        }
        return { state: result.notFound ? 'missing' : 'failed' }
      }
      const { result } = await withHumanCheck(
        check.current,
        humanToken =>
          guestClaim({
            orderNumber,
            email,
            claimId: id,
            ...(humanToken ? { humanToken } : {}),
          }),
        asked
      )
      if (result.status === 'success') {
        return { state: 'claim', value: result.value }
      }
      return { state: result.notFound ? 'missing' : 'failed' }
    }
    read()
      .catch((): Shown => ({ state: 'failed' }))
      .then(next => {
        if (!stale) setShown(next)
      })
    return () => {
      stale = true
    }
  }, [opened, kind, id, orderNumber, email])

  const titles = Object.fromEntries(
    order.lines.map(line => [line.lineItemId, line.title])
  )

  return (
    <section
      data-testid="guest-case-status"
      data-kind={kind}
      className="flex flex-col gap-3"
    >
      {shown.state === 'reading' ? (
        <p role="status" className="text-body-sm text-muted-foreground">
          {t('guest.reading')}
        </p>
      ) : null}
      {shown.state === 'return' ? (
        <ReturnDetail
          lang={lang}
          return={shown.value}
          orderNumber={orderNumber}
          titles={titles}
          cancellable={false}
        />
      ) : null}
      {shown.state === 'claim' ? (
        <ClaimDetail
          lang={lang}
          claim={shown.value}
          orderNumber={orderNumber}
        />
      ) : null}
      {shown.state === 'missing' || shown.state === 'failed' ? (
        <p
          role="alert"
          data-testid="guest-case-unavailable"
          className="text-body-sm text-destructive"
        >
          {t(shown.state === 'missing' ? 'guest.missing' : 'guest.failed')}
        </p>
      ) : null}
      {/* Nothing until the backend asks for a person. */}
      {humanCheck.field}
    </section>
  )
}
