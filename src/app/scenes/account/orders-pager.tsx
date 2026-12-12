import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
} from '@paakd/design'

export interface OrdersPagerLabels {
  pagination: string
  previous: string
  next: string
  /** `{{page}}` already filled by the caller: one string per page. */
  goToPage: (_page: number) => string
}

/** `?page=` as a page number; anything else is the first page. */
export function pageFromQuery(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (!value || !/^\d{1,6}$/.test(value)) return 1
  const page = Number(value)
  return page >= 1 ? page : 1
}

/**
 * The pages a pager shows around `page` of `count`: every page when there are
 * seven or fewer, else the first, the last, the current one and its
 * neighbours, with `ellipsis` in the gaps.
 */
export function pageWindow(
  page: number,
  count: number
): (number | 'ellipsis')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1)
  const keep = new Set([1, count, page - 1, page, page + 1])
  const pages = Array.from(keep)
    .filter(entry => entry >= 1 && entry <= count)
    .sort((a, b) => a - b)
  return pages.flatMap((entry, index) =>
    index > 0 && entry - pages[index - 1]! > 1
      ? (['ellipsis', entry] as const)
      : [entry]
  )
}

/**
 * The account order list's pager (SF 3 task 4). The page is the URL
 * (`?page=`), so every control is a plain link: a page of orders can be
 * bookmarked, and the list is read on the server for each one. Nothing
 * renders for a single page.
 */
export function OrdersPager({
  page,
  total,
  pageSize,
  hrefForPage,
  labels,
}: {
  page: number
  total: number
  pageSize: number
  hrefForPage: (_page: number) => string
  labels: OrdersPagerLabels
}) {
  const count = Math.max(1, Math.ceil(total / pageSize))
  if (count <= 1) return null

  return (
    <Pagination
      aria-label={labels.pagination}
      data-testid="orders-pagination"
      data-page-count={count}
      className="pt-4"
    >
      <PaginationContent>
        <PaginationItem>
          <PaginationLink
            size="default"
            aria-disabled={page <= 1 ? 'true' : undefined}
            {...(page > 1 ? { href: hrefForPage(page - 1) } : {})}
            className={page <= 1 ? 'pointer-events-none opacity-50' : ''}
          >
            {labels.previous}
          </PaginationLink>
        </PaginationItem>
        {pageWindow(page, count).map((entry, position) =>
          entry === 'ellipsis' ? (
            <PaginationItem key={`ellipsis-${position}`}>
              <PaginationEllipsis />
            </PaginationItem>
          ) : (
            <PaginationItem key={entry}>
              <PaginationLink
                href={hrefForPage(entry)}
                isActive={entry === page}
                aria-label={labels.goToPage(entry)}
              >
                {entry}
              </PaginationLink>
            </PaginationItem>
          )
        )}
        <PaginationItem>
          <PaginationLink
            size="default"
            aria-disabled={page >= count ? 'true' : undefined}
            {...(page < count ? { href: hrefForPage(page + 1) } : {})}
            className={page >= count ? 'pointer-events-none opacity-50' : ''}
          >
            {labels.next}
          </PaginationLink>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  )
}

/**
 * A pager for a list that knows only whether there is more (the points
 * ledger, SF 3 task 6): newer and older, as links in the design system's
 * `Pagination` (SF 16 task 9), on the orders pager's pattern. Nothing renders
 * when there is only one page.
 */
export function NewerOlderPager({
  page,
  hasMore,
  hrefForPage,
  labels,
  testId,
}: {
  page: number
  hasMore: boolean
  hrefForPage: (_page: number) => string
  labels: { pagination: string; newer: string; older: string }
  testId?: string
}) {
  if (page <= 1 && !hasMore) return null

  return (
    <Pagination
      aria-label={labels.pagination}
      data-testid={testId}
      className="justify-between pt-2"
    >
      <PaginationContent className="w-full justify-between">
        <PaginationItem>
          <PaginationLink
            size="default"
            aria-disabled={page <= 1 ? 'true' : undefined}
            {...(page > 1 ? { href: hrefForPage(page - 1) } : {})}
            className={page <= 1 ? 'pointer-events-none opacity-50' : ''}
          >
            {labels.newer}
          </PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationLink
            size="default"
            aria-disabled={hasMore ? undefined : 'true'}
            {...(hasMore ? { href: hrefForPage(page + 1) } : {})}
            className={hasMore ? '' : 'pointer-events-none opacity-50'}
          >
            {labels.older}
          </PaginationLink>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  )
}
