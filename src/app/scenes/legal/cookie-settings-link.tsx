'use client'

import useTranslation from 'next-translate/useTranslation'
import { useEffect, useState } from 'react'

import { lastConsent, onConsent, openCookieSettings } from './consent-store'

/**
 * The footer's Cookie settings link (Phase 131, design §5): reopens the
 * banner's choices with the current answer, so withdrawing is as easy as
 * giving. Shown only once the banner has said there is a cookie document.
 */
export function CookieSettingsLink({ className }: { className?: string }) {
  const { t } = useTranslation('common')
  const [shown, setShown] = useState(false)

  useEffect(() => {
    setShown(Boolean(lastConsent()?.documentId))
    return onConsent(detail => setShown(Boolean(detail.documentId)))
  }, [])

  if (!shown) return null
  return (
    <button
      type="button"
      data-testid="cookie-settings-link"
      onClick={openCookieSettings}
      className={
        className ??
        'touch-target relative text-body-sm underline underline-offset-4 focus-ring hover:no-underline'
      }
    >
      {t('footer.cookieSettings')}
    </button>
  )
}
