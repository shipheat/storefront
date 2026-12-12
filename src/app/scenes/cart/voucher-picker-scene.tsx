'use client'

import {
  VoucherPicker,
  type CodeFieldStatus,
  type VoucherModel,
} from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import * as React from 'react'

import { forgetVoucher, loadVouchers, saveVoucher } from './voucher-actions'
import {
  applyWithCodeHumanCheck,
  useCodeHumanCheck,
} from '../human-check/code-human-check'
import {
  voucherCardLabels,
  voucherForgetMessage,
  voucherPickerLabels,
  voucherSaveMessage,
  voucherSavedMessage,
  voucherShippingLabels,
} from './voucher-labels'

export interface VoucherPickerSceneProps {
  locale: string
  /**
   * Changes whenever the cart does. The previews are about the cart, so an
   * open picker reads the vouchers again when this changes.
   */
  cartVersion: string
  /** The cart's own apply; answers false when the cart was busy. */
  onApply: (_code: string) => Promise<boolean>
  onRemove: (_code: string) => Promise<boolean>
}

interface Loaded {
  status: 'ready' | 'loading' | 'error'
  vouchers: VoucherModel[]
  limit?: number
  canSave: boolean
}

const EMPTY: Loaded = { status: 'loading', vouchers: [], canSave: false }

/**
 * voucher-picker-scene.tsx — the signed-in customer's vouchers on the cart
 * page (SF 15).
 *
 * It asks for nothing until it is opened: most customers never open it, and
 * a page that loads must not pay for a list nobody looks at. Applying goes
 * through the cart's own `applyCode`, so the limit, the notes under the
 * lines and the message under the code field are the ones a typed code
 * gets. A voucher the customer saved can be taken off their account from
 * here (SF 19 W12); the list is read again after.
 */
export function VoucherPickerScene({
  locale,
  cartVersion,
  onApply,
  onRemove,
}: VoucherPickerSceneProps) {
  const { t } = useTranslation('fulfilment')
  const [open, setOpen] = React.useState(false)
  const [loaded, setLoaded] = React.useState<Loaded>(EMPTY)
  const [pendingId, setPendingId] = React.useState<string>()
  const [save, setSave] = React.useState<{
    status: CodeFieldStatus
    message?: string
  }>({ status: 'idle' })
  // Why the last voucher could not leave the account; said over the list.
  const [message, setMessage] = React.useState<string>()
  // Every read takes a new number; an answer that comes back under an older
  // one is about a cart the customer has since changed.
  const request = React.useRef(0)

  const read = React.useCallback(async () => {
    const token = ++request.current
    setLoaded(current => ({ ...current, status: 'loading' }))
    let answer: Awaited<ReturnType<typeof loadVouchers>>
    try {
      answer = await loadVouchers()
    } catch {
      answer = { ok: false, reason: 'failed' }
    }
    if (request.current !== token) return
    setLoaded(
      answer.ok
        ? {
            status: 'ready',
            vouchers: answer.vouchers,
            ...(answer.limit !== undefined ? { limit: answer.limit } : {}),
            canSave: answer.canSave,
          }
        : { status: 'error', vouchers: [], canSave: false }
    )
  }, [])

  // Opened, or the cart changed while open.
  React.useEffect(() => {
    if (!open) return
    void read()
  }, [open, cartVersion, read])

  const change = async (
    id: string,
    edit: () => Promise<boolean>,
    closeAfter: boolean
  ) => {
    setPendingId(id)
    let taken = false
    try {
      taken = await edit()
    } catch {
      taken = false
    }
    setPendingId(undefined)
    // The cart answered: what it did is under the code field and beside the
    // lines, which is where the customer should now be looking.
    if (taken && closeAfter) setOpen(false)
  }

  const saveCheck = useCodeHumanCheck(locale)
  const onSave = async (code: string) => {
    setSave({ status: 'pending' })
    let answer: Awaited<ReturnType<typeof saveVoucher>>
    try {
      // B856: after three wrong codes, a human check under the save field.
      answer = await applyWithCodeHumanCheck(saveCheck, token =>
        token ? saveVoucher(code, token) : saveVoucher(code)
      )
    } catch {
      answer = { ok: false, reason: 'failed' }
    }
    if (!answer.ok) {
      setSave({
        status: 'error',
        message: voucherSaveMessage(t, answer.reason),
      })
      return
    }
    setSave({
      status: 'applied',
      message: voucherSavedMessage(t, answer.code),
    })
    void read()
  }

  const onForget = async (voucher: VoucherModel) => {
    setMessage(undefined)
    setPendingId(voucher.id)
    let answer: Awaited<ReturnType<typeof forgetVoucher>>
    try {
      answer = await forgetVoucher(voucher.id)
    } catch {
      answer = { ok: false, reason: 'failed' }
    }
    setPendingId(undefined)
    if (!answer.ok) {
      setMessage(voucherForgetMessage(t, answer.reason, voucher.code))
      return
    }
    void read()
  }

  return (
    <VoucherPicker
      vouchers={loaded.vouchers}
      locale={locale}
      {...(loaded.limit !== undefined ? { limit: loaded.limit } : {})}
      status={loaded.status}
      onRetry={() => void read()}
      open={open}
      onOpenChange={next => {
        setOpen(next)
        if (!next) {
          setSave({ status: 'idle' })
          setMessage(undefined)
        }
      }}
      {...(pendingId ? { pendingId } : {})}
      onApply={voucher =>
        void change(voucher.id, () => onApply(voucher.code), true)
      }
      onRemove={code => {
        const voucher = loaded.vouchers.find(entry => entry.code === code)
        void change(voucher?.id ?? code, () => onRemove(code), false)
      }}
      onForget={voucher => void onForget(voucher)}
      {...(saveCheck.field ? { saveHumanCheckSlot: saveCheck.field } : {})}
      {...(message ? { message } : {})}
      canSave={loaded.canSave}
      onSave={code => void onSave(code)}
      saveStatus={save.status}
      {...(save.message ? { saveMessage: save.message } : {})}
      labels={voucherPickerLabels(t)}
      cardLabels={voucherCardLabels(t)}
      cardShippingLabels={voucherShippingLabels(t)}
    />
  )
}
