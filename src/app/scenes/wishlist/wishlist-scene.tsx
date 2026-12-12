'use client'

import { WishlistPage, type WishlistModel } from '@paakd/design'

import { loginWithReturnPath } from '../account/return-path'
import { useSavedItems } from './use-saved-items'

/**
 * wishlist-scene.tsx — `/wishlist`'s client half (DS 15): the design
 * system's `WishlistPage` with this storefront's links and the two actions.
 * Signing in returns here (`?next=`, SF 19 task 4), where the merged list
 * is read.
 */
export function WishlistScene({
  model,
  lang,
  message,
}: {
  model: WishlistModel
  lang: string
  /** Said on arrival, e.g. that the list could not be read. */
  message?: string
}) {
  const saved = useSavedItems(message)

  return (
    <WishlistPage
      model={model}
      locale={lang}
      signInHref={loginWithReturnPath(lang, `/${lang}/wishlist`)}
      browseHref={`/${lang}`}
      continueHref={`/${lang}`}
      busyId={saved.busyId}
      message={saved.message}
      onMoveToCart={saved.onMoveToCart}
      onRemove={saved.onRemove}
    />
  )
}
