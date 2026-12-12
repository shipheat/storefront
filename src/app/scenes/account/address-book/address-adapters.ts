import type { AddressValue, SavedAddressModel } from '@paakd/design'
import type { Address } from '@paakd/entities'

/**
 * address-adapters.ts — the address book between `customers/v1` and DS 6's
 * `AddressList` / `AddressDialog` (SF Phase 3, task 5). Pure.
 */

const upper = (value: string | undefined) => (value ?? '').trim().toUpperCase()

/** A saved address (`GetAddresses`' row) → the card's model. */
export function toSavedAddress(address: Address): SavedAddressModel {
  return {
    id: address.id,
    address: {
      firstName: address.firstName ?? '',
      lastName: address.lastName ?? '',
      ...(address.company ? { company: address.company } : {}),
      address1: address.address1 ?? '',
      ...(address.address2 ? { address2: address.address2 } : {}),
      city: address.city ?? '',
      ...(address.province ? { province: address.province } : {}),
      ...(address.zipCode ? { postalCode: address.zipCode } : {}),
      countryCode: upper(address.countryCode || address.country),
      ...(address.phoneNumber ? { phone: address.phoneNumber } : {}),
    },
    // `customers/v1` keeps one default, for delivery; billing has none.
    isDefaultShipping: Boolean(address.isDefault),
    isDefaultBilling: false,
  }
}

/** The fields `AddAddress` / `UpdateAddress` take, from the dialog's value. */
export interface AddressWrite {
  firstName: string
  lastName: string
  company: string
  address1: string
  address2: string
  city: string
  province: string
  zipCode: string
  /** `AddAddressInput.Country` is at most two characters: the ISO code. */
  country: string
  countryCode: string
  phoneNumber: string
}

export function toAddressWrite(value: AddressValue): AddressWrite {
  const country = upper(value.countryCode)
  return {
    firstName: value.firstName.trim(),
    lastName: value.lastName.trim(),
    company: value.company?.trim() ?? '',
    address1: value.address1.trim(),
    address2: value.address2?.trim() ?? '',
    city: value.city.trim(),
    province: value.province?.trim() ?? '',
    zipCode: value.postalCode?.trim() ?? '',
    country,
    countryCode: country,
    phoneNumber: value.phone?.trim() ?? '',
  }
}

/** A row `AddAddress` / `UpdateAddress` answered → the store's shape. */
export function toStoredAddress(
  wire: Partial<Address> & { id?: string },
  fallback: AddressWrite & { isDefault?: boolean }
): Address | undefined {
  if (!wire.id) return undefined
  return {
    id: wire.id,
    firstName: wire.firstName ?? fallback.firstName,
    lastName: wire.lastName ?? fallback.lastName,
    address1: wire.address1 ?? fallback.address1,
    address2: wire.address2 ?? fallback.address2,
    company: wire.company ?? fallback.company,
    city: wire.city ?? fallback.city,
    province: wire.province ?? fallback.province,
    zipCode: wire.zipCode ?? fallback.zipCode,
    country: wire.country ?? fallback.country,
    countryCode: wire.countryCode ?? fallback.countryCode,
    phoneNumber: wire.phoneNumber ?? fallback.phoneNumber,
    isDefault: wire.isDefault ?? fallback.isDefault ?? false,
  }
}

/** `en-GB` → `gb`: the address config and the default country are keyed by it. */
export function localeCountry(lang: string): string {
  return (lang.split('-')[1] ?? lang).toLowerCase()
}
