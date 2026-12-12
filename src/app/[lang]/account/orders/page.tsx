import { toOrderRow, type WireOrder } from '@app/scenes/account/order-adapters'
import { orderListLabels } from '@app/scenes/account/order-labels'
import { OrdersPager, pageFromQuery } from '@app/scenes/account/orders-pager'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { listMyOrders } from '@paakd/actions'
import { OrderList } from '@paakd/design'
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
  return { title: t('titles.orders'), robots: { index: false, follow: false } }
}

/**
 * The customer's orders (SF 3 task 4, Baymard A2): one page of
 * `ListMyOrders`, newest first, with the server's true total. The page is the
 * URL, so the pager is links and a page can be bookmarked; the read is the
 * request's memoised one, and nothing is fetched from the browser.
 */
export default async function OrdersPage({ params, searchParams }: PageProps) {
  const [{ lang }, query] = await Promise.all([params, searchParams])
  const page = pageFromQuery(query.page)
  const result = await listMyOrders({ page })
  const base = `/${lang}/account/orders`

  if (!result.ok && result.reason === 'not_signed_in') {
    // The layout already guards; this is a token that expired mid-visit.
    redirect(
      loginWithReturnPath(lang, page > 1 ? `${base}?page=${page}` : base)
    )
  }

  const { t } = createTranslation('orders')

  return (
    <section data-testid="account-orders" className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-h4">{t('list.heading')}</h2>
        {result.ok && result.total > 0 ? (
          <p
            data-testid="account-orders-total"
            className="text-body-sm text-muted-foreground"
          >
            {t('list.count', { count: result.total })}
          </p>
        ) : null}
      </header>
      {result.ok ? (
        <>
          <OrderList
            orders={(result.orders as WireOrder[]).map(toOrderRow)}
            hrefFor={order => `${base}/${order.id}`}
            locale={lang}
            labels={orderListLabels(t)}
          />
          <OrdersPager
            page={result.page}
            total={result.total}
            pageSize={result.pageSize}
            hrefForPage={target =>
              target > 1 ? `${base}?page=${target}` : base
            }
            labels={{
              pagination: t('list.pagination'),
              previous: t('list.previous'),
              next: t('list.next'),
              goToPage: target => t('list.goToPage', { page: target }),
            }}
          />
        </>
      ) : (
        <p role="alert" className="text-body-sm text-muted-foreground">
          {t('list.failed')}
        </p>
      )}
    </section>
  )
}
