'use client'

import {
  Button,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
} from '@paakd/design'
import { reportBrowserEvent } from '@paakd/otel/browser'
import useTranslation from 'next-translate/useTranslation'
import { useEffect } from 'react'

export default function CheckoutError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  // SF 17: under the locale layout's providers, so the page's own language
  // from `common` (`global-error.tsx`, above every provider, keeps a table).
  const { t, lang } = useTranslation('common')
  useEffect(() => {
    reportBrowserEvent({ kind: 'exception', error })
  }, [error])
  const reference =
    error.digest && /^[A-Za-z0-9_-]{1,64}$/.test(error.digest)
      ? error.digest
      : undefined
  const home = `/${lang || 'en-GB'}`
  // SF 16 task 10: the design system's empty state and buttons, not raw
  // markup.
  return (
    <main className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <Empty>
        <EmptyTitle level={1}>{t('error.title')}</EmptyTitle>
        <EmptyDescription>{t('error.body')}</EmptyDescription>
        {reference ? (
          <EmptyDescription>
            {t('error.reference', { reference })}
          </EmptyDescription>
        ) : null}
        <EmptyActions>
          <Button type="button" onClick={reset}>
            {t('error.retry')}
          </Button>
          <Button asChild variant="outline">
            <a href={home}>{t('error.home')}</a>
          </Button>
        </EmptyActions>
      </Empty>
    </main>
  )
}
