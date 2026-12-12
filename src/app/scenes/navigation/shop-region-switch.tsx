'use client'

import {
  previewRegionChange,
  type ShopRegion,
  type UnsellableCartLine,
} from '@paakd/actions'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@paakd/design'
import { Globe } from 'lucide-react'
import useTranslation from 'next-translate/useTranslation'
import { useState } from 'react'

import { useStorefrontStore } from '../store/use-storefront-store'
import { changeRegion } from './change-region'

/**
 * The shopper's region and currency (SF 11 task 2). Not the design system's
 * `RegionSelector`: that one chooses a locale (a country and its language);
 * this chooses a shop region, which decides the currency and every price.
 *
 * Choosing asks the backend first what the move would do to the cart
 * (`previewRegionChange`). Anything it would lose — a line with no price
 * there, the delivery choice, credit in the old currency — is named, and the
 * shopper confirms or stays. The moved cart reseeds the store; the region
 * cookie the action writes re-renders the page in the new currency.
 */

interface Pending {
  region: ShopRegion
  unsellable: UnsellableCartLine[]
  dropsDelivery: boolean
  dropsCredit: boolean
}

export function ShopRegionSwitch({
  regions,
  currentId,
  className,
}: {
  regions: ShopRegion[]
  currentId: string
  className?: string
}) {
  const { t } = useTranslation('common')
  const replaceCart = useStorefrontStore(state => state.replaceCart)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending>()
  const [message, setMessage] = useState<string>()

  // One region is nothing to choose between.
  if (regions.length < 2) return null
  const current = regions.find(region => region.id === currentId) ?? regions[0]!
  const nameOf = (region: ShopRegion) =>
    `${region.label} · ${region.currencyCode}`

  const reset = (next: boolean) => {
    setOpen(next)
    setPending(undefined)
    setMessage(undefined)
  }

  const move = async (region: ShopRegion, removeUnsellable: boolean) => {
    const answer = await changeRegion({ regionId: region.id, removeUnsellable })
    if (!answer.ok) {
      setMessage(answer.message)
      return
    }
    if (answer.cart) replaceCart(answer.cart, answer.itemCount)
    reset(false)
  }

  const choose = async (region: ShopRegion) => {
    if (region.id === current.id || busy) return
    setBusy(true)
    setMessage(undefined)
    try {
      const preview = await previewRegionChange({ regionId: region.id })
      if (!preview.ok) {
        setMessage(preview.message)
        return
      }
      if (
        preview.unsellable.length > 0 ||
        preview.dropsDelivery ||
        preview.dropsCredit
      ) {
        setPending({ region, ...preview })
        return
      }
      await move(region, false)
    } catch {
      // The actions never throw; the request carrying them can.
      setMessage(t('regionSwitch.failed'))
    } finally {
      setBusy(false)
    }
  }

  const confirm = async () => {
    if (!pending || busy) return
    setBusy(true)
    try {
      await move(pending.region, true)
    } catch {
      setMessage(t('regionSwitch.failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger
        data-testid="shop-region-switch"
        aria-label={t('regionSwitch.trigger')}
        className={
          className ??
          'inline-flex min-h-11 items-center gap-2 text-body-sm hover:underline'
        }
      >
        <Globe className="size-4" aria-hidden="true" />
        <span>{nameOf(current)}</span>
      </DialogTrigger>
      <DialogContent data-testid="shop-region-dialog">
        <DialogHeader>
          <DialogTitle>{t('regionSwitch.title')}</DialogTitle>
          <DialogDescription>{t('regionSwitch.description')}</DialogDescription>
        </DialogHeader>

        {pending ? (
          <div
            data-testid="shop-region-confirm"
            className="flex flex-col gap-4"
          >
            <p className="text-body">
              {t('regionSwitch.confirmIntro').replace(
                '{region}',
                nameOf(pending.region)
              )}
            </p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-body-sm">
              {pending.unsellable.map(line => (
                <li key={line.lineItemId} data-testid="shop-region-unsellable">
                  {t('regionSwitch.unsellable').replace(
                    '{title}',
                    line.title || t('regionSwitch.untitled')
                  )}
                </li>
              ))}
              {pending.dropsDelivery ? (
                <li>{t('regionSwitch.dropsDelivery')}</li>
              ) : null}
              {pending.dropsCredit ? (
                <li>{t('regionSwitch.dropsCredit')}</li>
              ) : null}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                data-testid="shop-region-confirm-button"
                disabled={busy}
                onClick={confirm}
              >
                {t('regionSwitch.confirm')}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setPending(undefined)}
              >
                {t('regionSwitch.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <div
            role="radiogroup"
            aria-label={t('regionSwitch.title')}
            className="flex flex-col"
          >
            {regions.map(region => {
              const selected = region.id === current.id
              return (
                <button
                  key={region.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={busy}
                  data-testid="shop-region-option"
                  className="flex min-h-11 items-center justify-between gap-3 rounded-sm px-2 py-2.5 text-left text-body focus-ring transition-colors duration-fast hover:bg-accent"
                  onClick={() => choose(region)}
                >
                  <span>{region.label}</span>
                  <span className="text-body-sm text-muted-foreground">
                    {region.currencyCode}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {message ? (
          <p role="alert" className="text-body-sm text-destructive">
            {message}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
