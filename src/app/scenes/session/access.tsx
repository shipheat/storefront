'use client'

import type { CustomerAccess } from '@paakd/actions'
import { AbilityProvider, DisabledReason } from '@paakd/design'
import createTranslation from 'next-translate/createTranslation'
import {
  createContext,
  useContext,
  type ReactElement,
  type ReactNode,
} from 'react'

import {
  decide,
  type Decision,
  type RefusedBecause,
  type StorefrontAction,
} from './requires'

/**
 * access.tsx — SF 12 task 2: the shopper's access, seeded once by the locale
 * layout (`getCustomerAccess`, from the session: no request) and read by any
 * control below it. Nothing here
 * fetches: a control the shopper may not use is hidden or disabled before it
 * can make a request, and the server still refuses it if it were made.
 *
 * DS 21's `AbilityProvider` is mounted with the same snapshot, so a design
 * system block that gates with `Can` answers the same way.
 */

const AccessContext = createContext<CustomerAccess | undefined>(undefined)

export function AccessProvider({
  access,
  children,
}: {
  access: CustomerAccess
  children: ReactNode
}) {
  const snapshot =
    access.kind === 'customer' ? (access.abilities ?? undefined) : undefined
  return (
    <AccessContext.Provider value={access}>
      <AbilityProvider snapshot={snapshot}>{children}</AbilityProvider>
    </AccessContext.Provider>
  )
}

/** The seeded access; a page rendered without one is a guest's. */
export function useAccess(): CustomerAccess {
  return useContext(AccessContext) ?? { kind: 'guest' }
}

export type RequirementAnswer =
  | { allowed: true }
  | { allowed: false; because: RefusedBecause; reason: string }

/** Whether the shopper may take the action, with the reason when not. */
export function useRequirement(action: StorefrontAction): RequirementAnswer {
  const { t } = createTranslation('common')
  const decision: Decision = decide(useAccess(), action)
  if (decision.allowed) return decision
  return {
    ...decision,
    reason: t(`access.refused.${decision.because}`),
  }
}

/**
 * Why a signed-in shopper may not take the action, or `undefined`. A guest's
 * refusal is left out on purpose: controls that already send a guest to sign
 * in keep doing so, and this answers only what signing in would not fix — a
 * support view, or abilities the server did not grant.
 */
export function useSignedInRefusal(
  action: StorefrontAction
): string | undefined {
  const answer = useRequirement(action)
  return !answer.allowed && answer.because !== 'signed-out'
    ? answer.reason
    : undefined
}

/**
 * Renders its control when the shopper may take the action. Otherwise `hide`
 * renders nothing — or, with `explain`, the reason in its place — and
 * `disable` renders the control disabled with its reason (DS 21's
 * `DisabledReason`: focusable, described, a press does nothing).
 */
export function Requires({
  action,
  mode,
  explain = false,
  children,
}: {
  action: StorefrontAction
  mode: 'hide' | 'disable'
  /** In `hide` mode, say why instead of rendering nothing. */
  explain?: boolean
  /** In `disable` mode, exactly one control. */
  children: ReactElement
}) {
  const answer = useRequirement(action)
  if (answer.allowed) return children
  if (mode === 'disable') {
    return <DisabledReason reason={answer.reason}>{children}</DisabledReason>
  }
  return explain ? (
    <p
      data-testid="requires-reason"
      className="text-body-sm text-muted-foreground"
    >
      {answer.reason}
    </p>
  ) : null
}
