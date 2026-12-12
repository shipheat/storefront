import { problemChooserLabels } from '@app/scenes/account/case-labels'
import {
  problemOptions,
  toProblemChoices,
} from '@app/scenes/account/problem-chooser'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import { returnEligibility } from '@paakd/actions'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  ProblemChooser,
} from '@paakd/design'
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
    title: t('titles.problem'),
    robots: { index: false, follow: false },
  }
}

/**
 * "Problem with this order?" (SF 8 task 5, scope §3). One read — the server's
 * eligibility answer — decides which answers lead somewhere and which say why
 * not; the chooser table decides where. Somebody else's order is not found.
 */
export default async function ProblemPage({ params }: PageParams) {
  const { lang, orderId } = await params
  const base = `/${lang}/account/orders/${encodeURIComponent(orderId)}`

  const eligibility = await returnEligibility(orderId)
  if (eligibility.status === 'failed') {
    if (eligibility.notSignedIn) {
      redirect(loginWithReturnPath(lang, `${base}/problem`))
    }
    notFound()
  }

  const { t } = createTranslation('returns')
  const words = problemChooserLabels(t)
  // SF 16 task 9: the way back is a breadcrumb, and the chooser is DS 24's.
  return (
    <div className="flex flex-col gap-6">
      <Breadcrumb aria-label={t('problem.breadcrumb')}>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href={base}>
              {t('problem.crumbOrder')}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{words.chooser.heading}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <ProblemChooser
        options={toProblemChoices(
          problemOptions(base, eligibility.value),
          words
        )}
        labels={words.chooser}
      />
    </div>
  )
}
