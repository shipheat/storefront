/**
 * cancellation-refusal.ts — B451: a refused cancellation request in words.
 *
 * The server refuses a request with a reason code in its message
 * (`domain/order/cancellation_request.go`): `already_shipped` (a parcel left —
 * a return is the way), `already_delivered` (a download, gift card, service or
 * collection was handed over) and `order_closed`. The forms showed that
 * message as it came, so a shopper read "cancellation refused:
 * already_shipped" — for a gift card that had been delivered by email.
 */

/** The sentence each refusal is said in, from the page's locale. */
export interface CancellationRefusalSentences {
  shipped: string
  delivered: string
  closed: string
}

const CODES = [
  ['already_shipped', 'shipped'],
  ['already_delivered', 'delivered'],
  ['order_closed', 'closed'],
] as const

/**
 * refusalSentence answers the sentence for the reason a refusal carries;
 * anything else is kept as it came (an action's own sentence), or the
 * fallback when there is nothing.
 */
export function refusalSentence(
  reason: string | undefined,
  sentences: CancellationRefusalSentences | undefined,
  fallback: string
): string {
  const found = sentences
    ? CODES.find(([code]) => reason?.includes(code))
    : undefined
  if (found && sentences) return sentences[found[1]]
  return reason || fallback
}
