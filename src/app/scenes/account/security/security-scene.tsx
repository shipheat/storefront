'use client'

import {
  beginPasskeyEnrolment,
  changePassword,
  finishPasskeyEnrolment,
  removeMyPasskey,
  renameMyPasskey,
  requestEmailChangeCode,
  requestEmailChange,
  revokeAllSessions,
  revokeMySession,
  startSocialSignIn,
  unlinkMySocialIdentity,
  type AccountFailureKind,
  type MySocialIdentity,
  type MyPasskey,
  type MySession,
  type MySupportView,
  type PasskeyFailureKind,
  type SocialProviderId,
} from '@paakd/actions'
import {
  ChangeEmailForm,
  PasskeyList,
  SecuritySettings,
  SessionList,
  SignInMethodsList,
  Timeline,
  type ChangeEmailValues,
  type ChangePasswordValues,
  type PendingEmailChange,
} from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { useRef, useState, useSyncExternalStore } from 'react'
import { AccountEmailCodeSettings } from './email-code-settings'
import {
  createPasskeyCredential,
  PasskeyCancelled,
  passkeysSupported,
} from '../../auth/passkey/webauthn'

/**
 * The browser leaves the page with a full load, not a client navigation: the
 * cookie is gone after these two actions, and a load is what drops every SF 4
 * slice that still holds the customer (`@paakd/store` is per page load).
 */
export type LeavePage = (_href: string) => void

const leaveByLoad: LeavePage = href => window.location.assign(href)

/** Brand names: shown as the provider writes them, in every locale. */
const providerLabels: Record<string, string> = {
  google: 'Google',
  facebook: 'Facebook',
}
const providerLabel = (id: string) => providerLabels[id] ?? id

const SUPPORT_VIEW_STATUSES = ['pending', 'active', 'ended', 'expired']

/** A support view's status in words; one the page does not know, as sent. */
function supportViewStatus(t: (_key: string) => string, status: string) {
  return SUPPORT_VIEW_STATUSES.includes(status)
    ? t(`supportViews.status.${status}`)
    : status
}

/** Browser support does not change while the page is open. */
const noSubscription = () => () => {}

/**
 * security-scene.tsx — `/account/security` (SF Phase 3, task 5): change the
 * password and sign out everywhere, on DS 6's `SecuritySettings`, each over
 * one server action. Deleting the account moved to the privacy page
 * (`/account/preferences`, SF 11 task 5).
 *
 * SF 12 task 4 (Phase 101): change the sign-in address — the new address
 * confirms by mail, the old one can cancel, and nothing changes until then —
 * and see every signed-in session and end any but this one. SF 12 task 6
 * (Phase 99): add, rename and remove passkeys. The sessions and passkeys are
 * read by the page, on the server; `undefined` means that read failed.
 * SF 19 task 3 (Phase 105): the times staff viewed the account, on DS
 * `Timeline` — when and how it ended; the RPC names nobody and gives no reason.
 */
export function SecurityScene({
  lang,
  email,
  hasPassword = true,
  emailCodeEnabled,
  humanCheckSiteKey,
  sessions: initialSessions,
  passkeys: initialPasskeys,
  supportViews,
  supportView = false,
  identities: initialIdentities,
  linkable = [],
  leave = leaveByLoad,
}: {
  lang: string
  email: string
  hasPassword?: boolean
  emailCodeEnabled?: boolean
  humanCheckSiteKey?: string
  sessions?: MySession[]
  passkeys?: MyPasskey[]
  /** SF 19 task 3: `undefined` when the read failed. */
  supportViews?: MySupportView[]
  /**
   * SF 12 task 7: a support view (Phase 105) may not change how the customer
   * signs in. The backend refuses it; the page says why instead of offering.
   */
  supportView?: boolean
  /**
   * SF 12 task 5 (Phase 102): the providers linked to the account;
   * `undefined` when the read failed or the shop offers none.
   */
  identities?: MySocialIdentity[]
  /** The providers this shop offers (`ListSocialSignInProviders`). */
  linkable?: readonly SocialProviderId[]
  leave?: LeavePage
}) {
  const { t } = createTranslation('security')
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)
  const [passwordChanged, setPasswordChanged] = useState(false)
  const [passwordError, setPasswordError] = useState<string | undefined>()
  const [sessionsError, setSessionsError] = useState<string | undefined>()
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailError, setEmailError] = useState<string | undefined>()
  const [emailCodeRef, setEmailCodeRef] = useState<string>()
  const [pendingEmail, setPendingEmail] = useState<PendingEmailChange>()
  const [sessions, setSessions] = useState(initialSessions)
  const [revokingId, setRevokingId] = useState<string>()
  const [sessionError, setSessionError] = useState<string | undefined>()
  const [passkeys, setPasskeys] = useState(initialPasskeys)
  const [passkeyError, setPasskeyError] = useState<string | undefined>()
  const canUsePasskey = useSyncExternalStore(
    noSubscription,
    passkeysSupported,
    () => false
  )

  const errorText = (kind: AccountFailureKind) => t(`errors.${kind}`)

  const onChangePassword = (values: ChangePasswordValues) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setPasswordChanged(false)
    setPasswordError(undefined)

    void changePassword(values)
      .then(result => {
        if (result.status === 'success') {
          setPasswordChanged(true)
          return
        }
        setPasswordError(errorText(result.kind))
      })
      .catch(() => setPasswordError(errorText('unavailable')))
      .finally(() => {
        inFlight.current = false
        setBusy(false)
      })
  }

  const onRevokeSessions = () => {
    if (inFlight.current) return
    inFlight.current = true
    setSessionsError(undefined)

    void revokeAllSessions()
      .then(result => {
        if (result.status === 'success') {
          leave(`/${lang}/sign-in?notice=signed-out-everywhere`)
          return
        }
        setSessionsError(errorText(result.kind))
      })
      .catch(() => setSessionsError(errorText('unavailable')))
      .finally(() => {
        inFlight.current = false
      })
  }

  const onChangeEmail = (values: ChangeEmailValues) => {
    if (inFlight.current) return
    if ('code' in values && !emailCodeRef) {
      setEmailError(t('email.invalidCode'))
      return
    }
    inFlight.current = true
    setEmailBusy(true)
    setEmailError(undefined)

    const newEmail = values.newEmail.trim()
    const input =
      'password' in values
        ? { newEmail, currentPassword: values.password }
        : { newEmail, codeRef: emailCodeRef!, code: values.code }
    void requestEmailChange(input)
      .then(result => {
        if (result.status === 'success') {
          setPendingEmail({ newEmail, requestedAt: new Date().toISOString() })
          return
        }
        setEmailError(errorText(result.kind))
      })
      .catch(() => setEmailError(errorText('unavailable')))
      .finally(() => {
        inFlight.current = false
        setEmailBusy(false)
      })
  }

  const onRequestEmailChangeCode = () => {
    if (inFlight.current) return
    inFlight.current = true
    setEmailBusy(true)
    setEmailError(undefined)
    void requestEmailChangeCode()
      .then(result => {
        if (result.status === 'success') {
          setEmailCodeRef(result.value.ref)
          return
        }
        setEmailError(errorText(result.kind))
      })
      .catch(() => setEmailError(errorText('unavailable')))
      .finally(() => {
        inFlight.current = false
        setEmailBusy(false)
      })
  }

  const onRevokeSession = (id: string) => {
    if (inFlight.current) return
    inFlight.current = true
    setRevokingId(id)
    setSessionError(undefined)

    void revokeMySession(id)
      .then(result => {
        if (result.status === 'success') {
          setSessions(current => current?.filter(session => session.id !== id))
          return
        }
        setSessionError(errorText(result.kind))
      })
      .catch(() => setSessionError(errorText('unavailable')))
      .finally(() => {
        inFlight.current = false
        setRevokingId(undefined)
      })
  }

  const passkeyErrorText = (kind: PasskeyFailureKind) =>
    t(`passkeys.errors.${kind}`)

  /** One passkey write at a time; its failure is said under the list. */
  const passkeyWrite = (
    work: () => Promise<PasskeyFailureKind | undefined>
  ) => {
    if (inFlight.current) return
    inFlight.current = true
    setPasskeyError(undefined)
    void work()
      .then(kind => {
        if (kind) setPasskeyError(passkeyErrorText(kind))
      })
      .catch(() => setPasskeyError(passkeyErrorText('unavailable')))
      .finally(() => {
        inFlight.current = false
      })
  }

  const onAddPasskey = () =>
    passkeyWrite(async () => {
      const begun = await beginPasskeyEnrolment()
      if (begun.status !== 'success') return begun.kind
      let credentialJson: string
      try {
        credentialJson = await createPasskeyCredential(begun.value.optionsJson)
      } catch (error) {
        // Closing the browser's prompt is a choice, not a failure.
        return error instanceof PasskeyCancelled ? undefined : 'refused'
      }
      const made = await finishPasskeyEnrolment({
        challengeId: begun.value.challengeId,
        credentialJson,
      })
      if (made.status !== 'success') return made.kind
      setPasskeys(current => [...(current ?? []), made.value])
      return undefined
    })

  const onRenamePasskey = (id: string, label: string) =>
    passkeyWrite(async () => {
      const renamed = await renameMyPasskey(id, label)
      if (renamed.status !== 'success') return renamed.kind
      setPasskeys(current =>
        current?.map(passkey =>
          passkey.id === id ? { ...passkey, label: label.trim() } : passkey
        )
      )
      return undefined
    })

  // SF 12 task 5: connecting runs the provider's own sign-in and comes back
  // here; unlinking the last way in is the server's to refuse (D14).
  const [identities, setIdentities] = useState(initialIdentities)
  const [linking, setLinking] = useState(false)
  const [identityError, setIdentityError] = useState<string | undefined>()

  const onLinkProvider = (provider: string) => {
    if (linking) return
    setLinking(true)
    setIdentityError(undefined)
    void startSocialSignIn({
      provider,
      returnTo: `/${lang}/account/security`,
      link: true,
    })
      .then(answer => {
        if (answer.status === 'success') {
          leave(answer.value.url)
          return
        }
        setLinking(false)
        setIdentityError(t(`signInMethods.errors.${answer.kind}`))
      })
      .catch(() => {
        setLinking(false)
        setIdentityError(t('signInMethods.errors.unavailable'))
      })
  }

  const onUnlinkProvider = (identityId: string) => {
    setIdentityError(undefined)
    void unlinkMySocialIdentity(identityId)
      .then(answer => {
        if (answer.status === 'success') {
          setIdentities(kept => kept?.filter(one => one.id !== identityId))
          return
        }
        setIdentityError(t(`signInMethods.errors.${answer.kind}`))
      })
      .catch(() => setIdentityError(t('signInMethods.errors.unavailable')))
  }

  const onRemovePasskey = (id: string) =>
    passkeyWrite(async () => {
      const removed = await removeMyPasskey(id)
      if (removed.status !== 'success') return removed.kind
      setPasskeys(current => current?.filter(passkey => passkey.id !== id))
      return undefined
    })

  return (
    <section className="flex flex-col gap-10" data-testid="security-scene">
      {/* SF 16 task 9: the account shell draws the page's h1. */}
      <h2 className="text-h4">{t('heading')}</h2>

      {supportView ? (
        <p role="note" className="max-w-md text-body-sm text-muted-foreground">
          {t('supportView.refused')}
        </p>
      ) : null}

      {supportView ? null : (
        <SecuritySettings
          onChangePassword={onChangePassword}
          onRevokeSessions={onRevokeSessions}
          passwordChanged={passwordChanged}
          busy={busy}
          {...(passwordError ? { passwordError } : {})}
          labels={{
            heading: t('password.heading'),
            currentPassword: t('password.current'),
            newPassword: t('password.new'),
            confirm: t('password.confirm'),
            submit: t('password.submit'),
            busy: t('password.busy'),
            changed: t('password.changed'),
            sessionsHeading: t('sessions.heading'),
            sessionsHint: t('sessions.hint'),
            revoke: t('sessions.revoke'),
            revokeTitle: t('sessions.revokeTitle'),
            revokeDescription: t('sessions.revokeDescription'),
            revokeKeep: t('sessions.keep'),
            required: t('password.required'),
            shortPassword: t('password.short'),
            mismatch: t('password.mismatch'),
          }}
        />
      )}
      {supportView ? null : (
        <AccountEmailCodeSettings
          key={email}
          lang={lang}
          enabled={emailCodeEnabled}
          humanCheckSiteKey={humanCheckSiteKey}
        />
      )}
      {sessionsError ? (
        <p role="alert" className="text-body-sm text-destructive">
          {sessionsError}
        </p>
      ) : null}

      {supportView ? null : (
        <ChangeEmailForm
          className="max-w-md"
          currentEmail={email}
          proof={hasPassword ? 'password' : 'code'}
          locale={lang}
          onSubmit={onChangeEmail}
          {...(hasPassword ? {} : { onRequestCode: onRequestEmailChangeCode })}
          busy={emailBusy}
          {...(pendingEmail ? { pending: pendingEmail } : {})}
          {...(emailError ? { error: emailError } : {})}
          labels={{
            heading: t('email.heading'),
            current: t('email.current'),
            newEmail: t('email.newEmail'),
            password: t('email.password'),
            code: t('email.code'),
            requestCode: t('email.requestCode'),
            submit: t('email.submit'),
            busy: t('email.busy'),
            hint: t('email.hint'),
            pending: t('email.pending'),
            required: t('password.required'),
            invalidEmail: t('email.invalidEmail'),
            sameEmail: t('errors.same-email'),
            invalidCode: t('email.invalidCode'),
          }}
        />
      )}

      {sessions ? (
        <SessionList
          className="max-w-md"
          sessions={sessions}
          locale={lang}
          {...(supportView ? {} : { onRevoke: onRevokeSession })}
          {...(revokingId ? { revokingId } : {})}
          labels={{
            heading: t('sessions.list.heading'),
            thisDevice: t('sessions.list.thisDevice'),
            lastUsed: t('sessions.list.lastUsed'),
            signedIn: t('sessions.list.signedIn'),
            revoke: t('sessions.list.revoke'),
            revokeTitle: t('sessions.list.revokeTitle'),
            revokeDescription: t('sessions.list.revokeDescription'),
            revokeConfirm: t('sessions.list.confirm'),
            keep: t('sessions.keep'),
            onlyThis: t('sessions.list.onlyThis'),
          }}
        />
      ) : (
        <p className="text-body-sm text-muted-foreground">
          {t('sessions.list.unavailable')}
        </p>
      )}
      {sessionError ? (
        <p role="alert" className="text-body-sm text-destructive">
          {sessionError}
        </p>
      ) : null}

      <section
        className="flex max-w-md flex-col gap-4"
        data-testid="support-views"
        aria-labelledby="support-views-heading"
      >
        <h3 id="support-views-heading" className="text-h5">
          {t('supportViews.heading')}
        </h3>
        {supportViews === undefined ? (
          <p className="text-body-sm text-muted-foreground">
            {t('supportViews.unavailable')}
          </p>
        ) : supportViews.length === 0 ? (
          <p className="text-body-sm text-muted-foreground">
            {t('supportViews.empty')}
          </p>
        ) : (
          <Timeline
            locale={lang}
            // Timeline reads oldest first; the RPC answers newest first.
            entries={supportViews
              .filter(view => view.at)
              .slice()
              .reverse()
              .map(view => ({
                at: view.at,
                label: t('supportViews.viewed'),
                detail: supportViewStatus(t, view.status),
              }))}
          />
        )}
      </section>

      {passkeys ? (
        <PasskeyList
          className="max-w-md"
          passkeys={passkeys}
          locale={lang}
          {...(canUsePasskey && !supportView ? { onAdd: onAddPasskey } : {})}
          {...(supportView
            ? {}
            : { onRename: onRenamePasskey, onRemove: onRemovePasskey })}
          labels={{
            heading: t('passkeys.heading'),
            empty: t('passkeys.empty'),
            add: t('passkeys.add'),
            added: t('passkeys.added'),
            lastUsed: t('passkeys.lastUsed'),
            neverUsed: t('passkeys.neverUsed'),
            renameAction: t('passkeys.renameAction'),
            rename: t('passkeys.rename'),
            name: t('passkeys.name'),
            save: t('passkeys.save'),
            cancel: t('passkeys.cancel'),
            remove: t('passkeys.remove'),
            removeTitle: t('passkeys.removeTitle'),
            removeDescription: t('passkeys.removeDescription'),
            removeConfirm: t('passkeys.removeConfirm'),
            keep: t('passkeys.keep'),
            lastMethod: t('passkeys.errors.last-method'),
          }}
        />
      ) : (
        <p className="text-body-sm text-muted-foreground">
          {t('passkeys.unavailable')}
        </p>
      )}
      {passkeyError ? (
        <p role="alert" className="text-body-sm text-destructive">
          {passkeyError}
        </p>
      ) : null}

      {identities && (identities.length > 0 || linkable.length > 0) ? (
        <SignInMethodsList
          methods={identities.map(identity => ({
            id: identity.id,
            kind: 'provider' as const,
            label: providerLabel(identity.provider),
            detail: identity.email,
            providerId: identity.provider,
          }))}
          linkable={linkable.map(id => ({ id, label: providerLabel(id) }))}
          // The page cannot see a password (D10), so one linked provider is
          // not proof of the last way in; the server refuses the real one.
          guardLastMethod={false}
          {...(supportView
            ? {}
            : {
                onLink: onLinkProvider,
                onRemove: (method: { id: string }) =>
                  onUnlinkProvider(method.id),
              })}
          labels={{
            heading: t('signInMethods.heading'),
            unlinkAction: t('signInMethods.unlinkAction'),
            removeAction: t('signInMethods.unlinkAction'),
            unlink: t('signInMethods.unlink'),
            remove: t('signInMethods.unlink'),
            removeTitle: t('signInMethods.unlinkTitle'),
            removeDescription: t('signInMethods.unlinkDescription'),
            keep: t('signInMethods.keep'),
            link: t('signInMethods.link'),
            lastMethod: t('signInMethods.errors.last-method'),
          }}
        />
      ) : null}
      {identityError ? (
        <p role="alert" className="text-body-sm text-destructive">
          {identityError}
        </p>
      ) : null}
    </section>
  )
}
