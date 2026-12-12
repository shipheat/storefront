'use client'

import { loginWithReturnPath } from '@app/scenes/account/return-path'
import {
  resolveDownload,
  type ResolveDownloadProof,
  type ResolveDownloadResult,
} from '@paakd/actions'
import { Alert, AlertDescription, Button, Input, Label } from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { useId, useRef, useState, type FormEvent } from 'react'
import {
  type TurnstileApi,
  useHumanCheck,
  withHumanCheck,
} from '../human-check/human-check'

type Refusal = Extract<ResolveDownloadResult, { ok: false }>

type Outcome =
  | { kind: 'ready'; problem?: string; signIn?: boolean }
  | { kind: 'sent' }
  | { kind: 'refused'; problem: string }

/** `ResolveDownloadRequest.email`'s `max_len`. */
const EMAIL_MAX_LENGTH = 320

/** Enough to catch a slip of the keyboard; the order's address is the test. */
const looksLikeAnAddress = (value: string) => /^[^\s@]+@[^\s@]+$/.test(value)

/** The words for a used-up link: it says why, when the backend did. */
const usedUp = (refusal: Refusal): string =>
  refusal.reason === 'unusable'
    ? `download.${refusal.why ?? 'unusable'}`
    : `download.${refusal.reason}`

/**
 * download-link-scene.tsx — SF 18 task 6 (W5). Where the link in the
 * digital-delivery mail lands, `/[lang]/downloads/<token>`, signed in or not.
 *
 * Every resolution counts against the purchase's download limit, so opening
 * the page spends nothing — a mail gateway that fetches the link to scan it
 * would use one up. The holder presses Download and the browser goes to the
 * short-lived file URL the backend minted.
 *
 * B300: a guest's purchase belongs to an address, not an account, and the
 * token alone is not enough (a forwarded mail would hand the file on). So a
 * signed-out holder gives the address the order was placed with; it travels
 * in the server action's POST body and never in a URL. A wrong address reads
 * exactly as a wrong token — nothing says which part was wrong, or whether an
 * order exists — and the form stays, with a sign-in for a purchase made with
 * an account. A signed-in holder presses Download and nothing else; only if
 * the link is not their account's is the address asked, for a purchase they
 * made signed out.
 *
 * Guessing an address is the attack, so after failed tries the backend wants
 * a human token (Phase 98's `after_failures`): the check is shown then, as on
 * `/track-order`, and the press is tried once more with its token. A failed
 * call can be pressed again; a used-up link cannot.
 */
export function DownloadLinkScene({
  lang,
  token,
  signedIn,
  humanCheckSiteKey = '',
  turnstile,
  navigate = url => window.location.assign(url),
}: {
  lang: string
  token: string
  signedIn: boolean
  /** The shop's Turnstile site key; `''` for a shop without one. */
  humanCheckSiteKey?: string
  /** Injected in specs; the page loads Cloudflare's script. */
  turnstile?: TurnstileApi
  /** Where a resolved link sends the browser; a spec watches it. */
  navigate?: (_href: string) => void
}) {
  const { t } = createTranslation('mail-links')
  const ids = { email: useId(), emailProblem: useId() }
  const inFlight = useRef(false)
  const addressField = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [askAddress, setAskAddress] = useState(!signedIn)
  const [email, setEmail] = useState('')
  const [emailProblem, setEmailProblem] = useState<string>()
  const [outcome, setOutcome] = useState<Outcome>(
    token.trim()
      ? { kind: 'ready' }
      : { kind: 'refused', problem: 'download.not_found' }
  )
  const humanCheck = useHumanCheck({
    siteKey: humanCheckSiteKey,
    policy: 'after_failures',
    lang,
    ...(turnstile ? { api: turnstile } : {}),
  })

  const settle = (result: ResolveDownloadResult, sentAddress: boolean) => {
    if (result.ok) {
      setOutcome({ kind: 'sent' })
      navigate(result.url)
    } else if (result.reason === 'not_found') {
      if (!sentAddress) {
        // Not this account's: perhaps a purchase made signed out.
        setAskAddress(true)
        setOutcome({ kind: 'ready', problem: 'download.notInAccount' })
      } else {
        setOutcome({
          kind: 'ready',
          problem: 'download.notMatched',
          signIn: !signedIn,
        })
      }
    } else if (result.reason === 'human_check_required') {
      setOutcome({ kind: 'ready', problem: 'download.humanCheck' })
    } else if (result.reason === 'failed') {
      setOutcome({ kind: 'ready', problem: 'download.failed' })
    } else {
      setOutcome({ kind: 'refused', problem: usedUp(result) })
    }
  }

  const download = async (event: FormEvent) => {
    event.preventDefault()
    if (inFlight.current) return
    const address = askAddress ? email.trim() : ''
    if (askAddress) {
      const problem = !address
        ? 'download.emailRequired'
        : !looksLikeAnAddress(address) || address.length > EMAIL_MAX_LENGTH
          ? 'download.emailInvalid'
          : undefined
      setEmailProblem(problem)
      if (problem) {
        // Back to the field, where its message is read out with it.
        addressField.current?.focus()
        return
      }
    }
    inFlight.current = true
    setBusy(true)
    try {
      const { result } = await withHumanCheck(
        humanCheck,
        humanToken => {
          const proof: ResolveDownloadProof = {
            ...(address ? { email: address } : {}),
            ...(humanToken ? { humanToken } : {}),
          }
          return resolveDownload(token, proof)
        },
        answer => !answer.ok && answer.reason === 'human_check_required'
      )
      settle(result, Boolean(address))
    } catch {
      setOutcome({ kind: 'ready', problem: 'download.failed' })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const here = `/${lang}/downloads/${encodeURIComponent(token)}`
  const problem = outcome.kind === 'sent' ? undefined : outcome.problem

  return (
    <section
      className="mx-auto flex w-full max-w-md flex-col gap-4 py-8"
      data-testid="download-link"
    >
      <h1 className="text-h3">{t('download.heading')}</h1>

      {outcome.kind === 'sent' ? (
        <p role="status" className="text-body">
          {t('download.started')}
        </p>
      ) : null}

      {problem ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t(problem)}</AlertDescription>
        </Alert>
      ) : null}

      {outcome.kind === 'ready' && outcome.signIn ? (
        <a className="text-sm underline" href={loginWithReturnPath(lang, here)}>
          {t('download.signIn')}
        </a>
      ) : null}

      {outcome.kind === 'ready' ? (
        <form
          method="post"
          noValidate
          onSubmit={event => void download(event)}
          className="flex flex-col gap-4"
        >
          <p className="text-body-sm text-muted-foreground">
            {t(askAddress ? 'download.hintGuest' : 'download.hint')}
          </p>
          {askAddress ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor={ids.email}>{t('download.email')}</Label>
              <Input
                ref={addressField}
                id={ids.email}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                spellCheck={false}
                maxLength={EMAIL_MAX_LENGTH}
                value={email}
                aria-invalid={emailProblem ? true : undefined}
                aria-describedby={emailProblem ? ids.emailProblem : undefined}
                onChange={event => setEmail(event.target.value)}
              />
              {emailProblem ? (
                <p
                  id={ids.emailProblem}
                  className="text-body-sm text-destructive"
                >
                  {t(emailProblem)}
                </p>
              ) : null}
            </div>
          ) : null}
          {humanCheck.field}
          <Button type="submit" className="self-start" disabled={busy}>
            {t('download.submit')}
          </Button>
        </form>
      ) : null}
    </section>
  )
}
