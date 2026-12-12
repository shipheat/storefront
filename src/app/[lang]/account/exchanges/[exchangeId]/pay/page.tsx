import { hosted } from '@app/lib/hosted'
import { canonicalAccountPath } from '@app/scenes/account/canonical-id'
import type { Route } from 'next'
import { notFound, redirect } from 'next/navigation'

/** Exchange upcharges are paid only on paakd's protected hosted page. */
export default async function ExchangePayPage({
  params,
}: {
  params: Promise<{ lang: string; exchangeId: string }>
}) {
  const { lang, exchangeId } = await params
  const canonical = canonicalAccountPath(lang, 'exchange', exchangeId)
  if (!canonical) notFound()
  redirect(hosted(`/account/exchanges/${canonical.id}/pay`, lang) as Route)
}
