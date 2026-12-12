import { AccountOrderDetail } from '@app/scenes/account/account-order-detail'
import { canonicalAccountPath } from '@app/scenes/account/canonical-id'
import { casesListLabels } from '@app/scenes/account/case-labels'
import { toReturnListItems } from '@app/scenes/account/case-list'
import { OrderEditDecision } from '@app/scenes/account/blocks/order-edit-decision'
import {
  afterSale,
  customerOrderActions,
  toOrderDetail,
  toOrderEditDecision,
  type WireFulfillment,
  type WireOrder,
  type WireOrderEditDecision,
} from '@app/scenes/account/order-adapters'
import { orderDetailLabels } from '@app/scenes/account/order-labels'
import { toTransferView } from '@app/scenes/account/order-transfer'
import { reorderLabels } from '@app/scenes/account/reorder-labels'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { ReceiptButton } from '@app/scenes/payment/receipt-button'
import { accountOrderSnapshot } from '@app/scenes/extensions/account-order'
import { UIHost } from '@app/scenes/extensions/ui/ui-host'
import { loadStorefrontUIPlan } from '@app/scenes/extensions/ui-plan'
import {
  receiptAvailable,
  receiptLabels,
  taxDocumentLabels,
} from '@app/scenes/payment/receipt'
import { TaxDocuments } from '@app/scenes/payment/tax-documents'
import {
  readTransferPayment,
  transferLabels,
} from '@app/scenes/payment/transfer-payment'
import {
  listCheckoutPaymentProviders,
  listMyReturns,
  myOrder,
  myOrderEdit,
} from '@paakd/actions'
import {
  AccountCaseList,
  AmountDuePanel,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  TransferInstructions,
} from '@paakd/design'
import type { Metadata, Route } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound, redirect } from 'next/navigation'

interface PageProps {
  params: Promise<{ lang: string; orderId: string }>
  searchParams: Promise<{ edit?: string }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('titles.order'), robots: { index: false, follow: false } }
}

/**
 * One of the customer's orders (SF 3 task 4, Baymard A2/A3): DS 18's
 * `OrderDetail` with its status, deliveries, scans and window, the
 * cancellation request, and one "Problem with this order?" entry (SF 8): the
 * chooser that routes to a return, an exchange or a claim.
 *
 * `GetMyOrder` reports another customer's order as not found, and so does
 * this page — the same answer as an id that does not exist.
 * "Order these again" lands on the cart (task 10, Baymard A4). SF 19 task 8:
 * the order's returns, each linking to its own page.
 */
export default async function OrderPage({ params, searchParams }: PageProps) {
  const [{ lang, orderId: asked }, query] = await Promise.all([
    params,
    searchParams,
  ])
  // B478: the order's one URL is by its JSON id; any other spelling moves there.
  const canonical = canonicalAccountPath(lang, 'order', asked)
  if (!canonical) notFound()
  if (canonical.moved) {
    redirect(
      (query.edit
        ? `${canonical.path}?edit=${encodeURIComponent(query.edit)}`
        : canonical.path) as never
    )
  }
  const orderId = canonical.id
  const [owned, requestedEdit, paymentProviders, returns] = await Promise.all([
    myOrder(orderId),
    query.edit ? myOrderEdit(query.edit) : undefined,
    query.edit ? listCheckoutPaymentProviders() : undefined,
    listMyReturns({ orderId }),
  ])

  const base = `/${lang}/account/orders/${encodeURIComponent(orderId)}`
  if (!owned.ok) {
    if (owned.reason === 'not_signed_in') {
      redirect(loginWithReturnPath(lang, base))
    }
    notFound()
  }

  // SF 16 tasks 08/09 merge: with the language, the lines link straight to
  // Its ID-only snapshot retains the selected variant through the legacy redirect.
  const detail = toOrderDetail(
    owned.order as WireOrder,
    owned.fulfillments as WireFulfillment[],
    lang
  )
  const order = { ...detail, actions: customerOrderActions(detail) }
  const edit =
    requestedEdit?.ok && requestedEdit.edit
      ? toOrderEditDecision(requestedEdit.edit as WireOrderEditDecision)
      : undefined
  const providers = paymentProviders?.ok ? paymentProviders.providers : []
  const { t } = createTranslation('orders')
  const { t: tPayments } = createTranslation('payments')
  const { t: tReturns } = createTranslation('returns')
  // SF 10 task 2: an order awaiting a bank transfer says how to pay it, and
  // offers paying online instead.
  const wire = owned.order as WireOrder
  const transfer = await readTransferPayment({
    lang,
    orderId: wire.id,
    token: wire.payToken,
    awaitingPayment: Boolean(wire.paymentDueAt),
  })
  const offered = afterSale(order)
  const payment = transfer ? toTransferView(transfer) : undefined
  const words = transferLabels(tPayments)
  const region = lang.split('-')[1]?.toUpperCase() ?? ''
  const extensionPlan = await loadStorefrontUIPlan({
    locale: lang,
    currency: wire.currencyCode?.toUpperCase() || 'EUR',
    region,
  })

  return (
    <div className="flex flex-col gap-8">
      {/* SF 16 task 9: the way back is a breadcrumb; the transfer is DS 24's
          block (or, with no bank details to quote, the amount still due). */}
      <Breadcrumb aria-label={t('detail.breadcrumb')}>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href={`/${lang}/account/orders`}>
              {t('detail.back')}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>
              {t('list.order').replaceAll('{number}', order.number)}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {payment?.kind === 'instructions' ? (
        <TransferInstructions
          model={payment.model}
          locale={lang}
          paid={payment.paid}
          {...(payment.payHref ? { payHref: payment.payHref } : {})}
          labels={{
            heading: words.heading,
            intro: words.intro,
            payee: words.accountHolder,
            iban: words.iban,
            bic: words.bic,
            bankName: words.bankName,
            reference: words.reference,
            amount: words.amount,
            dueBy: words.dueBy,
            useReference: words.useReference,
            payOnline: words.payOnline,
            paid: words.paid,
            copy: t('detail.copy'),
            copied: t('detail.copied'),
          }}
        />
      ) : null}
      {payment?.kind === 'due' ? (
        <AmountDuePanel
          model={payment.model}
          locale={lang}
          {...(payment.payHref ? { payHref: payment.payHref } : {})}
          labels={{
            due: t('detail.amountDue'),
            pay: words.payOnline,
            payUnavailable: t('detail.payUnavailable'),
          }}
        />
      ) : null}
      <AccountOrderDetail
        order={order}
        locale={lang}
        labels={orderDetailLabels(t)}
        requestFailed={t('detail.requestFailed')}
        refusals={{
          shipped: t('detail.refusedShipped'),
          delivered: t('detail.refusedDelivered'),
          closed: t('detail.refusedClosed'),
        }}
        cartHref={`/${lang}/cart` as Route}
        reorderLabels={reorderLabels(t)}
        {...(offered ? { claimHref: `${base}/problem` as Route } : {})}
        {...(detail.taxBreakdown
          ? {
              // Integrate-tax-providers task 30: the frozen breakdown the
              // order was accepted with, and its VAT documents.
              taxBreakdown: detail.taxBreakdown,
              ...(wire.id
                ? {
                    taxDocuments: (
                      <TaxDocuments
                        selector={{ orderId: wire.id }}
                        labels={taxDocumentLabels(tPayments)}
                      />
                    ),
                  }
                : {}),
            }
          : {})}
      />
      {/* SF 10 task 4: the receipt, asked for on the click. */}
      {wire.id && receiptAvailable(wire.paymentStatus) ? (
        <ReceiptButton
          selector={{ orderId: wire.id }}
          labels={receiptLabels(tPayments)}
        />
      ) : null}
      {returns.status === 'success' && returns.value.length > 0 ? (
        <section data-testid="order-returns">
          <AccountCaseList
            headingLevel="h3"
            items={toReturnListItems(
              lang,
              order.number,
              returns.value,
              tReturns
            )}
            locale={lang}
            labels={{
              ...casesListLabels(tReturns).list,
              heading: t('detail.returns'),
            }}
          />
        </section>
      ) : null}
      {edit && edit.orderId === order.id ? (
        <OrderEditDecision edit={edit} providers={providers} />
      ) : null}
      {extensionPlan ? (
        <UIHost
          plan={extensionPlan}
          target="account.order.after"
          context={{
            cart: null,
            delivery: null,
            attributes: {},
            order: accountOrderSnapshot(detail, wire),
          }}
        />
      ) : null}
    </div>
  )
}
