'use client'

import {
  updateMyPreference,
  type MarketingChannelName,
  type MarketingPreferencesView,
} from '@paakd/actions'
import {
  PreferenceCentre,
  type MarketingPreferenceModel,
  type PreferenceCentreLabels,
} from '@paakd/design'
import { useState } from 'react'

/**
 * The account's marketing switches (SF 11 task 4) on DS 20's
 * `PreferenceCentre`: one channel saved at a time, and the page shows what
 * the backend answered, not what was clicked. A failed save leaves the switch
 * where it was and says so beside it.
 */

const CHANNELS: MarketingChannelName[] = ['email_marketing', 'sms_marketing']

export function PreferencesScene({
  initial,
  locale,
  labels,
}: {
  initial: MarketingPreferencesView
  locale: string
  labels: Partial<PreferenceCentreLabels> & { failed: string }
}) {
  const [current, setCurrent] = useState(initial)
  const [saving, setSaving] = useState<MarketingChannelName>()
  const [saved, setSaved] = useState<MarketingChannelName>()
  const [error, setError] = useState<{
    channel: MarketingChannelName
    message: string
  }>()

  const preferences: MarketingPreferenceModel[] = CHANNELS.map(channel => ({
    channel,
    enabled: current[channel],
  }))

  const change = async (channel: MarketingChannelName, enabled: boolean) => {
    if (saving) return
    setSaving(channel)
    setSaved(undefined)
    setError(undefined)
    try {
      const answer = await updateMyPreference({ channel, enabled })
      if (answer.ok) {
        setCurrent(answer.preferences)
        setSaved(channel)
      } else {
        setError({ channel, message: answer.message ?? labels.failed })
      }
    } catch {
      // The action never throws; the request carrying it can.
      setError({ channel, message: labels.failed })
    } finally {
      setSaving(undefined)
    }
  }

  const { failed: _failed, ...centreLabels } = labels
  return (
    <PreferenceCentre
      preferences={preferences}
      locale={locale}
      onChange={change}
      {...(saving ? { saving } : {})}
      {...(saved ? { saved } : {})}
      {...(error ? { error } : {})}
      labels={centreLabels}
    />
  )
}
