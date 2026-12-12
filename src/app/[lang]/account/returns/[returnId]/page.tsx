import { ReturnDetail } from '@app/scenes/account/blocks/return-detail'
import { canonicalAccountPath } from '@app/scenes/account/canonical-id'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { getCaseOrder, getReturn, listPickupLocations } from '@paakd/actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound, redirect } from 'next/navigation'

interface PageParams {
  params: Promise<{ lang: string; returnId: string }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('titles.return'), robots: { index: false, follow: false } }
}

/**
 * `/account/returns/[returnId]` (SF 8 task 4). `GetMyReturn` answers only the
 * caller's own return, so somebody else's id — like one that does not exist —
 * is this page's not-found. The order names the lines; the store's name is
 * read only for a return in store.
 */
export default async function ReturnStatusPage({ params }: PageParams) {
  const { lang, returnId: asked } = await params
  // B478: the return's one URL is by its JSON id; any other spelling moves there.
  const canonical = canonicalAccountPath(lang, 'return', asked)
  if (!canonical) notFound()
  if (canonical.moved) redirect(canonical.path as never)
  const returnId = canonical.id

  const found = await getReturn(returnId)
  if (found.status === 'failed') {
    if (found.notSignedIn) {
      redirect(
        loginWithReturnPath(
          lang,
          `/${lang}/account/returns/${encodeURIComponent(returnId)}`
        )
      )
    }
    notFound()
  }
  const ret = found.value

  const [order, locations] = await Promise.all([
    getCaseOrder(ret.orderId),
    ret.method === 'return_in_store' && ret.storeId
      ? listPickupLocations()
      : undefined,
  ])

  const titles =
    order.status === 'success'
      ? Object.fromEntries(
          order.value.lines.map(line => [line.lineItemId, line.title])
        )
      : {}
  const storeName = locations?.ok
    ? locations.locations.find(one => one.location.stockNodeId === ret.storeId)
        ?.location.name
    : undefined

  return (
    <ReturnDetail
      lang={lang}
      return={ret}
      orderNumber={
        order.status === 'success' ? order.value.orderNumber : ret.orderId
      }
      titles={titles}
      {...(storeName ? { storeName } : {})}
    />
  )
}
