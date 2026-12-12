import { MyReviewsList } from '@app/scenes/account/my-reviews-list'
import { OrdersPager, pageFromQuery } from '@app/scenes/account/orders-pager'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { loadProductSummaries } from '@app/scenes/product/load-product'
import { listMyReviews, resolveCartContext } from '@paakd/actions'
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
  return { title: t('titles.reviews'), robots: { index: false, follow: false } }
}

/**
 * `/account/reviews` (SF 9 task 02): one page of `ListMyReviews` — every
 * review the customer wrote, pending and rejected included, newest first —
 * with the server's true total. The products are named by one batch read; the
 * page is the URL, so the pager is links. Nothing is fetched from the browser.
 */
export default async function ReviewsPage({ params, searchParams }: PageProps) {
  const [{ lang }, query] = await Promise.all([params, searchParams])
  const page = pageFromQuery(query.page)
  const result = await listMyReviews({ page })
  const base = `/${lang}/account/reviews`

  if (!result.ok && result.reason === 'not_signed_in') {
    // The layout already guards; this is a token that expired mid-visit.
    redirect(
      loginWithReturnPath(lang, page > 1 ? `${base}?page=${page}` : base)
    )
  }

  const { t } = createTranslation('common')

  if (!result.ok) {
    return (
      <p role="alert" className="text-body-sm text-muted-foreground">
        {t('reviews.account.failed')}
      </p>
    )
  }

  const products =
    result.reviews.length > 0
      ? await loadProductSummaries(
          result.reviews.map(review => review.productId),
          await resolveCartContext()
        )
      : {}

  return (
    <section data-testid="account-reviews" className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-h4">{t('reviews.account.heading')}</h2>
        {result.total > 0 ? (
          <p
            data-testid="account-reviews-total"
            className="text-body-sm text-muted-foreground"
          >
            {t('reviews.account.count', { count: result.total })}
          </p>
        ) : null}
      </header>
      <MyReviewsList
        lang={lang}
        reviews={result.reviews}
        titles={Object.fromEntries(
          Object.entries(products).map(([id, product]) => [id, product.title])
        )}
        productSlugs={Object.fromEntries(
          Object.entries(products).map(([id, product]) => [id, product.slug])
        )}
        labels={{
          empty: t('reviews.account.empty'),
          viewProduct: t('reviews.account.viewProduct'),
          status: {
            pending: t('reviews.account.pending'),
            approved: t('reviews.account.approved'),
            rejected: t('reviews.account.rejected'),
          },
        }}
      />
      <OrdersPager
        page={result.page}
        total={result.total}
        pageSize={result.pageSize}
        hrefForPage={target => (target > 1 ? `${base}?page=${target}` : base)}
        labels={{
          pagination: t('reviews.account.pagination'),
          previous: t('reviews.account.previous'),
          next: t('reviews.account.next'),
          goToPage: target => t('reviews.account.goToPage', { page: target }),
        }}
      />
    </section>
  )
}
