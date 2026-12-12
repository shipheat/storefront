'use server'

import { accountBookings } from '@app/lib/flags'
import { claimWaitlistOffer } from '@paakd/actions'
import type { Route } from 'next'
import { notFound, redirect } from 'next/navigation'

/**
 * claim-actions.ts — "Claim my place" on `/[lang]/bookings/claim` (SF 6
 * task 6, design §3 "Waitlist").
 *
 * The claim is a form post, never the page's render: claiming may create the
 * shopper's cart, and a cart cookie can only be written from an action (B140);
 * and a link in an email is fetched by mail scanners, which must not take the
 * seat into a cart nobody owns. The seat lands in the cart, held, and the
 * shopper is taken there; anything else goes back to the claim page, which
 * says what happened.
 */

/** A path segment `/[lang]/…` can safely be built from. */
const safeLang = (lang: string) =>
  /^[a-z]{2}(?:-[A-Z]{2})?$/.test(lang) ? lang : 'en-GB'

export async function claimWaitlistSeat(
  lang: string,
  form: FormData
): Promise<void> {
  if (!(await accountBookings())) notFound()
  const locale = safeLang(lang)
  const raw = form.get('token')
  const token = typeof raw === 'string' ? raw.trim() : ''
  const claimed = await claimWaitlistOffer(token)
  if (claimed.ok) redirect(`/${locale}/cart` as Route)

  const query = new URLSearchParams({ problem: claimed.reason })
  // Signing in comes back to this same offer, so the token rides along.
  if (claimed.reason === 'sign_in_required' && token) query.set('token', token)
  redirect(`/${locale}/bookings/claim?${query.toString()}` as Route)
}
