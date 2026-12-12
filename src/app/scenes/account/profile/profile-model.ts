import type { MarketingPreferencesView } from '@paakd/actions'
import type { CustomerProfileModel } from '@paakd/design'

/**
 * The wire profile (`customers/v1 Profile`) → `ProfileForm`'s model. Kept out
 * of the client scene so the server page can call it. The marketing switch is
 * the email channel of `GetMyPreferences` (SF 19 task 2); unread, it is off.
 */
export function toProfileModel(
  profile: {
    firstName?: string
    lastName?: string
    email?: string
    phone?: string
    gender?: string
  },
  preferences?: MarketingPreferencesView
): CustomerProfileModel {
  return {
    firstName: profile.firstName ?? '',
    lastName: profile.lastName ?? '',
    email: profile.email ?? '',
    ...(profile.phone ? { phone: profile.phone } : {}),
    ...(profile.gender === 'male' ||
    profile.gender === 'female' ||
    profile.gender === 'other'
      ? { gender: profile.gender }
      : {}),
    acceptsMarketing: preferences?.email_marketing ?? false,
  }
}
