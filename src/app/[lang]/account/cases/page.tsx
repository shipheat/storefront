import { casesListLabels } from '@app/scenes/account/case-labels'
import { toCaseListItems } from '@app/scenes/account/case-list'
import { OrdersPager, pageFromQuery } from '@app/scenes/account/orders-pager'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { listMyCases } from '@paakd/actions'
import { AccountCaseList } from '@paakd/design'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { redirect } from 'next/navigation'

interface PageParams {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ page?: string | string[] }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return {
    title: t('nav.cases'),
    robots: { index: false, follow: false },
  }
}

/**
 * `/account/cases` (SF 8 task 5, scope §4): every return, exchange and claim of
 * the customer, newest first, in one list — one read, `ListMyCases`. SF 19
 * task 7: a page at a time (`?page=`), with the orders list's pager.
 */
export default async function CasesPage({ params, searchParams }: PageParams) {
  const [{ lang }, query] = await Promise.all([params, searchParams])
  const page = pageFromQuery(query.page)
  const base = `/${lang}/account/cases`
  const listed = await listMyCases({ page })
  if (listed.status === 'failed' && listed.notSignedIn) {
    redirect(
      loginWithReturnPath(lang, page > 1 ? `${base}?page=${page}` : base)
    )
  }

  const { t } = createTranslation('returns')
  if (listed.status === 'failed') {
    return (
      <p role="alert" className="text-body text-destructive">
        {t('cases.failed')}
      </p>
    )
  }
  // SF 16 task 9: DS 24's `AccountCaseList`.
  const words = casesListLabels(t)
  return (
    <>
      <AccountCaseList
        items={toCaseListItems(lang, listed.value.cases, words.status)}
        locale={lang}
        labels={words.list}
      />
      <OrdersPager
        page={listed.value.page}
        total={listed.value.total}
        pageSize={listed.value.pageSize}
        hrefForPage={target => (target > 1 ? `${base}?page=${target}` : base)}
        labels={{
          pagination: t('cases.pagination'),
          previous: t('cases.previous'),
          next: t('cases.next'),
          goToPage: target => t('cases.goToPage', { page: target }),
        }}
      />
    </>
  )
}
