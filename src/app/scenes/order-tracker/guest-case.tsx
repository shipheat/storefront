'use client'

import {
  createGuestClaim,
  createGuestReturn,
  type CaseOrder,
  type ClaimTypeCode,
  type ReturnView,
} from '@paakd/actions'
import {
  ClaimForm,
  ProblemChooser,
  ReturnRequestFlow,
  type ClaimRequest,
  type ReturnRequest,
} from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import { useState } from 'react'
import {
  type TurnstileApi,
  useHumanCheck,
  withHumanCheck,
} from '../human-check/human-check'
import { problemChooserLabels } from '../account/case-labels'
import { toReturnableLines } from '../account/entities/exchange-claim'
import {
  returnReasonOptions,
  toCreateReturnInput,
} from '../account/entities/returns'
import {
  presetClaimType,
  problemOptions,
  toProblemChoices,
} from '../account/problem-chooser'
import { GuestCaseStatus } from './guest-case-status'
import { addressWatching, type WatchedCase } from './watched-case'

const FALLBACK_LOCALE = 'en-GB'

/** Everything is eligible until the server says otherwise: a guest has no
 * eligibility read (Phase 111 D4), and a refused create names its reason. */
const UNREAD = { eligible: true } as const

type Step =
  | { kind: 'choose' }
  | { kind: 'return' }
  | { kind: 'claim'; claimType?: ClaimTypeCode }
  | { kind: 'returned'; opened: ReturnView }
  | { kind: 'claimed'; id: string }

/**
 * SF 21 (W19): the page's address names the case just opened, with the kind's
 * prefix whichever way the create spelled the id (`./watched-case`). A guest
 * no longer needs it to come back — looking the order up again names the case
 * (bug register B313) — but an address they kept still opens it first. The
 * address is the browser's to refuse; the case is on screen either way.
 */
function nameInAddress(watched: WatchedCase) {
  try {
    window.history.replaceState(
      window.history.state,
      '',
      addressWatching(window.location.href, watched)
    )
  } catch {
    // Nothing to do: the reference is still shown.
  }
}

export interface GuestCaseProps {
  lang: string
  /** What the guest proved the order with. */
  proof: { orderNumber: string; email: string }
  order: CaseOrder
  /** The shop's Turnstile site key; without one no widget is ever shown. */
  humanCheckSiteKey?: string
  /** Injected in specs; the page loads Cloudflare's script. */
  turnstile?: TurnstileApi
}

/**
 * A guest's "Problem with this order?" on `/track-order` (SF 8 task 6): the
 * same chooser as the account, limited to what the guest contract offers — a
 * return or a claim, no exchange — and the two forms, in place. Nothing is
 * read; the create is the one request, with the number and email as proof.
 *
 * A return is drop-off or home pickup here, and a claim carries no files:
 * returning in store needs the stores list and evidence needs a session's
 * uploader (DEVIATIONS D5).
 *
 * Both creates are counted toward the backend's human check (SF 8 task 9), so
 * the form carries the token and, when the backend asks for one, challenges
 * and sends the same request again — the order lookup's pattern.
 *
 * SF 21 (W19): once opened, the case is shown as it stands — its status, what
 * to do next, the label and the code — and the page's address names it, so
 * the guest can come back to it; before, the id was all they were given.
 */
export function GuestCase({
  lang,
  proof,
  order,
  humanCheckSiteKey = '',
  turnstile,
}: GuestCaseProps) {
  const { t, lang: providerLang } = useTranslation('returns')
  const locale = lang || providerLang || FALLBACK_LOCALE
  const chooserWords = problemChooserLabels(t)
  const [step, setStep] = useState<Step>({ kind: 'choose' })
  const [key] = useState(() => window.crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  // SF 8 task 9: `CreateGuestReturn` and `CreateGuestClaim` are
  // `HumanCheckAfterFailures`, so nothing loads until the backend asks.
  const humanCheck = useHumanCheck({
    siteKey: humanCheckSiteKey,
    policy: 'after_failures',
    lang: locale,
    ...(turnstile ? { api: turnstile } : {}),
  })

  const refusal = (failed: {
    reason: string
    ineligible?: string
    humanCheckRequired?: true
  }) => {
    if (failed.humanCheckRequired) return t('guest.humanCheckRefused')
    return failed.ineligible
      ? t(`return.ineligible.${failed.ineligible}`)
      : failed.reason
  }

  const askedForHuman = (answer: {
    status: string
    humanCheckRequired?: true
  }) => answer.status === 'failed' && answer.humanCheckRequired === true

  const choose = (href: string) => {
    setError(undefined)
    const [path, query] = href.split('?')
    if (path?.endsWith('/claim')) {
      const type = presetClaimType(new URLSearchParams(query).get('type') ?? '')
      setStep({ kind: 'claim', ...(type ? { claimType: type } : {}) })
    } else {
      setStep({ kind: 'return' })
    }
  }

  const sendReturn = async (request: ReturnRequest) => {
    const { returnMethod } = request
    // A guest cannot return in store (D5); narrowed here, because the send
    // below happens inside a callback where the narrowing would be lost.
    if (returnMethod === 'return_in_store') return
    setBusy(true)
    setError(undefined)
    const input = toCreateReturnInput(order, request, key)
    const { result: created } = await withHumanCheck(
      humanCheck,
      humanToken =>
        createGuestReturn({
          ...proof,
          items: input.items,
          reason: input.reason,
          ...(input.note ? { note: input.note } : {}),
          method: returnMethod,
          idempotencyKey: key,
          ...(humanToken ? { humanToken } : {}),
        }),
      askedForHuman
    )
    setBusy(false)
    if (created.status === 'failed') {
      setError(refusal(created))
      return
    }
    nameInAddress({ kind: 'return', id: created.value.id })
    setStep({ kind: 'returned', opened: created.value })
  }

  const sendClaim = async (request: ClaimRequest) => {
    setBusy(true)
    setError(undefined)
    const { result: created } = await withHumanCheck(
      humanCheck,
      humanToken =>
        createGuestClaim({
          ...proof,
          claimType: request.claimType as ClaimTypeCode,
          ...(request.note ? { note: request.note } : {}),
          ...(request.affectedLineItemId
            ? { affectedLineItemId: request.affectedLineItemId }
            : {}),
          quantity: request.quantity,
          idempotencyKey: key,
          ...(humanToken ? { humanToken } : {}),
        }),
      askedForHuman
    )
    setBusy(false)
    if (created.status === 'failed') {
      setError(refusal(created))
      return
    }
    nameInAddress({ kind: 'claim', id: created.value.id })
    setStep({ kind: 'claimed', id: created.value.id })
  }

  return (
    <section data-testid="guest-case" className="flex flex-col gap-4">
      {step.kind === 'choose' ? (
        <ProblemChooser
          options={toProblemChoices(
            problemOptions(
              '',
              { return: UNREAD, claim: UNREAD, exchange: UNREAD },
              ['return', 'claim']
            ),
            chooserWords
          )}
          labels={chooserWords.chooser}
          onChoose={(_id, href) => choose(href)}
        />
      ) : null}

      {step.kind === 'return' ? (
        <ReturnRequestFlow
          lines={toReturnableLines(order)}
          reasons={returnReasonOptions(t)}
          locale={locale}
          busy={busy}
          onSubmit={request => void sendReturn(request)}
          labels={{
            heading: t('return.heading'),
            chooseItems: t('return.chooseItems'),
            reason: t('return.reason'),
            reasonPlaceholder: t('return.reasonPlaceholder'),
            note: t('return.note'),
            method: t('return.method'),
            dropOff: t('return.methods.dropOff'),
            dropOffHint: t('return.methods.dropOffHint'),
            homePickup: t('return.methods.homePickup'),
            homePickupHint: t('return.methods.homePickupHint'),
            submit: t('return.submit'),
            busy: t('return.busy'),
            noItems: t('return.noItems'),
            noReason: t('return.noReason'),
            noNote: t('return.noNote'),
          }}
        />
      ) : null}

      {step.kind === 'claim' ? (
        <ClaimForm
          lines={toReturnableLines(order)}
          locale={locale}
          busy={busy}
          {...(step.claimType ? { defaultType: step.claimType } : {})}
          onSubmit={request => void sendClaim(request)}
          labels={{
            heading: t('claim.heading'),
            type: t('claim.type'),
            notReceived: t('claim.types.notReceived'),
            notReceivedHint: t('claim.types.notReceivedHint'),
            defective: t('claim.types.defective'),
            defectiveHint: t('claim.types.defectiveHint'),
            wrongItem: t('claim.types.wrongItem'),
            wrongItemHint: t('claim.types.wrongItemHint'),
            line: t('claim.line'),
            quantity: t('claim.quantity'),
            note: t('claim.note'),
            submit: t('claim.submit'),
            busy: t('claim.busy'),
            noNote: t('claim.noNote'),
            noLine: t('claim.noLine'),
          }}
        />
      ) : null}

      {step.kind === 'returned' ? (
        <div data-testid="guest-return-done" className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h3 className="text-h4">{t('guest.returnDone')}</h3>
            <p className="text-body-sm">
              {t('guest.reference').replaceAll('{id}', step.opened.id)}
            </p>
            <p
              className="text-body-sm text-muted-foreground"
              data-testid="guest-find-again"
            >
              {t('guest.findAgain')}
            </p>
          </div>
          {/* What to do next, the label and the code: the return's own. */}
          <GuestCaseStatus
            lang={locale}
            proof={proof}
            order={order}
            watched={{ kind: 'return', id: step.opened.id }}
            opened={step.opened}
            humanCheckSiteKey={humanCheckSiteKey}
            {...(turnstile ? { turnstile } : {})}
          />
        </div>
      ) : null}

      {step.kind === 'claimed' ? (
        <div data-testid="guest-claim-done" className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h3 className="text-h4">{t('guest.claimDone')}</h3>
            <p className="text-body-sm">
              {t('guest.reference').replaceAll('{id}', step.id)}
            </p>
            <p
              className="text-body-sm text-muted-foreground"
              data-testid="guest-find-again"
            >
              {t('guest.findAgain')}
            </p>
          </div>
          <GuestCaseStatus
            lang={locale}
            proof={proof}
            order={order}
            watched={{ kind: 'claim', id: step.id }}
            humanCheckSiteKey={humanCheckSiteKey}
            {...(turnstile ? { turnstile } : {})}
          />
        </div>
      ) : null}

      {/* Nothing until the backend asks; then the widget, above the refusal. */}
      {humanCheck.field}

      {error ? (
        <p
          role="alert"
          data-testid="guest-case-error"
          className="text-body-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
    </section>
  )
}
