import { listApplicableDocuments } from '@paakd/actions'
import type { ReactNode } from 'react'
import { toConsentRequest, withoutCookieNotice } from './adapters'
import { ConsentGateClient } from './consent-gate-client'

export interface ConsentGateSceneProps {
  children: ReactNode
}

/**
 * Puts a newly published required document in front of the shopper before
 * they can use their account.
 *
 * Fails **open**. When `listApplicableDocuments` fails there is no request to
 * gate on, and the children render ungated: a gate that fired on an RPC error
 * would be a shop nobody can use whenever its legal service is down — the
 * failure mode of a safety feature has to be the safe one for the shopper,
 * and being locked out of your own order history because a sidecar timed out
 * is not it. Nothing is recorded as accepted in that case; the gate simply
 * asks again on the next render that succeeds.
 *
 * The `cookies` document is left out on purpose. Cookie consent belongs to the
 * banner in the root layout, which remembers a decline in a local cookie that
 * the backend — and therefore this list — knows nothing about. Gating the
 * account on it would put a document the shopper has already refused back in
 * front of them, in a modal that cannot be dismissed, on every visit.
 */
export async function ConsentGateScene({ children }: ConsentGateSceneProps) {
  const applicable = await listApplicableDocuments({})
  const documents =
    applicable.status === 'success' ? withoutCookieNotice(applicable.value) : []

  return (
    <ConsentGateClient request={toConsentRequest(documents, 'account')}>
      {children}
    </ConsentGateClient>
  )
}
