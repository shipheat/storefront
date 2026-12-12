import { lookupRaffleOffer } from '@paakd/actions'
import { ClaimScene } from '@app/scenes/hype/claim-scene'

interface Props {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ token?: string; event?: string }>
}

/**
 * `/[lang]/hype/claim?token=` — where a raffle win's email lands (DS Phase 10).
 * `/[lang]/hype/claim?event=` — where the product page's "you won" sends a
 * signed-in winner (B304): the win is theirs by their sign-in, so the event is
 * all the link needs. A link with a token is the email's, and the token wins.
 *
 * The win is resolved on the server, so the page renders it rather than
 * flashing a shell and then asking for it. A link that resolves to nothing —
 * spent, wrong, past its window, or an event this shopper did not win (or a
 * shopper who is not signed in) — renders the dead-link state; the shopper
 * cannot fix a link, so they are never given a button that would fail.
 */
export default async function HypeClaimPage({ params, searchParams }: Props) {
  const [{ lang }, { token, event }] = await Promise.all([params, searchParams])
  const lookup = token
    ? await lookupRaffleOffer({ token })
    : event
      ? await lookupRaffleOffer({ eventId: event })
      : undefined

  return (
    <div data-testid="hype-claim-page">
      <ClaimScene
        token={token ?? ''}
        {...(!token && event ? { eventId: event } : {})}
        locale={lang}
        offer={
          lookup?.status === 'success'
            ? {
                eventId: lookup.value.eventId,
                variantId: lookup.value.variantId,
                status: lookup.value.status,
                offerExpiresAt: lookup.value.offerExpiresAt,
              }
            : null
        }
      />
    </div>
  )
}
