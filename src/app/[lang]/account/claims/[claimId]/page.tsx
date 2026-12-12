import { ClaimDetail } from '@app/scenes/account/blocks/case-detail'
import { canonicalAccountPath } from '@app/scenes/account/canonical-id'
import { getCaseOrder, getClaim } from '@paakd/actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound, redirect } from 'next/navigation'

interface PageParams {
  params: Promise<{ lang: string; claimId: string }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('titles.claim') }
}

export default async function ClaimStatusPage({ params }: PageParams) {
  const { lang, claimId: asked } = await params
  // B478: the claim's one URL is by its JSON id; any other spelling moves there.
  const canonical = canonicalAccountPath(lang, 'claim', asked)
  if (!canonical) notFound()
  if (canonical.moved) redirect(canonical.path as never)
  const claimId = canonical.id

  const claim = await getClaim(claimId)
  if (claim.status === 'failed') notFound()

  const order = await getCaseOrder(claim.value.orderId)
  const orderNumber =
    order.status === 'success' ? order.value.orderNumber : claim.value.orderId

  // SF 16 task 9: the account shell is the page's container.
  return (
    <ClaimDetail lang={lang} claim={claim.value} orderNumber={orderNumber} />
  )
}
