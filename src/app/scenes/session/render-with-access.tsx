import type { CustomerAccess } from '@paakd/actions'
import { render, type RenderOptions } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'

import { AccessProvider } from './access'

/**
 * A signed-in customer holding what the seed grants every customer
 * (`abilities.golden.json`'s `customer`), for specs of the account's controls.
 */
export const CUSTOMER_ACCESS = {
  kind: 'customer',
  abilities: {
    subjectKind: 'customer',
    role: '',
    scopes: ['customer:lookup', 'customer:read'],
    triples: [
      'enterprise|membership:customer:cart|read',
      'enterprise|membership:customer:cart|write',
      'enterprise|membership:customer:get-profile:basic|allow',
      'enterprise|membership:customer:loyalty|read',
      'enterprise|membership:customer:loyalty|write',
    ],
    storeIds: [],
    policyVersion: '1',
  },
} satisfies Extract<CustomerAccess, { kind: 'customer' }>

/**
 * RTL's `render` inside an `AccessProvider` (SF 12 task 2): a control gated
 * on `requires.ts` needs one, as it has under the locale layout. Defaults to
 * a customer; pass `{ kind: 'support' }` or a bare snapshot to see a refusal.
 */
export function renderWithAccess(
  ui: ReactElement,
  options: Omit<RenderOptions, 'wrapper'> & { access?: CustomerAccess } = {}
) {
  const { access = CUSTOMER_ACCESS, ...rest } = options
  return render(ui, {
    ...rest,
    wrapper: ({ children }: { children: ReactNode }) => (
      <AccessProvider access={access}>{children}</AccessProvider>
    ),
  })
}
