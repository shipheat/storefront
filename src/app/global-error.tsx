'use client'

import { buttonVariants } from '@paakd/design'
import { reportBrowserEvent } from '@paakd/otel/browser'
import { useEffect } from 'react'
import { globalErrorCopy, globalErrorLocale } from './global-error-copy'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    reportBrowserEvent({ kind: 'exception', error })
  }, [error])
  // SF 17: no provider reaches this page; the URL's locale picks the table's
  // entry (`global-error-copy.ts`).
  const locale =
    typeof window === 'undefined'
      ? 'en-GB'
      : globalErrorLocale(window.location.pathname)
  const words = globalErrorCopy[locale]!
  const reference =
    error.digest && /^[A-Za-z0-9_-]{1,64}$/.test(error.digest)
      ? error.digest
      : undefined
  return (
    <html lang={locale}>
      <body>
        <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
          <h1 className="text-2xl font-semibold">{words.title}</h1>
          <p>{words.body}</p>
          {reference && (
            <p>
              {words.reference}: {reference}
            </p>
          )}
          {/* SF 16 task 10: no providers here (this replaces the root
              layout), so the design button's classes, not the component. */}
          <button type="button" onClick={reset} className={buttonVariants()}>
            {words.retry}
          </button>
          <a
            className={buttonVariants({ variant: 'outline' })}
            href={`/${locale}`}
          >
            {words.home}
          </a>
        </main>
      </body>
    </html>
  )
}
