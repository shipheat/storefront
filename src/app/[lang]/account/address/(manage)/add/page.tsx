import { SeededAddressBook } from '@app/scenes/account/address-book/address-book'

/**
 * `/account/address/add` — a deep link into the address book with the
 * dialog open on a new address (SF Phase 3, task 5). Inside the book, adding
 * opens the same dialog without a navigation.
 */
export default function AddAddressPage() {
  return <SeededAddressBook initialDialog={{ mode: 'add' }} />
}
