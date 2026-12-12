'use client'

import { subscribeNewsletter } from '@paakd/actions'
import { Footer, type FooterProps, type NewsletterStatus } from '@paakd/design'
import { useState } from 'react'
import { LazyCookieSettingsLink } from '../legal/cookie-banner-lazy'
import { useLanguageSwitch } from './use-language-switch'

/**
 * The footer block with its handlers wired (SF 11): the language selector
 * (task 3) and the newsletter sign-up (task 4, double opt-in: success says
 * "check your inbox"). A Server Component cannot hand the block a function,
 * so this client wrapper does, and `SiteFooter` stays the server's for the
 * data. The footer's form carries no consent document, so the action names
 * the form's own wording.
 */
export function SiteFooterClient(
  props: Omit<FooterProps, 'onRegionChange' | 'onNewsletterSubmit'>
) {
  const onRegionChange = useLanguageSwitch(props.data.regions)
  const [newsletterStatus, setNewsletterStatus] =
    useState<NewsletterStatus>('idle')

  const onNewsletterSubmit = (email: string) => {
    setNewsletterStatus('loading')
    subscribeNewsletter({ email })
      .then(answer => setNewsletterStatus(answer.ok ? 'success' : 'error'))
      .catch(() => setNewsletterStatus('error'))
  }

  return (
    <>
      <Footer
        {...props}
        onRegionChange={onRegionChange}
        onNewsletterSubmit={onNewsletterSubmit}
        newsletterStatus={newsletterStatus}
      />
      {/* Phase 131: withdrawing is as easy as giving. */}
      <div className="flex justify-center py-3">
        <LazyCookieSettingsLink />
      </div>
    </>
  )
}
