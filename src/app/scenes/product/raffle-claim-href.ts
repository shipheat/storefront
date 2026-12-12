import type { VariantHype } from '@paakd/design'

/**
 * Where the product page's "you won" sends a signed-in winner (B304): the
 * claim page, by the raffle's event. Only a raffle answers with the reader's
 * own hold once its draw has made one (`my_claim`, SF 22 W30), and only a
 * signed-in read carries one, so a guest and a shopper who did not win get no
 * link. A drop's hold is already a cart line, not a win to claim.
 *
 * Pure, and kept apart from the server-only `hype.ts` so the page and its
 * specs use the real thing.
 */
export function raffleClaimHref(
  lang: string,
  hype: readonly VariantHype[]
): string | undefined {
  const won = hype.find(
    variant => variant.kind === 'raffle' && variant.myClaim !== undefined
  )
  return won
    ? `/${lang}/hype/claim?event=${encodeURIComponent(won.eventId)}`
    : undefined
}
