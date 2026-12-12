import { toDownloadRow } from '@app/scenes/account/account-models'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { DownloadsList } from '@app/scenes/account/downloads-list'
import { listMyDownloads } from '@paakd/actions'
import { accountDownloads } from '@app/lib/flags'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound, redirect } from 'next/navigation'

interface PageProps {
  params: Promise<{ lang: string }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('nav.downloads'), robots: { index: false, follow: false } }
}

const ROW_KEYS = [
  'order',
  'remaining',
  'unlimited',
  'none',
  'expires',
  'download',
  'active',
  'exhausted',
  'expired',
  'revoked',
] as const

const RESOLVE_KEYS = [
  'not_signed_in',
  'not_found',
  'unusable',
  'not_offered',
  'failed',
] as const

/**
 * The customer's downloads (SF 3 task 6). The list is grants, read on the
 * server, with no link rendered ahead of a click. Since B205 each row's
 * Download button resolves that grant for the signed-in owner
 * (`resolveMyDownload`) and sends the browser to the link; the emailed link
 * still works too.
 */
export default async function DownloadsPage({ params }: PageProps) {
  if (!(await accountDownloads())) notFound()
  const { lang } = await params
  const result = await listMyDownloads()
  if (!result.ok && result.reason === 'not_signed_in') {
    redirect(loginWithReturnPath(lang, `/${lang}/account/downloads`))
  }
  const { t } = createTranslation('downloads')
  const labels = Object.fromEntries(ROW_KEYS.map(key => [key, t(`row.${key}`)]))
  const resolve = Object.fromEntries(
    RESOLVE_KEYS.map(key => [key, t(`resolve.${key}`)])
  ) as Record<(typeof RESOLVE_KEYS)[number], string>

  return (
    <section data-testid="account-downloads" className="flex flex-col gap-4">
      <h2 className="text-h4">{t('heading')}</h2>
      {result.ok ? (
        <>
          <DownloadsList
            downloads={result.downloads.map(toDownloadRow)}
            locale={lang}
            labels={{ ...labels, empty: t('empty'), resolve }}
          />
          {result.downloads.length > 0 ? (
            <p className="text-body-sm text-muted-foreground">
              {t('fromEmail')}
            </p>
          ) : null}
        </>
      ) : (
        <p
          role={result.reason === 'not_offered' ? undefined : 'alert'}
          className="text-body-sm text-muted-foreground"
        >
          {result.reason === 'not_offered' ? t('notOffered') : t('failed')}
        </p>
      )}
    </section>
  )
}
