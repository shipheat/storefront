'use client'

import { Button, ComparisonTable, Container, H1 } from '@paakd/design'
import type { Route } from 'next'
import useTranslation from 'next-translate/useTranslation'
import Link from 'next/link'
import { useEffect, useLayoutEffect, useState } from 'react'

import { newCommandId, retryOnce } from '../../lib/action-retry'
import { addToCart } from '../product/add-to-cart'
import { useStorefrontStore } from '../store/use-storefront-store'
import { compareHref } from './compare-ids'
import type { CompareColumnModel } from './load-compare'

export interface CompareSceneProps {
  lang: string
  columns: CompareColumnModel[]
  rowLabels: string[]
}

/**
 * compare-scene.tsx — `/compare`'s client half (SF 9 task 03).
 *
 * The server rendered the products the URL names. Arriving, the URL becomes
 * this browser's comparison list (a shared link compares what it names);
 * from then on the list is the store's and the URL follows it — removing a
 * product is a store write and a `history.replaceState`, never a request.
 * The only call this page makes is "Add to cart", the product page's own
 * `addToCart` action, whose answer carries the cart for the header.
 */
export function CompareScene({ lang, columns, rowLabels }: CompareSceneProps) {
  const { t } = useTranslation('common')
  const hydrated = useStorefrontStore(state => state.compare.hydrated)
  const ids = useStorefrontStore(state => state.compare.ids)
  const replace = useStorefrontStore(state => state.replaceCompare)
  const remove = useStorefrontStore(state => state.removeFromCompare)
  const replaceCart = useStorefrontStore(state => state.replaceCart)
  const [busyId, setBusyId] = useState<string>()
  const [message, setMessage] = useState<string>()

  // Before the browser paints: the URL's products are the list (a child's
  // layout effect runs before the store provider reads the stored one).
  useLayoutEffect(() => {
    replace(columns.map(column => column.entry))
  }, [columns, replace])

  // The URL follows the list, so what is on screen is what a copied link shows.
  useEffect(() => {
    if (!hydrated) {
      return
    }
    const href = compareHref(lang, ids)
    if (`${window.location.pathname}${window.location.search}` !== href) {
      window.history.replaceState(null, '', href)
    }
  }, [hydrated, ids, lang])

  const shown = hydrated
    ? columns.filter(column => ids.includes(column.id))
    : columns

  const add = async (column: CompareColumnModel) => {
    if (!column.variantId) {
      return
    }
    setBusyId(column.id)
    setMessage(undefined)
    // B592: one command for the click, sent once more if its request
    // failed on its way; the cart never adds the same command twice.
    const commandId = newCommandId()
    const variantId = column.variantId
    try {
      const answer = await retryOnce(() =>
        addToCart({ variantId, quantity: 1, commandId })
      )
      if (answer.ok) {
        replaceCart(answer.cart, answer.itemCount)
        setMessage(t('compare.page.added').replace('{title}', column.title))
      } else {
        setMessage(answer.message)
      }
    } catch {
      // The action never throws; the request carrying it can.
      setMessage(t('compare.page.failed'))
    } finally {
      setBusyId(undefined)
    }
  }

  return (
    <Container data-testid="compare-scene" className="flex flex-col gap-6 py-8">
      <H1>{t('compare.page.heading')}</H1>
      <p role="status" data-testid="compare-message" className="text-body-sm">
        {message ?? ''}
      </p>
      {shown.length === 0 ? (
        <div data-testid="compare-empty" className="flex flex-col gap-4">
          <p>{t('compare.page.empty')}</p>
          <Link href={`/${lang}` as Route} className="underline">
            {t('compare.page.browse')}
          </Link>
        </div>
      ) : (
        <>
          {shown.length === 1 ? (
            <p data-testid="compare-one">{t('compare.page.one')}</p>
          ) : null}
          <div className="overflow-x-auto">
            <ComparisonTable
              columns={shown}
              rowLabels={rowLabels}
              locale={lang}
              sticky
              highlightDifferences={shown.length > 1}
              rowHeaderLabel={t('compare.page.specification')}
              renderColumnActions={column => {
                const own = shown.find(one => one.id === column.id)
                return (
                  <div className="flex flex-col items-start gap-2">
                    {own?.variantId ? (
                      <Button
                        size="sm"
                        data-testid="compare-add"
                        disabled={busyId !== undefined}
                        onClick={() => void add(own)}
                      >
                        {busyId === column.id
                          ? t('compare.page.adding')
                          : t('compare.page.add')}
                      </Button>
                    ) : (
                      <Link
                        href={(column.href ?? `/${lang}`) as Route}
                        data-testid="compare-choose"
                        className="text-body-sm underline"
                      >
                        {t('compare.page.choose')}
                      </Link>
                    )}
                    {/* SF 16 task 10: the design button (44 px target), not
                        a bare underlined button. */}
                    <Button
                      type="button"
                      variant="link"
                      data-testid="compare-remove"
                      aria-label={t('compare.bar.remove').replace(
                        '{title}',
                        column.title
                      )}
                      onClick={() => remove(column.id)}
                      className="text-body-sm text-muted-foreground underline"
                    >
                      {t('compare.page.remove')}
                    </Button>
                  </div>
                )
              }}
            />
          </div>
        </>
      )}
    </Container>
  )
}
