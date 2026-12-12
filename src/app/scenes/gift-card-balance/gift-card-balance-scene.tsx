'use client'

import { checkGiftCardBalance } from '@paakd/actions'
import {
  Alert,
  AlertDescription,
  GiftCardBalanceCard,
  GiftCardField,
  type GiftCardBalanceModel,
} from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import { useState } from 'react'
import {
  type TurnstileApi,
  useHumanCheck,
  withHumanCheck,
} from '../human-check/human-check'
import { toBalanceCard } from './balance-card'

const FALLBACK_LOCALE = 'en-GB'

type Check =
  | { kind: 'idle' }
  | { kind: 'pending' }
  | { kind: 'not_found' }
  | { kind: 'rate_limited' }
  | { kind: 'failed' }
  /** SF 12: the backend refused the human token the form sent. */
  | { kind: 'human_check_required' }
  | { kind: 'found'; card: GiftCardBalanceModel }

export interface GiftCardBalanceSceneProps {
  lang: string
  /** The shop's Turnstile site key; `''` for a shop without one. */
  humanCheckSiteKey?: string
  /** Injected in specs; the page loads Cloudflare's script. */
  turnstile?: TurnstileApi
}

/**
 * `/gift-card-balance` (SF 3 task 11): anyone, signed in or not, types a gift
 * card's code into the design system's code field and sees what is left on it
 * on DS 6's `GiftCardBalanceCard`.
 *
 * The code is a bearer instrument. It travels in the server action's POST body
 * and nowhere else — never the URL or `searchParams` — and it is not kept: the
 * answer holds only its masked last four, and the field is emptied once the
 * card is found. Every code that names no usable card gets the field's one
 * not-found message; a refused rate limit is said apart from it, above the
 * field and without marking the field invalid, because nothing is known about
 * that code.
 */
export function GiftCardBalanceScene({
  lang,
  humanCheckSiteKey = '',
  turnstile,
}: GiftCardBalanceSceneProps) {
  const { t, lang: providerLang } = useTranslation('gift-card-balance')
  const locale = lang || providerLang || FALLBACK_LOCALE
  const [check, setCheck] = useState<Check>({ kind: 'idle' })
  // SF 12 task 3: guessing codes is the attack, so after failures the
  // backend asks for a human token (Phase 98); nothing loads until it does.
  const humanCheck = useHumanCheck({
    siteKey: humanCheckSiteKey,
    policy: 'after_failures',
    lang: locale,
    ...(turnstile ? { api: turnstile } : {}),
  })

  const submit = async (code: string) => {
    if (check.kind === 'pending') return
    // The last answer comes down first: a balance left on screen beside a
    // different code's message would read as that code's.
    setCheck({ kind: 'pending' })
    const { result } = await withHumanCheck(
      humanCheck,
      humanToken =>
        checkGiftCardBalance(humanToken ? { code, humanToken } : { code }),
      answer => answer.status === 'human_check_required'
    )
    setCheck(
      result.status === 'found'
        ? { kind: 'found', card: toBalanceCard(result, code) }
        : { kind: result.status }
    )
  }

  const notice =
    check.kind === 'rate_limited'
      ? t('rateLimited')
      : check.kind === 'failed'
        ? t('failed')
        : check.kind === 'human_check_required'
          ? t('humanCheck')
          : undefined

  return (
    <section
      data-testid="gift-card-balance-scene"
      className="flex w-full max-w-md flex-col gap-4"
    >
      <div className="flex flex-col gap-1">
        <h1 className="text-h3">{t('heading')}</h1>
        <p className="text-body-sm text-muted-foreground">{t('hint')}</p>
      </div>

      {notice ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <GiftCardField
        locale={locale}
        onApply={code => void submit(code)}
        status={
          check.kind === 'pending'
            ? 'pending'
            : check.kind === 'not_found'
              ? 'error'
              : check.kind === 'found'
                ? 'applied'
                : 'idle'
        }
        {...(check.kind === 'not_found' ? { message: t('form.notFound') } : {})}
        labels={{
          label: t('form.label'),
          placeholder: t('form.placeholder'),
          apply: t('form.submit'),
        }}
      />

      {humanCheck.field}

      {check.kind === 'pending' ? (
        <p role="status" className="text-caption text-muted-foreground">
          {t('form.busy')}
        </p>
      ) : null}

      {check.kind === 'found' ? (
        <GiftCardBalanceCard
          card={check.card}
          locale={locale}
          labels={{
            // No `{amount}`: the RPC answers no original value, so the line
            // says what the figure above it is instead of inventing one.
            originally: t('card.available'),
            validUntil: t('card.validUntil'),
            spent: t('card.spent'),
            disabled: t('card.disabled'),
          }}
        />
      ) : null}
    </section>
  )
}
