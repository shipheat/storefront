import type { ApplicableDocumentView } from '@paakd/actions'
import createTranslation from 'next-translate/createTranslation'
import { cookies } from 'next/headers'

import {
  TERMS_NOTICE_COOKIE,
  documentsToTell,
  parseNoticeCookie,
} from './adapters'
import { TermsNoticeClient } from './terms-notice-client'

export interface TermsNoticeSceneProps {
  /** The layout's applicable documents; absent when the read failed. */
  documents?: ApplicableDocumentView[]
  lang: string
}

/** Selects and translates the implied-terms notice for this request. */
export async function TermsNoticeScene({
  documents,
  lang,
}: TermsNoticeSceneProps) {
  const jar = await cookies()
  const selected = documentsToTell(
    documents ?? [],
    parseNoticeCookie(jar.get(TERMS_NOTICE_COOKIE)?.value)
  )
  if (selected.length === 0) return null

  const { t } = createTranslation('common')
  return (
    <TermsNoticeClient
      documents={selected.map(({ id, label, href, version }) => ({
        id,
        label,
        href,
        version,
      }))}
      locale={lang}
      labels={{
        region: t('termsNotice.region'),
        message: t('termsNotice.message'),
        dismiss: t('termsNotice.dismiss'),
        newTab: t('termsNotice.newTab'),
      }}
    />
  )
}
