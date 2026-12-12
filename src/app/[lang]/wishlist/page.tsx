import { listWishlist } from '@paakd/actions'
import { toWishlistModel } from '@app/scenes/wishlist/adapters'
import { WishlistScene } from '@app/scenes/wishlist/wishlist-scene'

interface Props {
  params: Promise<{ lang: string }>
}

/**
 * `/[lang]/wishlist` — the shopper's saved products (DS 15, Baymard P6).
 *
 * Outside `/account` on purpose: a visitor's list is kept by a browser key,
 * so the page works before there is an account — it suggests signing in, it
 * never requires it. Rendered dynamically: the list is per shopper.
 */
export const dynamic = 'force-dynamic'

export default async function WishlistRoutePage({ params }: Props) {
  const { lang } = await params
  const list = await listWishlist()

  return (
    <div data-testid="wishlist-route">
      <main>
        {list.ok ? (
          <WishlistScene model={toWishlistModel(list, lang)} lang={lang} />
        ) : (
          // An unreadable list is not an empty one: the page says so rather
          // than telling the shopper they have saved nothing.
          <WishlistScene
            model={{ items: [], anonymous: true }}
            lang={lang}
            message="Your wishlist could not be loaded just now."
          />
        )}
      </main>
    </div>
  )
}
