import { SeededAddressBook } from '@app/scenes/account/address-book/address-book'

/**
 * `/account/address` — the address book on DS 6's `AddressList` and
 * `AddressDialog` (SF Phase 3, task 5). The layout reads the list, the
 * countries and the form config on the server.
 */
export default function AddressPage() {
  // SF 16 task 9: the account shell is the page's container.
  return <SeededAddressBook />
}
