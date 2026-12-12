import {
  toLoyaltyAccount,
  toLoyaltyTransaction,
} from '@app/scenes/account/account-models'
import {
  NewerOlderPager,
  pageFromQuery,
} from '@app/scenes/account/orders-pager'
import { RedeemPoints } from '@app/scenes/account/redeem-points'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { getLoyaltyAccount, listLoyaltyTransactions } from '@paakd/actions'
import { accountLoyalty } from '@app/lib/flags'
import { PointsBalance, PointsLedger } from '@paakd/design'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { notFound, redirect } from 'next/navigation'

interface PageProps {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ page?: string | string[] }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('nav.loyalty'), robots: { index: false, follow: false } }
}

/**
 * The customer's points (SF 3 task 6): balance, ledger (paged in the URL) and
 * redemption into a gift-card voucher. Both reads run in parallel on the
 * server; redeeming answers with the new balance, so nothing is re-read.
 */
export default async function LoyaltyPage({ params, searchParams }: PageProps) {
  if (!(await accountLoyalty())) notFound()
  const [{ lang }, query] = await Promise.all([params, searchParams])
  const page = pageFromQuery(query.page)
  const [account, ledger] = await Promise.all([
    getLoyaltyAccount(),
    listLoyaltyTransactions({ page }),
  ])
  const base = `/${lang}/account/loyalty`
  if (!account.ok && account.reason === 'not_signed_in') {
    redirect(loginWithReturnPath(lang, base))
  }
  const { t } = createTranslation('loyalty')
  const href = (target: number) =>
    target > 1 ? `${base}?page=${target}` : base

  return (
    <section data-testid="account-loyalty" className="flex flex-col gap-6">
      <h2 className="text-h4">{t('heading')}</h2>
      {account.ok ? (
        <>
          <PointsBalance
            account={toLoyaltyAccount(account.account)}
            locale={lang}
            labels={{ heading: t('heading') }}
          />
          {account.account.enabled && account.account.pointsBalance > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-h5">{t('redeem.heading')}</h3>
              <RedeemPoints
                balance={account.account.pointsBalance}
                // The loyalty API gives a customer no points-to-money rate, so
                // the field's labels leave the amount out and this code only
                // satisfies its formatter (DEVIATIONS DB6).
                currency="XXX"
                locale={lang}
                labels={{
                  field: {
                    field: t('redeem.field'),
                    balance: t('redeem.balance'),
                    useAll: t('redeem.useAll'),
                    submit: t('redeem.submit'),
                    tooMany: t('redeem.tooMany'),
                  },
                  done: t('redeem.done'),
                  failed: t('redeem.failed'),
                }}
              />
            </div>
          ) : null}
        </>
      ) : (
        <p
          role={account.reason === 'no_account' ? undefined : 'alert'}
          className="text-body-sm text-muted-foreground"
        >
          {account.reason === 'no_account' ? t('noAccount') : t('failed')}
        </p>
      )}
      {ledger.ok && account.ok ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-h5">{t('ledger')}</h3>
          <PointsLedger
            transactions={ledger.transactions.map(toLoyaltyTransaction)}
            locale={lang}
            labels={{
              empty: t('entries.empty'),
              pending: t('entries.pending'),
              reversed: t('entries.reversed'),
              order: t('entries.order'),
            }}
          />
          <NewerOlderPager
            page={ledger.page}
            hasMore={ledger.hasMore}
            hrefForPage={href}
            testId="loyalty-pagination"
            labels={{
              pagination: t('ledger'),
              newer: t('newer'),
              older: t('older'),
            }}
          />
        </div>
      ) : null}
    </section>
  )
}
