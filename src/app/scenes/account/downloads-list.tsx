'use client'

import {
  DownloadList,
  type DownloadListLabels,
  type DownloadRowModel,
} from '@paakd/design'

import { useDownload, type DownloadRefusal } from './use-download'

export interface DownloadsListLabels extends Partial<DownloadListLabels> {
  /** What to say for each way a download can be refused. */
  resolve: Record<DownloadRefusal, string>
}

/**
 * The account's downloads with a working Download button (B205). The handler
 * is `useDownload`'s — the order confirmation shares it (SF 21) — so the link
 * is resolved on the click, one resolution at a time, and a shopper who may
 * not take a file is told why under a list with no button.
 */
export function DownloadsList({
  downloads,
  locale,
  labels,
  leave,
}: {
  downloads: DownloadRowModel[]
  locale: string
  labels: DownloadsListLabels
  /** Where the browser goes with the link; a spec passes a probe. */
  leave?: (_href: string) => void
}) {
  const { resolve, ...listLabels } = labels
  const download = useDownload(resolve, leave)

  return (
    <div className="flex flex-col gap-2">
      <DownloadList
        downloads={downloads}
        {...(download.onDownload ? { onDownload: download.onDownload } : {})}
        {...(download.busyGrantId ? { busyGrantId: download.busyGrantId } : {})}
        locale={locale}
        labels={listLabels}
      />
      {download.access.allowed ? null : (
        <p
          data-testid="requires-reason"
          className="text-body-sm text-muted-foreground"
        >
          {download.access.reason}
        </p>
      )}
      {download.refusal ? (
        <p role="alert" className="text-body-sm text-destructive">
          {download.refusal}
        </p>
      ) : null}
    </div>
  )
}
