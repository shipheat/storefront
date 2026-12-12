'use client'

import { resolveMyDownload, type ResolveMyDownloadResult } from '@paakd/actions'
import { useState } from 'react'

import { useRequirement, type RequirementAnswer } from '../session/access'

export type DownloadRefusal = Extract<
  ResolveMyDownloadResult,
  { ok: false }
>['reason']

const leaveByLoad = (href: string) => window.location.assign(href)

export interface UseDownload {
  /** Absent when the shopper may not download: a guest, a support view. */
  onDownload?: (_grantId: string) => void
  /** The grant being resolved, while it is. */
  busyGrantId?: string
  /** Why the last download was refused, in the shop's words. */
  refusal?: string
  /** Whether the shopper may download, with the reason when not. */
  access: RequirementAnswer
}

/**
 * The Download button's handler (B205), shared by the account's downloads and
 * the order confirmation (SF 21, W21). The link is resolved on the click —
 * never rendered ahead of it, never stored — and the browser is sent straight
 * to it, so the file downloads from the object store with the name the shop
 * gave it. One resolution at a time: each one counts a download against the
 * grant.
 *
 * SF 12 task 2: `ResolveDownload` hands over a file, which a support view may
 * not take (Phase 105). Without the permission there is no handler, and a row
 * without a handler offers no button.
 */
export function useDownload(
  /** What to say for each way a download can be refused. */
  resolve: Record<DownloadRefusal, string>,
  /** Where the browser goes with the link; a spec passes a probe. */
  leave: (_href: string) => void = leaveByLoad
): UseDownload {
  const [busyGrantId, setBusyGrantId] = useState<string>()
  const [refusal, setRefusal] = useState<string>()
  const access = useRequirement('downloads.resolveMyDownload')

  const download = async (grantId: string) => {
    if (busyGrantId) return
    setBusyGrantId(grantId)
    setRefusal(undefined)
    const answer = await resolveMyDownload(grantId)
    setBusyGrantId(undefined)
    if (answer.ok) {
      leave(answer.url)
      return
    }
    setRefusal(resolve[answer.reason])
  }

  return {
    access,
    ...(access.allowed
      ? { onDownload: (grantId: string) => void download(grantId) }
      : {}),
    ...(busyGrantId ? { busyGrantId } : {}),
    ...(refusal ? { refusal } : {}),
  }
}
