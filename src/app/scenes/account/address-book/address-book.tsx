'use client'

import {
  Alert,
  AlertDescription,
  AddressDialog,
  AddressList,
  type AddressFormConfig,
  type AddressFormLabels,
  type AddressValue,
} from '@paakd/design'
import type { AddressRefusal } from '@paakd/actions/address-refusal'
import createTranslation from 'next-translate/createTranslation'
import { useMemo, useRef, useState } from 'react'
import { useStorefrontStore } from '../../store/use-storefront-store'
import {
  addAddress,
  deleteAddress,
  getLocaleAddressesConfig,
  setDefaultAddress,
  updateAddress,
} from '../actions'
import { useAddressCountries, useAddressFormConfig } from '../addresses-seed'
import {
  toAddressWrite,
  toSavedAddress,
  toStoredAddress,
} from './address-adapters'

/** Which address the dialog is open on: a new one, or a saved one's id. */
export type AddressBookDialog = { mode: 'add' } | { mode: 'edit'; id: string }

export interface AddressBookProps {
  /** The countries an address may be in, the first being the default. */
  countries: { code: string; name: string }[]
  /** The form's field list for the default country, read on the server. */
  addressConfig: AddressFormConfig
  /** Open the dialog on arrival (the `add` and `edit/[id]` deep links). */
  initialDialog?: AddressBookDialog
}

type Answer =
  | { status?: string; value?: unknown; refusal?: AddressRefusal }
  | undefined

/**
 * The key for what the book refused (B535): a field the shopper can fix, an
 * address that is gone, a session that is not this book's. Anything else —
 * the server's own failures — keeps the action's "try again" (`fallback`).
 */
function refusalKey(answer: Answer, fallback: string): string {
  const refusal = answer?.refusal
  switch (refusal?.kind) {
    case 'invalid':
      if (refusal.field === 'phone') return 'errors.phone'
      if (refusal.field === 'country') return 'errors.country'
      return 'errors.invalid'
    case 'not_found':
      return 'errors.notFound'
    case 'signed_out':
      return 'errors.signedOut'
    default:
      return fallback
  }
}

type Translate = ReturnType<typeof createTranslation>['t']

/**
 * The dialog's form in the shopper's words (B544): every word `AddressForm`
 * shows but its button, which is the dialog's own `dialog.save`. The same
 * words the checkout's address form uses (`payments` `checkout.address`).
 */
const addressFormLabels = (
  t: Translate
): Omit<AddressFormLabels, 'submit'> => ({
  fullName: t('dialog.fields.fullName'),
  firstName: t('dialog.fields.firstName'),
  lastName: t('dialog.fields.lastName'),
  company: t('dialog.fields.company'),
  address1: t('dialog.fields.address1'),
  address2: t('dialog.fields.address2'),
  city: t('dialog.fields.city'),
  province: t('dialog.fields.province'),
  postalCode: t('dialog.fields.postalCode'),
  phone: t('dialog.fields.phone'),
  phoneHint: t('dialog.fields.phoneHint'),
  country: t('dialog.fields.country'),
  optional: t('dialog.fields.optional'),
  addLine2: t('dialog.fields.addLine2'),
  addLine2OrCompany: t('dialog.fields.addLine2OrCompany'),
  required: t('dialog.fields.required'),
  requiredChoice: t('dialog.fields.requiredChoice'),
  postcodeFormat: t('dialog.fields.postcodeFormat'),
  invalid: t('dialog.fields.invalid'),
  tooLong: t('dialog.fields.tooLong'),
  selectPlaceholder: t('dialog.fields.selectPlaceholder'),
})

/** The saved row an add or update answered with, if it named one. */
function answeredAddress(answer: Answer) {
  const value = answer?.value as { address?: { id?: string } } | undefined
  return value?.address
}

/**
 * address-book.tsx — `/account/address` on DS 6's `AddressList` and
 * `AddressDialog` (SF Phase 3, task 5), replacing the hand-rolled
 * `blocks/addresses` and `blocks/manage-address-form`.
 *
 * The list is the one the address layout read on the server and seeded into
 * `@paakd/store` (SF 4); every write answers with the row, which goes into the
 * store, so nothing is read again from the browser.
 */
export function AddressBook({
  countries,
  addressConfig,
  initialDialog,
}: AddressBookProps) {
  const { t, lang } = createTranslation('address-book')
  const addresses = useStorefrontStore(state => state.addresses)
  const addToStore = useStorefrontStore(state => state.addAddress)
  const updateInStore = useStorefrontStore(state => state.updateAddressById)
  const removeFromStore = useStorefrontStore(state => state.removeAddressById)
  const setAddresses = useStorefrontStore(state => state.setAddresses)

  const [dialog, setDialog] = useState<AddressBookDialog | null>(
    initialDialog ?? null
  )
  const [config, setConfig] = useState(addressConfig)
  const [error, setError] = useState<string | undefined>()
  const inFlight = useRef(false)

  const saved = useMemo(() => addresses.map(toSavedAddress), [addresses])
  const editing =
    dialog?.mode === 'edit'
      ? addresses.find(address => address.id === dialog.id)
      : undefined
  const defaultCountry = countries[0]?.code

  const open = (next: AddressBookDialog) => {
    setError(undefined)
    setDialog(next)
  }

  const onCountryChange = (countryCode: string) => {
    void getLocaleAddressesConfig(
      countryCode.toLowerCase() as Parameters<
        typeof getLocaleAddressesConfig
      >[0]
    )
      .then(next => {
        if (next) setConfig(next as unknown as AddressFormConfig)
      })
      // The form keeps the fields it has; the server checks the address.
      .catch(() => undefined)
  }

  const onSubmit = (value: AddressValue) => {
    if (inFlight.current) return
    inFlight.current = true
    setError(undefined)
    const write = toAddressWrite(value)

    const request: Promise<Answer> = editing
      ? updateAddress({
          ...write,
          addressId: editing.id,
          isDefault: Boolean(editing.isDefault),
        } as Parameters<typeof updateAddress>[0])
      : addAddress(write as Parameters<typeof addAddress>[0])

    void request
      .then(answer => {
        const row = answeredAddress(answer)
        const stored =
          answer?.status === 'success' && row
            ? toStoredAddress(row, {
                ...write,
                isDefault: Boolean(editing?.isDefault),
              })
            : undefined
        if (!stored) {
          setError(t(refusalKey(answer, 'errors.save')))
          return
        }
        if (editing) updateInStore(editing.id, stored)
        else addToStore(stored)
        setDialog(null)
      })
      .catch(() => setError(t('errors.save')))
      .finally(() => {
        inFlight.current = false
      })
  }

  const onDelete = (id: string) => {
    setError(undefined)
    void deleteAddress(id)
      .then(answer => {
        if (answer?.status === 'success') removeFromStore(id)
        else setError(t(refusalKey(answer, 'errors.delete')))
      })
      .catch(() => setError(t('errors.delete')))
  }

  const onMakeDefault = (id: string) => {
    setError(undefined)
    void setDefaultAddress(id)
      .then(answer => {
        if (answer?.status !== 'success') {
          setError(t(refusalKey(answer, 'errors.default')))
          return
        }
        // A customer has one default: the server cleared the others.
        setAddresses(
          addresses.map(address => ({
            ...address,
            isDefault: address.id === id,
          }))
        )
      })
      .catch(() => setError(t('errors.default')))
  }

  const dialogValue: Partial<AddressValue> = editing
    ? toSavedAddress(editing).address
    : defaultCountry
      ? { countryCode: defaultCountry }
      : {}

  return (
    <section className="flex flex-col gap-6" data-testid="address-book">
      {/* SF 16 task 9: the account shell draws the page's h1. */}
      <h2 className="text-h4">{t('heading')}</h2>

      {error && !dialog ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <AddressList
        addresses={saved}
        onAdd={() => open({ mode: 'add' })}
        onEdit={id => open({ mode: 'edit', id })}
        onDelete={onDelete}
        onMakeDefault={onMakeDefault}
        labels={{
          empty: t('empty'),
          add: t('add'),
          defaultShipping: t('defaultShipping'),
          defaultBilling: t('defaultBilling'),
          edit: t('edit'),
          delete: t('delete'),
          makeDefault: t('makeDefault'),
          deleteTitle: t('deleteTitle'),
          deleteDescription: t('deleteDescription'),
          deleteConfirm: t('deleteConfirm'),
          deleteCancel: t('deleteCancel'),
        }}
      />

      <AddressDialog
        // A fresh form for every address it opens on.
        key={dialog?.mode === 'edit' ? dialog.id : 'new'}
        open={dialog !== null && (dialog.mode === 'add' || Boolean(editing))}
        onOpenChange={next => {
          if (!next) setDialog(null)
        }}
        value={dialogValue}
        existingNameParts={
          editing ? toSavedAddress(editing).address : undefined
        }
        countries={countries}
        locale={lang}
        addressConfig={config}
        onSubmit={onSubmit}
        onCountryChange={onCountryChange}
        labels={{
          add: t('dialog.add'),
          edit: t('dialog.edit'),
          save: t('dialog.save'),
        }}
        formLabels={addressFormLabels(t)}
      >
        {error ? (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </AddressDialog>
    </section>
  )
}

/**
 * The address book with what the address layout read on the server: the
 * countries and the default country's form config, handed down by
 * `AddressesSeed`. The pages (list, `add`, `edit/[id]`) render this.
 */
export function SeededAddressBook({
  initialDialog,
}: {
  initialDialog?: AddressBookDialog
}) {
  const countries = useAddressCountries()
  const config = useAddressFormConfig()
  return (
    <AddressBook
      countries={countries}
      addressConfig={
        (config ?? { shippingFields: [] }) as unknown as AddressFormConfig
      }
      {...(initialDialog ? { initialDialog } : {})}
    />
  )
}
