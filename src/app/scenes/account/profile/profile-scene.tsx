'use client'

import {
  updateMyPreference,
  updateProfile,
  type AccountFailureKind,
} from '@paakd/actions'
import {
  ProfileForm,
  type CustomerProfileModel,
  type ProfileFormStatus,
} from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import { useRef, useState } from 'react'

import { useRequirement } from '../../session/access'

/**
 * profile-scene.tsx — `/account` on DS 6's `ProfileForm` (SF Phase 3, task
 * 5). It replaces the hand-rolled `profile-details` / `edit-account-form`.
 *
 * The profile is read on the server and handed in; saving is one server
 * action. The marketing switch is the email channel of the customer's
 * preferences (SF 19 task 2): `UpdateProfile` has no such field, so a changed
 * switch is saved beside it through `UpdateMyPreferences`. That write records
 * a consent event, so it is sent only when the switch moved.
 */
export function ProfileScene({ profile }: { profile: CustomerProfileModel }) {
  const { t } = createTranslation('profile')
  // SF 12 task 2: a support view reads the profile and saves nothing.
  const canSave = useRequirement('account.updateProfile')
  const inFlight = useRef(false)
  const [status, setStatus] = useState<ProfileFormStatus>('idle')
  const [failure, setFailure] = useState<AccountFailureKind | undefined>()
  // What the backend holds, moved on by each saved change.
  const storedMarketing = useRef(profile.acceptsMarketing)

  const save = (value: CustomerProfileModel) => {
    if (inFlight.current) return
    inFlight.current = true
    setStatus('saving')
    setFailure(undefined)

    const marketing = value.acceptsMarketing
    const saveMarketing =
      marketing === storedMarketing.current
        ? Promise.resolve(true)
        : updateMyPreference({
            channel: 'email_marketing',
            enabled: marketing,
          }).then(answer => {
            if (!answer.ok) return false
            storedMarketing.current = answer.preferences.email_marketing
            return true
          })

    void Promise.all([
      updateProfile({
        firstName: value.firstName,
        lastName: value.lastName,
        email: value.email,
        gender: value.gender,
        marketingOptIn: value.acceptsMarketing,
        ...(value.phone ? { phone: value.phone } : {}),
      }),
      saveMarketing,
    ])
      .then(([result, marketingSaved]) => {
        if (result.status !== 'success') {
          setFailure(result.kind)
          setStatus('error')
          return
        }
        // `Saved` only when both writes were taken.
        if (!marketingSaved) {
          setFailure('unavailable')
          setStatus('error')
          return
        }
        setStatus('saved')
      })
      .catch(() => {
        setFailure('unavailable')
        setStatus('error')
      })
      .finally(() => {
        inFlight.current = false
      })
  }

  return (
    <section className="flex flex-col gap-6" data-testid="profile-scene">
      {/* SF 16 task 9: the account shell draws the page's h1. */}
      <h2 className="text-h4">{t('heading')}</h2>
      {canSave.allowed ? null : (
        <p
          data-testid="requires-reason"
          className="text-body-sm text-muted-foreground"
        >
          {canSave.reason}
        </p>
      )}
      <ProfileForm
        value={profile}
        status={status}
        genderOptions={[
          { label: t('genderOptions.male'), value: 'male' },
          { label: t('genderOptions.female'), value: 'female' },
          { label: t('genderOptions.other'), value: 'other' },
        ]}
        {...(canSave.allowed ? { onSubmit: save } : {})}
        labels={{
          firstName: t('firstName'),
          lastName: t('lastName'),
          email: t('email'),
          phone: t('phone'),
          gender: t('gender'),
          marketing: t('marketing'),
          submit: t('submit'),
          saving: t('saving'),
          saved: t('saved'),
          error: t(`errors.${failure ?? 'unavailable'}`),
          required: t('required'),
          invalidEmail: t('invalidEmail'),
        }}
      />
    </section>
  )
}
