'use client'

import {
  disableMyEmailCode,
  enableMyEmailCode,
  getMyEmailCodeStatus,
  requestMyEmailCodeEnrollment,
  type CustomerSignInActionResult,
  type EmailCodeChallenge,
} from '@paakd/actions'
import { EmailCodeSettings } from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { useEffect, useRef, useState } from 'react'
import { useHumanCheck, withHumanCheck } from '../../human-check/human-check'

const reasons = new Set([
  'invalid-code',
  'last-method',
  'signed-out',
  'read-only',
  'rate-limited',
  'human-check',
  'unavailable',
])

/** Mounted per account email: challenges and typed codes never survive an identity change. */
export function AccountEmailCodeSettings({
  enabled: initialEnabled,
  lang,
  humanCheckSiteKey = '',
}: {
  enabled?: boolean
  lang: string
  humanCheckSiteKey?: string
}) {
  const { t } = createTranslation('security')
  const [enabled, setEnabled] = useState(initialEnabled)
  const [challenge, setChallenge] = useState<EmailCodeChallenge>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const active = useRef(true)
  const inFlight = useRef(false)
  const human = useHumanCheck({
    siteKey: humanCheckSiteKey,
    policy: 'after_failures',
    lang,
  })
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])

  function showError(reason: string) {
    setError(
      t(`emailCode.errors.${reasons.has(reason) ? reason : 'unavailable'}`)
    )
  }

  async function refresh() {
    const result = await getMyEmailCodeStatus()
    if (!active.current) return
    if (result.status === 'success') setEnabled(result.value.enabled)
    else {
      setEnabled(undefined)
      showError(result.reason)
    }
  }

  async function perform(work: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    setError(undefined)
    try {
      await work()
    } catch {
      if (active.current) showError('unavailable')
    } finally {
      inFlight.current = false
      if (active.current) setPending(false)
    }
  }

  async function protectedCall<T>(
    call: (token?: string) => Promise<CustomerSignInActionResult<T>>
  ) {
    const { result } = await withHumanCheck(
      human,
      call,
      result => result.status === 'failed' && result.humanCheck === true
    )
    return result
  }

  return (
    <EmailCodeSettings
      enabled={enabled}
      pending={pending}
      challenge={challenge}
      error={error}
      beforeSubmit={human.field}
      onRetry={() => {
        void perform(refresh)
      }}
      onCancel={() => {
        setChallenge(undefined)
        setError(undefined)
      }}
      onRequest={() => {
        void perform(async () => {
          // A resend can invalidate the previous challenge even if delivery fails.
          setChallenge(undefined)
          const result = await protectedCall(requestMyEmailCodeEnrollment)
          if (!active.current) return
          if (result.status === 'success') setChallenge(result.value)
          else showError(result.reason)
        })
      }}
      onVerify={code => {
        void perform(async () => {
          if (!challenge) return
          const result = await protectedCall(token =>
            enableMyEmailCode({ ref: challenge.ref, code }, token)
          )
          if (!active.current) return
          if (result.status === 'failed') showError(result.reason)
          else {
            setChallenge(undefined)
            setEnabled(undefined)
            await refresh()
          }
        })
      }}
      onDisable={() => {
        void perform(async () => {
          const result = await disableMyEmailCode()
          if (!active.current) return
          if (result.status === 'failed') showError(result.reason)
          else {
            setEnabled(undefined)
            await refresh()
          }
        })
      }}
      labels={{
        heading: t('emailCode.heading'),
        hint: t('emailCode.hint'),
        enabled: t('emailCode.enabled'),
        disabled: t('emailCode.disabled'),
        unavailable: t('emailCode.unavailable'),
        request: t('emailCode.request'),
        sent: t('emailCode.sent'),
        code: t('emailCode.code'),
        verify: t('emailCode.verify'),
        resend: t('emailCode.resend'),
        cancel: t('emailCode.cancel'),
        disable: t('emailCode.disable'),
        retry: t('emailCode.retry'),
        loading: t('emailCode.loading'),
      }}
    />
  )
}
