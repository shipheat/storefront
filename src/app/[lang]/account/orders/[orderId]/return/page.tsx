import { ReturnRequestScene } from '@app/scenes/account/blocks/return-request'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import {
  getCaseOrder,
  listPickupLocations,
  returnEligibility,
} from '@paakd/actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound, redirect } from 'next/navigation'

interface PageParams {
  params: Promise<{ lang: string; orderId: string }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return {
    title: t('titles.returnRequest'),
    robots: { index: false, follow: false },
  }
}

/**
 * `/account/orders/[orderId]/return` (SF 8 task 3). Three reads, together: the
 * order as its owner, the server's answer on what may go back, and the stores
 * that take returns in person (Phase 85's pickup locations — none hides that
 * method). Somebody else's order is not found, as on the order page.
 */
export default async function ReturnPage({ params }: PageParams) {
  const { lang, orderId } = await params
  const base = `/${lang}/account/orders/${encodeURIComponent(orderId)}`

  const [order, eligibility, locations] = await Promise.all([
    getCaseOrder(orderId),
    returnEligibility(orderId),
    listPickupLocations(),
  ])

  if (eligibility.status === 'failed' && eligibility.notSignedIn) {
    redirect(loginWithReturnPath(lang, `${base}/return`))
  }
  if (order.status === 'failed' || eligibility.status === 'failed') notFound()

  const stores = locations.ok
    ? locations.locations.map(one => ({
        id: one.location.stockNodeId,
        name: one.location.name,
      }))
    : []

  return (
    <ReturnRequestScene
      lang={lang}
      order={order.value}
      eligibility={eligibility.value}
      stores={stores}
      claimHref={`${base}/claim`}
    />
  )
}
