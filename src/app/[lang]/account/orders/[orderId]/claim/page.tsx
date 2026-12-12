import { ClaimRequestScene } from '@app/scenes/account/blocks/claim-request'
import { presetClaimType } from '@app/scenes/account/problem-chooser'
import { getCaseOrder } from '@paakd/actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound } from 'next/navigation'

interface PageParams {
  params: Promise<{ lang: string; orderId: string }>
  /** SF 8: the chooser's preset, `?type=defective`. */
  searchParams: Promise<{ type?: string | string[] }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('titles.claimRequest') }
}

export default async function ClaimPage({ params, searchParams }: PageParams) {
  const [{ lang, orderId }, query] = await Promise.all([params, searchParams])
  const defaultType = presetClaimType(query.type)

  const order = await getCaseOrder(orderId)
  if (order.status === 'failed') notFound()

  // SF 16 task 9: the account shell is the page's container.
  return (
    <ClaimRequestScene
      lang={lang}
      order={order.value}
      {...(defaultType ? { defaultType } : {})}
    />
  )
}
