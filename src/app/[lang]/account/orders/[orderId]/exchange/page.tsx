import { ExchangeRequestScene } from '@app/scenes/account/blocks/exchange-request'
import {
  getCaseOrder,
  getReplacementVariants,
  type ReplacementVariantView,
} from '@paakd/actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound } from 'next/navigation'

interface PageParams {
  params: Promise<{ lang: string; orderId: string }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('titles.exchangeRequest') }
}

/**
 * Everything the shop will swap into: the other variants of every product on
 * the order. `ExchangeFlow` filters that list client-side as the customer
 * types, so it is gathered once here rather than per keystroke.
 */
async function replacementsFor(
  productIds: string[],
  currency: string
): Promise<ReplacementVariantView[]> {
  const byVariant = new Map<string, ReplacementVariantView>()
  for (const productId of productIds) {
    const result = await getReplacementVariants({ productId, currency })
    if (result.status !== 'success') continue
    for (const variant of result.value)
      byVariant.set(variant.variantId, variant)
  }
  return Array.from(byVariant.values())
}

export default async function ExchangePage({ params }: PageParams) {
  const { lang, orderId } = await params

  const order = await getCaseOrder(orderId)
  if (order.status === 'failed') notFound()

  const productIds = Array.from(
    new Set(order.value.lines.map(line => line.productId).filter(Boolean))
  )
  const replacements = await replacementsFor(productIds, order.value.currency)

  // SF 16 task 9: the account shell is the page's container.
  return (
    <ExchangeRequestScene
      lang={lang}
      order={order.value}
      replacements={replacements}
    />
  )
}
