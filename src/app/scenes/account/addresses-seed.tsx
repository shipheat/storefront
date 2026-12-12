'use client'

import type { Address as AddressConfig } from '@paakd/config'
import type { Addresses } from '@paakd/entities'
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react'
import { useStorefrontStoreApi } from '../store/use-storefront-store'

/** The countries an address may be in; the first is the default (SF 3). */
export type AddressCountry = { code: string; name: string }

const AddressFormConfigContext = createContext<AddressConfig | undefined>(
  undefined
)
const AddressCountriesContext = createContext<AddressCountry[]>([])

const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * Seeds the address book read on the server (SF 4). The list goes into
 * `@paakd/store` before paint — once per list the server sends, so an address
 * the shopper removed does not come back on a re-render — and the form's
 * config, which is not session state, is handed down by context.
 */
export function AddressesSeed({
  addresses,
  config,
  countries = [],
  children,
}: {
  addresses: Addresses
  config: AddressConfig | undefined
  countries?: AddressCountry[]
  children: ReactNode
}) {
  const api = useStorefrontStoreApi()
  const seeded = useRef<Addresses | undefined>(undefined)
  useIsomorphicLayoutEffect(() => {
    if (seeded.current !== addresses) {
      seeded.current = addresses
      api.getState().setAddresses(addresses)
    }
  }, [api, addresses])

  return (
    <AddressFormConfigContext.Provider value={config}>
      <AddressCountriesContext.Provider value={countries}>
        {children}
      </AddressCountriesContext.Provider>
    </AddressFormConfigContext.Provider>
  )
}

/** The address form's config for the shopper's language, read on the server. */
export function useAddressFormConfig(): AddressConfig | undefined {
  return useContext(AddressFormConfigContext)
}

/** The countries the address layout read on the server (SF 3). */
export function useAddressCountries(): AddressCountry[] {
  return useContext(AddressCountriesContext)
}
