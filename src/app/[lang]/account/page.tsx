import { toProfileModel } from '@app/scenes/account/profile/profile-model'
import { ProfileScene } from '@app/scenes/account/profile/profile-scene'
import { UIHost } from '@app/scenes/extensions/ui/ui-host'
import { loadStorefrontUIPlan } from '@app/scenes/extensions/ui-plan'
import { getCustomerProfile, getMyPreferences } from '@paakd/actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { redirect } from 'next/navigation'

interface PageParams {
  params: Promise<{
    lang: string
  }>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return {
    title: t('navLabel'),
  }
}

/**
 * `/account` — the customer's profile on DS 6's `ProfileForm` (SF Phase 3,
 * task 5). The profile is the request's one `Customer.Profile` read (Phase
 * 79), shared with the header and the layout.
 */
export default async function AccountPage(props: PageParams) {
  const { lang } = await props.params

  // SF 19 task 2: the marketing switch is the stored email channel; a failed
  // read leaves it off, and an untouched switch is not sent back.
  const [profile, preferences] = await Promise.all([
    getCustomerProfile(),
    getMyPreferences(),
  ])

  if (profile.isErr()) {
    // Not permanent: whether a visitor is signed in changes by the minute.
    redirect(`/${lang}/sign-in`)
  }

  const region = lang.split('-')[1]?.toUpperCase() ?? ''
  const extensionPlan = await loadStorefrontUIPlan({
    locale: lang,
    currency: 'EUR',
    region,
  })

  // SF 16 task 9: the account shell is the page's container.
  return (
    <>
      <ProfileScene
        profile={toProfileModel(
          profile.value,
          preferences.ok ? preferences.preferences : undefined
        )}
      />
      {extensionPlan ? (
        <UIHost plan={extensionPlan} target="account.overview.after" />
      ) : null}
    </>
  )
}
