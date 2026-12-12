'use client'

import {
  Header,
  type HeaderActionsHrefs,
  type HeaderBookEntry,
  type HeaderData,
  type NavLink,
} from '@paakd/design'
import type { Route } from 'next'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useMemo, type ReactNode } from 'react'
import { ClientLink } from '../../../lib/client-link'
import { loginWithReturnPath } from '../account/return-path'
import { searchHref } from '../search/search-href'
import { useStorefrontStore } from '../store/use-storefront-store'
import { toHeaderState } from './header-state'
import { useHeaderSuggestions } from './use-header-suggestions'
import { useLanguageSwitch } from './use-language-switch'

/**
 * The header block with its badges, name and active world read from
 * `@paakd/store` (SF 4). The navigation itself (`data`) is the server's; the
 * numbers move when an action answers, without re-rendering the page.
 */
export function StoreHeader({
  data,
  lang,
  hrefs,
  signOut,
  utilitySlot,
  book,
}: {
  data: HeaderData
  lang: string
  hrefs: HeaderActionsHrefs
  /**
   * SF 3: offered while the store holds a customer. The header block has no
   * account menu, so it is the last utility link; it leads to the sign-out
   * page, never to a GET that ends the session.
   */
  signOut?: NavLink
  /** SF 11: the region and currency switch, beside the language. */
  utilitySlot?: ReactNode
  /** SF 28: "Book an appointment", while the shop offers bookings. */
  book?: HeaderBookEntry
}) {
  const customer = useStorefrontStore(s => s.customer)
  const cartCount = useStorefrontStore(s => s.cart.itemCount)
  const wishlistCount = useStorefrontStore(s => s.wishlistCount)
  const activeId = useStorefrontStore(s => s.activeNavId)
  // SF 11: the language selector in the utility bar.
  const onRegionChange = useLanguageSwitch(data.utility?.regions ?? [])
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  // SF 23 (W34): what the search overlay suggests as the shopper types.
  const search = useHeaderSuggestions(lang)
  const signedIn = customer !== null

  const shown = useMemo(
    () =>
      signedIn && signOut && data.utility
        ? {
            ...data,
            utility: {
              ...data.utility,
              links: [...data.utility.links, signOut],
            },
          }
        : data,
    [data, signOut, signedIn]
  )

  // SF 16 task 5: signed out, the account action is the sign-in. Carry the
  // current page through `next` so the `@auth/(.)login` sheet can return here
  // after a successful login, including the page's query state.
  const actionHrefs = useMemo(() => {
    if (signedIn) return hrefs

    const query = searchParams.toString()
    const currentPath = pathname
      ? `${pathname}${query ? `?${query}` : ''}`
      : `/${lang}`
    return { ...hrefs, account: loginWithReturnPath(lang, currentPath) }
  }, [hrefs, lang, pathname, searchParams, signedIn])

  return (
    <Header
      data={shown}
      state={toHeaderState({ customer, cartCount, wishlistCount })}
      lang={lang}
      activeId={activeId}
      hrefs={actionHrefs}
      // Client navigations, so an intercepting route (the sign-in sheet) can
      // answer; `ClientLink` is the serialisable `next/link` (B59).
      linkComponent={ClientLink}
      utilitySlot={utilitySlot}
      {...(book ? { book } : {})}
      onRegionChange={onRegionChange}
      searchSuggestions={search.suggestions}
      onSearchQueryChange={search.onQueryChange}
      // SF 3: the overlay's submit lands on the results page (L11 → /search).
      onSearchSubmit={query => router.push(searchHref(lang, query) as Route)}
    />
  )
}
