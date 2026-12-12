'use client'

import { acceptDocuments } from '@paakd/actions'
import { TermsUpdateNotice, type TermsUpdateNoticeLabels } from '@paakd/design'
import { useState } from 'react'

import {
  TERMS_NOTICE_COOKIE,
  consentCookieAssignment,
  noticeCookieValue,
} from './adapters'

export interface TermsNoticeDocument {
  id: string
  label: string
  href: string
  version?: string
}

export interface TermsNoticeClientProps {
  documents: TermsNoticeDocument[]
  locale: string
  labels?: Partial<TermsUpdateNoticeLabels>
}

/** The client boundary that closes and records the server-rendered notice. */
export function TermsNoticeClient({
  documents,
  locale,
  labels,
}: TermsNoticeClientProps) {
  const [open, setOpen] = useState(true)

  const onDismiss = async () => {
    setOpen(false)

    document.cookie = consentCookieAssignment(
      TERMS_NOTICE_COOKIE,
      noticeCookieValue(documents)
    )

    const target =
      document.querySelector<HTMLElement>('main') ??
      document.querySelector<HTMLElement>('header') ??
      document.body
    if (target.tabIndex < 0) target.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true })

    try {
      const result = await acceptDocuments(
        documents.map(one => ({ id: one.id, version: one.version ?? '' })),
        'notice'
      )
      if (result.status === 'success') {
        document.cookie = `${TERMS_NOTICE_COOKIE}=; max-age=0; path=/; SameSite=Lax`
      }
    } catch {
      // The functional cookie already records the shopper's dismissal.
    }
  }

  if (!open) return null
  return (
    <TermsUpdateNotice
      documents={documents}
      locale={locale}
      labels={labels}
      onDismiss={() => void onDismiss()}
    />
  )
}
