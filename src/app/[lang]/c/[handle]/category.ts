import 'server-only'

import {
  currentTraceId,
  getPageByCommerceRef,
  getProductCategoryAncestors,
  getProductCategoryBySlug,
  type ActionResult,
} from '@paakd/actions'
import type { GetProductCategoryByIDResponse } from '@paakd/api'
import type { NavLink, PageModel } from '@paakd/design'
import { cache } from 'react'
import { toPageModel } from '@paakd/design/cms-page'
import type { ListingSubject } from '@app/scenes/pages/listing-slot'

/**
 * category.ts — what `/[lang]/c/<handle>` reads (SF Phase 1, task 4): the
 * shop category by its handle, its ancestors, and the CMS page that
 * references it, once per request (React `cache()`), so `generateMetadata`
 * and the page body share one set of reads.
 */

type Category = GetProductCategoryByIDResponse

export interface CategoryLanding {
  category: Category
  /** Its live ancestors, root first. */
  ancestors: Category[]
  /** The CMS page whose `commerceRef` is this category, when there is one. */
  page: PageModel | null
}

/** Where a category is served under the locale. */
export const categoryPath = (handle: string) => `/c/${handle}`

/** `GetProductCategoryBySlugRequest.slug` is 1–120 characters (category.proto). */
const MAX_HANDLE = 120

/** An inactive or internal category is not a page (the resolver's rule too). */
const isLive = (category: Category) => category.isActive && !category.isInternal

function logDegraded(message: string, id: string, reason: string): void {
  // eslint-disable-next-line no-console
  console.warn(`[category] ${message}`, {
    kind: 'category',
    id,
    traceId: currentTraceId(),
    reason,
  })
}

/**
 * The page that frames the category's listing. A CMS that cannot be read, or
 * a document the adapter cannot build, costs the frame, not the listing: the
 * category renders alone and the failure is logged (DEVIATIONS D64).
 */
function framePage(
  read: Awaited<ReturnType<typeof getPageByCommerceRef>>,
  category: Category,
  locale: string
): PageModel | null {
  if (read.status !== 'success') {
    logDegraded('CMS page unreadable; listing alone', category.id, read.reason)
    return null
  }
  if (!read.value) return null
  try {
    return toPageModel(read.value, { locale })
  } catch (error) {
    logDegraded(
      'CMS page unusable; listing alone',
      category.id,
      error instanceof Error ? error.message : 'unknown'
    )
    return null
  }
}

/**
 * The category at `handle` with its trail and page. `null` for a handle no
 * live category has; `failed` when the catalogue could not be read — a route
 * never turns an outage into a 404.
 */
export const readCategoryLanding = cache(
  async (
    handle: string,
    locale: string
  ): Promise<ActionResult<CategoryLanding | null>> => {
    if (handle === '' || handle.length > MAX_HANDLE) {
      return { status: 'success', value: null }
    }
    const found = await getProductCategoryBySlug(handle)
    if (found.status !== 'success') return found
    const category = found.value?.category
    if (!category || !isLive(category)) {
      return { status: 'success', value: null }
    }

    const [pageRead, trail] = await Promise.all([
      getPageByCommerceRef('category', category.id, locale),
      getProductCategoryAncestors(category.parentCategoryId),
    ])
    if (trail.status !== 'success') {
      logDegraded('ancestors unreadable', category.id, trail.reason)
    }

    return {
      status: 'success',
      value: {
        category,
        ancestors: trail.status === 'success' ? trail.value.filter(isLive) : [],
        page: framePage(pageRead, category, locale),
      },
    }
  }
)

const categoryHref = (locale: string, category: Category) =>
  `/${locale}${categoryPath(category.slug || category.id)}`

/** The listing's subject: Home › ancestors › the category. */
export function categorySubject(
  landing: CategoryLanding,
  handle: string,
  locale: string
): ListingSubject {
  const { category, ancestors } = landing
  const href = `/${locale}${categoryPath(handle)}`
  const breadcrumbs: NavLink[] = [
    { label: 'Home', href: `/${locale}` },
    ...ancestors.map(ancestor => ({
      label: ancestor.name,
      href: categoryHref(locale, ancestor),
    })),
    { label: category.name, href },
  ]
  return {
    kind: 'category',
    id: category.id,
    href,
    title: category.name,
    ...(category.description ? { description: category.description } : {}),
    breadcrumbs,
  }
}

/**
 * The `Header` world the category is in (Baymard L7): its top-level live
 * ancestor, or itself at the top — as a commerce ref for `activeNavId`.
 */
export function worldOf(landing: CategoryLanding): Pick<PageModel, 'commerce'> {
  const world = landing.ancestors[0] ?? landing.category
  return {
    commerce: {
      kind: 'category',
      id: world.id,
      ...(world.slug ? { handle: world.slug } : {}),
    },
  }
}
