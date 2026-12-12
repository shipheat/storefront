import { hosted } from '@app/lib/hosted'
import type { Route } from 'next'
import { redirect } from 'next/navigation'

/** Data export and account deletion stay on the protected hosted account. */
export default async function PreferencesPage({
  params,
}: {
  params: Promise<{ lang: string }>
}) {
  const { lang } = await params
  redirect(hosted('/account/preferences', lang) as Route)
}
