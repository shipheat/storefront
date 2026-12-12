import { OrdersPager, pageFromQuery } from '@app/scenes/account/orders-pager'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { listMyQuestions } from '@paakd/actions'
import { MyQuestionsList } from '@paakd/design'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { redirect } from 'next/navigation'

interface PageProps {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ page?: string | string[] }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('nav.questions'), robots: { index: false, follow: false } }
}

const LIST_KEYS = [
  'empty',
  'asked',
  'answer',
  'awaitingAnswer',
  'statusPending',
  'statusApproved',
  'statusRejected',
] as const

/**
 * The customer's questions (SF 9 task 7): every question they asked, on any
 * product and in any state, with the answer it got — `questions/v1
 * ListMyQuestions`, read on the server through the request memo. A question
 * still with a moderator says so; one that was not published says only that.
 */
export default async function MyQuestionsPage({
  params,
  searchParams,
}: PageProps) {
  const [{ lang }, query] = await Promise.all([params, searchParams])
  // SF 19 task 7: a page at a time (`?page=`), with the orders list's pager.
  const page = pageFromQuery(query.page)
  const base = `/${lang}/account/questions`
  const result = await listMyQuestions({ page, lang })
  if (!result.ok && result.reason === 'not_signed_in') {
    redirect(
      loginWithReturnPath(lang, page > 1 ? `${base}?page=${page}` : base)
    )
  }
  const { t } = createTranslation('account-shell')
  const labels = Object.fromEntries(
    LIST_KEYS.map(key => [key, t(`myQuestions.${key}`)])
  )

  return (
    <section data-testid="account-questions" className="flex flex-col gap-4">
      <h2 className="text-h4">{t('myQuestions.heading')}</h2>
      {result.ok ? (
        <>
          <MyQuestionsList
            items={result.page.items}
            locale={lang}
            labels={labels}
          />
          <OrdersPager
            page={result.pageNumber}
            total={result.page.total}
            pageSize={result.pageSize}
            hrefForPage={target =>
              target > 1 ? `${base}?page=${target}` : base
            }
            labels={{
              pagination: t('myQuestions.pagination'),
              previous: t('myQuestions.previous'),
              next: t('myQuestions.next'),
              goToPage: target => t('myQuestions.goToPage', { page: target }),
            }}
          />
        </>
      ) : (
        <p role="alert" className="text-body-sm text-muted-foreground">
          {t('myQuestions.failed')}
        </p>
      )}
    </section>
  )
}
