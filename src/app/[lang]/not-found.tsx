import {
  Button,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
} from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'

/**
 * The not-found page under a language (SF 16 task 10). Before it, every
 * `notFound()` below `[lang]` fell to the root `not-found.tsx`: no header, no
 * footer, no way back, English only. Here it renders inside the locale layout,
 * so the shop's chrome stays, in the page's language.
 */
export default function NotFound() {
  const { t, lang } = createTranslation('common')
  return (
    <main
      data-testid="not-found"
      className="flex min-h-[50vh] items-center justify-center px-4 py-12"
    >
      <Empty>
        {/* "404" stays in the heading: the e2e specs find a not-found page
            by a heading named 404. */}
        <EmptyTitle level={1}>
          <span className="block text-h1 text-muted-foreground">404</span>
          {t('notFound.title')}
        </EmptyTitle>
        <EmptyDescription>{t('notFound.body')}</EmptyDescription>
        <EmptyActions>
          <Button asChild>
            <a href={`/${lang}`}>{t('notFound.home')}</a>
          </Button>
        </EmptyActions>
      </Empty>
    </main>
  )
}
