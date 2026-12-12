import type { CustomerAccess } from '@paakd/actions'
import { abilityAllows, type AbilityRequirement } from '@paakd/design'

/**
 * requires.ts — what each storefront action needs before its control is
 * offered (SF Phase 12 task 2), the storefront twin of the merchant's
 * `_requires.ts`.
 *
 * One row per action, keyed `<module>.<action>` after the `@paakd/actions`
 * module and function. Each row answers three questions:
 *
 *  - `signedIn` — does it need a customer session at all?
 *  - `supportView` — may a staff member's support view (Phase 105) make the
 *    call? Read off the backend's allow-list,
 *    `interfaces/rpc/support_view_guard.go`: the basket and the wishlist are
 *    allowed, every other write is refused, and so are the reads that hand
 *    over a file or a secret (`ResolveDownload`, the data export).
 *  - `ability` — the resolved triple, where the seed has an object for it.
 *    Checked only once a snapshot reaches the storefront: the layout reads
 *    none today, because one `GetMyAbilities` per signed-in page broke the
 *    Phase 79 budget (D13); until Phase 97 carries abilities on the session
 *    refresh, such a row answers on the session alone.
 *    Where it has none the row names the gap in `policyGap` instead of
 *    inventing one; adding the object is a policy follow-up, not this table.
 *
 * Nothing here is a security boundary: the server enforces every call again.
 * The table exists so a shopper is never shown a door that is locked. It is
 * not a `'use server'` module (it exports a constant and sync helpers).
 */

export interface StorefrontRequirement {
  signedIn: boolean
  supportView: 'allowed' | 'refused'
  ability?: AbilityRequirement
  policyGap?: string
}

const NO_OBJECT = 'the seed has no customer object for this call'
const OWN_OBJECT =
  'the object is per customer (`…:<customer id>`) and the snapshot does not ' +
  'name its subject'

export const requires = {
  // LoyaltyService/RedeemPoints
  'loyalty.redeemPoints': {
    signedIn: true,
    supportView: 'refused',
    ability: { object: 'membership:customer:loyalty', action: 'write' },
  },
  // LoyaltyService/RedeemPoints, then CartService/ApplyGiftCard
  'credit.redeemPointsToCart': {
    signedIn: true,
    supportView: 'refused',
    ability: { object: 'membership:customer:loyalty', action: 'write' },
  },
  // CartService/ReorderToCart — on the support view's allow-list
  'reorder.reorderToCart': {
    signedIn: true,
    supportView: 'allowed',
    ability: { object: 'membership:customer:cart', action: 'write' },
  },
  // CustomerService/RequestMyOrderCancellation
  'order-cancellation.requestMyOrderCancellation': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // CustomerService/CreateMyReturn — the entry to the return flow
  'returns.createReturn': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // CustomerService/CreateMyClaim — the entry to the claim flow
  'exchange-claim.createClaim': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // CustomerService/CreateMyExchange — the entry to the exchange flow
  'exchange-claim.createExchange': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // CustomerService/ResolveDownload — a refused read: it hands over a file
  'downloads.resolveMyDownload': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // CustomerService/UpdateProfile
  'account.updateProfile': {
    signedIn: true,
    supportView: 'refused',
    policyGap: OWN_OBJECT,
  },
  // CustomerService/DeleteMyAccount
  'account.deleteMyAccount': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // CustomerService/RequestMyDataExport
  'account.requestMyDataExport': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // ReviewsService/CreateReview (and the photo upload that precedes it)
  'reviews.createReview': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // ReviewsService/UpdateMyReview
  'reviews.updateMyReview': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // ReviewsService/DeleteMyReview
  'reviews.deleteMyReview': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // ReviewsService/MarkReviewHelpful
  'reviews.markReviewHelpful': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // QuestionsService/AskQuestion — open to guests too (Phase 92)
  'questions.askQuestion': {
    signedIn: false,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
  // QuestionsService/MarkAnswerHelpful
  'questions.markAnswerHelpful': {
    signedIn: true,
    supportView: 'refused',
    policyGap: NO_OBJECT,
  },
} as const satisfies Record<string, StorefrontRequirement>

export type StorefrontAction = keyof typeof requires

/**
 * Why a control is not offered:
 *
 *  - `signed-out` — a guest; the control's own sign-in prompt is the answer;
 *  - `support-view` — the customer's to take, not the support view's;
 *  - `unavailable` — the abilities could not be loaded (absent means no);
 *  - `not-allowed` — loaded, and the requirement is not among them.
 */
export type RefusedBecause =
  | 'signed-out'
  | 'support-view'
  | 'unavailable'
  | 'not-allowed'

export type Decision =
  | { allowed: true }
  | { allowed: false; because: RefusedBecause }

const ALLOWED: Decision = { allowed: true }
const refused = (because: RefusedBecause): Decision => ({
  allowed: false,
  because,
})

/** Whether the shopper may take the action, and if not, why. */
export function decide(
  access: CustomerAccess | undefined,
  action: StorefrontAction
): Decision {
  const row: StorefrontRequirement = requires[action]
  const who = access ?? { kind: 'guest' as const }

  if (who.kind === 'guest') {
    return row.signedIn ? refused('signed-out') : ALLOWED
  }
  if (who.kind === 'support') {
    return row.supportView === 'allowed' ? ALLOWED : refused('support-view')
  }
  // D13: abilities not read (the layout makes no request) answer on the
  // session alone; read and failed answers no.
  if (!row.ability || who.abilities === undefined) return ALLOWED
  if (!who.abilities) return refused('unavailable')
  return abilityAllows(who.abilities, row.ability)
    ? ALLOWED
    : refused('not-allowed')
}
