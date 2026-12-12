import { notFound } from 'next/navigation'
import { accountBookings } from '@app/lib/flags'
import { Button, Container } from '@paakd/design'
import { loginWithReturnPath } from '@app/scenes/account/return-path'
import {
  claimLabels,
  isClaimProblem,
  type ClaimProblem,
} from '@app/scenes/booking/booked-line-labels'
import { claimWaitlistSeat } from '@app/scenes/booking/claim-actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'

interface Props {
  params: Promise<{ lang: string }>
  /** `token` from the offer mail; `problem` after a claim that did not land. */
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

/**
 * `/[lang]/bookings/claim` — a waitlist offer's link (SF 6 task 6, design §3
 * "Waitlist").
 *
 * The offer mail links here with the offer's token. The page does not claim
 * on render: it offers "Claim my place", a form post to `claimWaitlistSeat`,
 * which puts the held seat in the shopper's cart and takes them there. A
 * guest can claim — the token is the credential (D13, opened in task 6). An
 * offer that has gone, a link that does not work, or a failed claim comes
 * back here with `?problem=` and is said plainly; a session the backend
 * refused is offered a sign-in that returns to this offer.
 *
 * Per-shopper, so dynamic; and nothing a search engine should list.
 */
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

const one = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined

export default async function ClaimPage({ params, searchParams }: Props) {
  if (!(await accountBookings())) notFound()
  const { lang } = await params
  const query = await searchParams
  const token = one(query?.token)?.trim() ?? ''
  const asked = one(query?.problem)
  const problem: ClaimProblem | undefined = isClaimProblem(asked)
    ? asked
    : token
      ? undefined
      : 'invalid'
  const { t } = createTranslation('bookings')
  const labels = claimLabels(t)

  if (problem) {
    const words = labels.problems[problem]
    const signIn = problem === 'sign_in_required' && token
    return (
      <main data-testid="booking-claim-page" data-problem={problem}>
        <Container className="flex max-w-xl flex-col gap-4 py-12">
          <h1 className="text-h2">{words.title}</h1>
          <p className="text-body text-muted-foreground">{words.body}</p>
          <Button asChild className="self-start">
            <a
              data-testid="booking-claim-next"
              href={
                signIn
                  ? loginWithReturnPath(
                      lang,
                      `/${lang}/bookings/claim?token=${encodeURIComponent(token)}`
                    )
                  : `/${lang}`
              }
            >
              {signIn ? labels.signIn : labels.continue}
            </a>
          </Button>
        </Container>
      </main>
    )
  }

  return (
    <main data-testid="booking-claim-page">
      <Container className="flex max-w-xl flex-col gap-4 py-12">
        <h1 className="text-h2">{labels.title}</h1>
        <p className="text-body text-muted-foreground">{labels.intro}</p>
        <form action={claimWaitlistSeat.bind(null, lang)}>
          <input type="hidden" name="token" value={token} />
          <Button type="submit" size="lg" data-testid="booking-claim-submit">
            {labels.submit}
          </Button>
        </form>
      </Container>
    </main>
  )
}
