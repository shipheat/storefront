import { toLegalAcceptance } from '@app/scenes/legal/adapters'
import { listMyAcceptances } from '@paakd/actions'
import { LegalAcceptanceList } from '@paakd/design'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'

interface PageParams {
  params: Promise<{ lang: string }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return { title: t('titles.agreements') }
}

/**
 * Everything this customer has agreed to, newest first.
 *
 * A failed read renders the list's own empty state rather than throwing: the
 * page's job is to show a record, and "we could not reach it" is not a crash
 * the shopper can act on. It is also not a claim that they agreed to nothing —
 * the list says only what it was given, and the next render says more.
 */
export default async function AgreementsPage({ params }: PageParams) {
  const { lang } = await params
  // SF 17: the heading and the list's words are `account`'s.
  const { t } = createTranslation('account')

  const acceptances = await listMyAcceptances()
  const rows =
    acceptances.status === 'success'
      ? acceptances.value.map(toLegalAcceptance)
      : []

  // SF 16 task 9: inside the account shell, which draws the page's h1 and
  // its container.
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-h4">{t('agreements.heading')}</h2>
      <LegalAcceptanceList
        acceptances={rows}
        locale={lang}
        labels={{
          empty: t('agreements.empty'),
          version: t('agreements.version'),
          agreedOn: t('agreements.agreedOn'),
          declinedOn: t('agreements.declinedOn'),
          source: t('agreements.source'),
          declined: t('agreements.declined'),
          outdated: t('agreements.outdated'),
          outdatedLink: t('agreements.outdatedLink'),
          terms: t('agreements.terms'),
          privacy: t('agreements.privacy'),
          returns: t('agreements.returns'),
          cookies: t('agreements.cookies'),
          newsletter: t('agreements.newsletter'),
          custom: t('agreements.custom'),
        }}
      />
    </section>
  )
}
