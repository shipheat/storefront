import {
  getAddresses,
  getLocaleAddressesConfig,
} from '@app/scenes/account/actions'
import { localeCountry } from '@app/scenes/account/address-book/address-adapters'
import {
  AddressesSeed,
  type AddressCountry,
} from '@app/scenes/account/addresses-seed'
import { deliveryCountries, getCustomerBasicProfile } from '@paakd/actions'
import type { Addresses as AddressConfigs } from '@paakd/config'
import type { Addresses } from '@paakd/entities'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import type { ReactNode } from 'react'

interface LayoutProps {
  children: ReactNode
  params: Promise<Record<string, string>>
}

export function generateMetadata(): Metadata {
  // SF 17: the title in the page's language.
  const { t } = createTranslation('account-shell')
  return {
    title: t('titles.addresses'),
    description: t('titles.addressesDescription'),
  }
}

/**
 * The signed-in customer's addresses, read once per navigation into the
 * address routes (SF 4). `GetAddresses` answers `{ addresses: [...] }`; before
 * SF 4 the client stored that whole object where a list belongs, so the book
 * never rendered one (B142). A guest, a failed read or a read that throws
 * (no session) is an empty book, never a broken page.
 */
async function readAddresses(): Promise<Addresses> {
  const profile = await getCustomerBasicProfile()
  if (!profile.isOk()) return []
  try {
    const read = await getAddresses(profile.value.customerId)
    if (read.status !== 'success') return []
    const list = (read.value as { addresses?: unknown } | undefined)?.addresses
    return Array.isArray(list) ? (list as Addresses) : []
  } catch {
    return []
  }
}

/**
 * The countries the address dialog offers (SF 3): the region's, as the
 * checkout offers them, so a saved address is one the shop delivers to. When
 * they cannot be read, the storefront locale's own country, so the form still
 * works.
 */
async function readCountries(lang: string): Promise<AddressCountry[]> {
  const fallback = [
    { code: localeCountry(lang).toUpperCase(), name: localeCountry(lang) },
  ]
  try {
    const listed = await deliveryCountries()
    return listed.ok && listed.countries.length > 0
      ? listed.countries
      : fallback
  } catch {
    return fallback
  }
}

export default async function AddressLayout({ children, params }: LayoutProps) {
  const { lang } = await params
  const [addresses, countries] = await Promise.all([
    readAddresses(),
    readCountries(lang),
  ])
  // The config is keyed by country (`Addresses.pkl`: gb, nl, de, us, ca), as
  // the checkout keys it — the language (`en`) is not a key, and fell back to
  // the Dutch form for every English shopper (SF 3, DEVIATIONS DC5).
  const config = await getLocaleAddressesConfig(
    (
      countries[0]?.code ?? localeCountry(lang)
    ).toLowerCase() as keyof AddressConfigs
  )

  return (
    <AddressesSeed addresses={addresses} config={config} countries={countries}>
      {children}
    </AddressesSeed>
  )
}
