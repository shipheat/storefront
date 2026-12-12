'use client'

import {
  createClaim,
  uploadClaimEvidence,
  type CaseOrder,
  type ClaimTypeCode,
  type EvidenceFile,
} from '@paakd/actions'
import { ClaimForm, Media, type ClaimRequest } from '@paakd/design'
import type { Route } from 'next'
import useTranslation from 'next-translate/useTranslation'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toReturnableLines } from '../entities/exchange-claim'

const FALLBACK_LOCALE = 'en-GB'

/** A PDF has no thumbnail to draw, so the preview names it instead. */
function isImage(file: EvidenceFile): boolean {
  return !/\.pdf($|\?)/i.test(file.name || file.assetUrl)
}

export interface ClaimRequestSceneProps {
  lang: string
  order: CaseOrder
  /** SF 8: what the shopper told the chooser ("arrived damaged"). */
  defaultType?: ClaimTypeCode
}

/**
 * A delivery or quality claim. The design system's `ClaimForm` asks what went
 * wrong and collects the files; this scene owns the two things that reach a
 * server — the multipart upload, and the create — and shows what has been
 * attached so the customer can see their evidence before they send it.
 */
export function ClaimRequestScene({
  lang,
  order,
  defaultType,
}: ClaimRequestSceneProps) {
  const { t, lang: providerLang } = useTranslation('returns')
  const router = useRouter()
  const locale = lang || providerLang || FALLBACK_LOCALE

  const [evidence, setEvidence] = useState<EvidenceFile[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  /**
   * `ClaimForm` wants one id back per file and treats a rejection as "that
   * file could not be uploaded", so a failed upload throws here on purpose:
   * it is the component's contract, not an escaped error.
   */
  const upload = async (file: File): Promise<string> => {
    const form = new FormData()
    form.append('files', file)
    const uploaded = await uploadClaimEvidence(form)
    if (uploaded.status === 'failed' || uploaded.value.length === 0) {
      throw new Error(
        uploaded.status === 'failed' ? uploaded.reason : 'upload failed'
      )
    }
    const first = uploaded.value[0]!
    setEvidence(current => [...current, first])
    return first.fileId
  }

  const submit = async (request: ClaimRequest) => {
    setBusy(true)
    setError(undefined)

    const created = await createClaim({
      orderId: order.id,
      claimType: request.claimType as ClaimTypeCode,
      ...(request.note ? { note: request.note } : {}),
      evidenceFileIds: request.evidenceFileIds,
      ...(request.affectedLineItemId
        ? { affectedLineItemId: request.affectedLineItemId }
        : {}),
      quantity: request.quantity,
    })

    if (created.status === 'failed') {
      setBusy(false)
      setError(created.reason)
      return
    }

    router.push(`/${lang}/account/claims/${created.value.id}` as Route)
  }

  return (
    <div className="flex flex-col gap-6">
      <ClaimForm
        lines={toReturnableLines(order)}
        locale={locale}
        busy={busy}
        onUpload={upload}
        {...(defaultType ? { defaultType } : {})}
        onSubmit={request => void submit(request)}
        labels={{
          heading: t('claim.heading'),
          type: t('claim.type'),
          notReceived: t('claim.types.notReceived'),
          notReceivedHint: t('claim.types.notReceivedHint'),
          defective: t('claim.types.defective'),
          defectiveHint: t('claim.types.defectiveHint'),
          wrongItem: t('claim.types.wrongItem'),
          wrongItemHint: t('claim.types.wrongItemHint'),
          line: t('claim.line'),
          quantity: t('claim.quantity'),
          note: t('claim.note'),
          evidence: t('claim.evidence'),
          evidenceHint: t('claim.evidenceHint'),
          submit: t('claim.submit'),
          busy: t('claim.busy'),
          noNote: t('claim.noNote'),
          noLine: t('claim.noLine'),
          uploadFailed: t('claim.uploadFailed'),
        }}
      />

      {evidence.length > 0 ? (
        <section
          data-testid="claim-evidence-preview"
          className="flex flex-col gap-2"
        >
          <h3 className="text-body font-medium">
            {t('claim.evidencePreview')}
          </h3>
          <ul className="flex flex-wrap gap-3">
            {evidence.map(file => (
              <li
                key={file.fileId}
                className="flex w-28 flex-col gap-1 text-caption"
              >
                {isImage(file) ? (
                  // SF 16 task 9: the design system's `Media`, as the review
                  // form previews its uploaded photos.
                  <Media
                    image={{
                      src: file.assetUrl,
                      alt: file.name,
                      width: 112,
                      height: 84,
                    }}
                    ratio="4/3"
                    sizes="112px"
                    className="rounded-md border border-border"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-20 w-full items-center justify-center rounded-md border border-border bg-muted text-caption"
                  >
                    {t('claim.pdf')}
                  </span>
                )}
                <span className="truncate">{file.name}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="text-body-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
