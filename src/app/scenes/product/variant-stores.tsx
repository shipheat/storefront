'use client'

import * as React from 'react'

import {
  StoreAvailability,
  type PickupLocationSummaryModel,
  type StoreAvailabilityState,
} from '@paakd/design'

import useTranslation from 'next-translate/useTranslation'

import { storeAvailabilityLabels } from '../checkout/fulfilment-labels'
import { variantStores } from './store-availability'

/**
 * variant-stores.tsx — the buy box's "check store availability" (SF Phase 5,
 * task 3; Baymard C17's product-page half).
 *
 * Nothing is asked for until the shopper opens the disclosure, and then once
 * per variant: the answers are kept here, so going back to a variant already
 * looked at asks nothing (the same arrangement as `VariantDeliveryPromise`
 * beside it, and the reason a client cache in `@paakd/store` would be a second
 * place to keep one thing — `DEVIATIONS.md` D7).
 *
 * A shop with no collection store shows **nothing**: an empty disclosure
 * offering to check stores that do not exist is worse than no offer. A lookup
 * that failed says so, because "none of our stores has this" is a different
 * claim from "we could not check".
 */

type Answer =
  | { state: 'ready'; stores: PickupLocationSummaryModel[] }
  | { state: 'error' }

export interface VariantStoreAvailabilityProps {
  variantId: string | undefined
  locale: string
  /** The instant the open-now line is read at. */
  now: string
}

export function VariantStoreAvailability({
  variantId,
  locale,
  now,
}: VariantStoreAvailabilityProps) {
  const { t } = useTranslation('fulfilment')
  const [answers, setAnswers] = React.useState<Record<string, Answer>>({})
  const [asking, setAsking] = React.useState<string>()
  /**
   * The shopper has asked once. The disclosure stays open across a variant
   * switch — it is the component's own state — so from then on a new variant is
   * looked up as it is picked, which is what an open panel is showing.
   */
  const [opened, setOpened] = React.useState(false)

  const answer = variantId ? answers[variantId] : undefined
  const known = Boolean(answer) || asking === variantId

  const ask = React.useCallback((id: string) => {
    setAsking(id)
    void variantStores({ variantId: id })
      .then(result => {
        setAnswers(kept => ({
          ...kept,
          [id]: result.ok
            ? { state: 'ready', stores: result.stores }
            : { state: 'error' },
        }))
      })
      .catch(() => {
        setAnswers(kept => ({ ...kept, [id]: { state: 'error' } }))
      })
      .finally(() =>
        setAsking(current => (current === id ? undefined : current))
      )
  }, [])

  React.useEffect(() => {
    if (!opened || !variantId || known) return
    ask(variantId)
  }, [opened, variantId, known, ask])

  const onOpen = () => {
    setOpened(true)
    if (variantId && !known) ask(variantId)
  }

  if (!variantId) return null
  // The shop has no store to collect from: nothing to offer, and nothing to
  // ask again.
  if (answer?.state === 'ready' && answer.stores.length === 0) return null

  const state: StoreAvailabilityState =
    answer?.state === 'error'
      ? 'error'
      : answer?.state === 'ready'
        ? 'ready'
        : asking === variantId
          ? 'loading'
          : 'idle'

  return (
    <StoreAvailability
      stores={answer?.state === 'ready' ? answer.stores : []}
      state={state}
      onOpen={onOpen}
      locale={locale}
      now={now}
      labels={storeAvailabilityLabels(t)}
    />
  )
}
