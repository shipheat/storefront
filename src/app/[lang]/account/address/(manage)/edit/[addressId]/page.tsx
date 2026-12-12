import { SeededAddressBook } from '@app/scenes/account/address-book/address-book'

/**
 * `/account/address/edit/[addressId]` — a deep link into the address book
 * with the dialog open on one saved address (SF Phase 3, task 5). An id that
 * is not in the customer's book opens nothing.
 */
export default async function EditAddressPage({
  params,
}: {
  params: Promise<{ addressId: string }>
}) {
  const { addressId } = await params
  return <SeededAddressBook initialDialog={{ mode: 'edit', id: addressId }} />
}
