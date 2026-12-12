import { productHref } from '../../lib/product-href'
import type { MyReviewModel, ReviewStatusId } from '@paakd/actions'
import { Badge, MyReviewCard } from '@paakd/design'
import type { Route } from 'next'
import Link from 'next/link'

/**
 * my-reviews-list.tsx — `account/reviews` (SF 9 task 02): every review the
 * customer wrote, newest first, each with where moderation has it and a link
 * to the review on its product page. Rendered on the server; nothing on it
 * fetches from the browser. Editing and deleting stay on the product page,
 * where the review is read in context.
 *
 * SF 16 task 9: each review is the design system's `MyReviewCard`, read only,
 * headed by its product and its moderation status.
 */

export interface MyReviewsListLabels {
  empty: string
  /** Stands in for the product's name when it could not be read. */
  viewProduct: string
  status: Record<ReviewStatusId, string>
}

export function MyReviewsList({
  lang,
  reviews,
  titles,
  productSlugs = {},
  labels,
}: {
  lang: string
  reviews: MyReviewModel[]
  /** Product names keyed by product id; absent when unreadable. */
  titles: Record<string, string>
  productSlugs?: Record<string, string>
  labels: MyReviewsListLabels
}) {
  if (reviews.length === 0) {
    return (
      <p
        data-testid="account-reviews-empty"
        className="text-body text-muted-foreground"
      >
        {labels.empty}
      </p>
    )
  }

  return (
    <ul data-testid="account-reviews-list" className="flex flex-col gap-4">
      {reviews.map(review => {
        const slug = productSlugs[review.productId]
        // Browser navigation retains the fragment across the ID redirect.
        const ProductLink = slug ? Link : 'a'
        return (
          <li
            key={review.id}
            data-testid="account-review"
            data-review-id={review.id}
          >
            <MyReviewCard
              review={review}
              locale={lang}
              readOnly
              header={
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ProductLink
                    href={
                      `${productHref(lang, review.productId, undefined, slug)}#review-${encodeURIComponent(review.id)}` as Route
                    }
                    className="text-body font-medium underline-offset-4 hover:underline"
                  >
                    {titles[review.productId] ?? labels.viewProduct}
                  </ProductLink>
                  <Badge
                    data-testid="account-review-status"
                    data-status={review.status}
                    variant={
                      review.status === 'approved' ? 'secondary' : 'outline'
                    }
                  >
                    {labels.status[review.status]}
                  </Badge>
                </div>
              }
            />
          </li>
        )
      })}
    </ul>
  )
}
