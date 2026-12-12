import { ExchangeDetail } from '@app/scenes/account/blocks/case-detail'
import { canonicalAccountPath } from '@app/scenes/account/canonical-id'
import { exchangePayPath } from '@app/scenes/account/exchange-pay-path'
import { payable } from '@app/scenes/payment/payable'
import { exchangePayment, getCaseOrder, getExchange } from '@paakd/actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound, redirect } from 'next/navigation'

interface PageParams {
  params: Promise<{ lang: string; exchangeId: string }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('titles.exchange') }
}

export default async function ExchangeStatusPage({ params }: PageParams) {
  const { lang, exchangeId: asked } = await params
  // B478: the exchange's one URL is by its JSON id; any other spelling moves there.
  const canonical = canonicalAccountPath(lang, 'exchange', asked)
  if (!canonical) notFound()
  if (canonical.moved) redirect(canonical.path as never)
  const exchangeId = canonical.id

  const exchange = await getExchange(exchangeId)
  if (exchange.status === 'failed') notFound()

  // The exchange row names its order but not its number or currency; both are
  // things the customer reads, so the order is fetched alongside it.
  const order = await getCaseOrder(exchange.value.orderId)
  const orderNumber =
    order.status === 'success'
      ? order.value.orderNumber
      : exchange.value.orderId
  const currency = order.status === 'success' ? order.value.currency : 'GBP'

  // SF 21 (W20): "Pay the difference" opens the exchange's own pay step
  // (Phase 122's customer RPCs). It is offered only while the upcharge is owed
  // and the shop has a way this app can take it; otherwise the page states the
  // amount due without a dead link.
  const waiting =
    exchange.value.status === 'pending_payment' &&
    exchange.value.outcome === 'upcharge'
  const owed = waiting ? await exchangePayment(exchange.value.id) : undefined
  const payHref =
    owed?.ok && !owed.value.paid && owed.value.methods.some(m => payable(m))
      ? exchangePayPath(lang, exchange.value.id)
      : undefined

  // SF 16 task 9: the account shell is the page's container.
  return (
    <ExchangeDetail
      lang={lang}
      exchange={exchange.value}
      orderNumber={orderNumber}
      currency={currency}
      {...(payHref ? { payHref } : {})}
    />
  )
}
