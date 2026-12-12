'use server'

import {
  createCustomerServiceAPIClient,
  type AddAddressRequest,
  type UpdateAddressRequest,
} from '@paakd/api'
import { addressRefusal } from '@paakd/actions/address-refusal'
import { Addresses, type Field, getAddressesConfig, configPropFromEnv } from '@paakd/config'
import { jsonId } from '@paakd/actions/schema-id'
import { openSession } from '@app/lib/paakd'
import { cookies } from 'next/headers'

/**
 * The signed-in customer's id as the API's JSON spells it (`cus_…`), the
 * spelling the address book is read with and the per-customer policy is
 * granted on (B478, B536). The session's own copy is sent through the same
 * spelling, whatever form it was stored in; undefined when it is not an id.
 */
function sessionCustomerId(session: {
  refreshToken?: { customerId?: string }
}): string | undefined {
  return jsonId('customer', session.refreshToken?.customerId)
}

export async function getAddresses(customerId: string) {
  'use server'

  const conf = configPropFromEnv()
  const session = await openSession((await cookies()).get('heatse')?.value)
  if (!session) {
    // Never thrown (house rule): a signed-out caller gets a failed result.
    return {
      status: 'failed',
      statusCode: 401,
      error: { reason: 'You must be logged in to update your profile.' },
    }
  }

  const apiClient = await createCustomerServiceAPIClient({
    conf,
    jwt: session.accessToken.token,
  })

  const res = await apiClient.getAddresses({
    customerId,
  })
  if (res.isOk()) {
    return {
      status: 'success',
      value: res.value,
      statusCode: 200,
    }
  }

  return {
    status: 'failed',
    statusCode: 400,
    error: res.error,
  }
}

export async function getAddress({
  customerId,
  addressId,
}: {
  customerId: string
  addressId: string
}) {
  'use server'
  const conf = configPropFromEnv()
  const session = await openSession((await cookies()).get('heatse')?.value)
  if (!session) {
    // Never thrown (house rule): a signed-out caller gets a failed result.
    return {
      status: 'failed',
      statusCode: 401,
      error: { reason: 'You must be logged in to update your profile.' },
    }
  }

  const apiClient = await createCustomerServiceAPIClient({
    conf,
    jwt: session.accessToken.token,
  })

  const res = await apiClient.getAddress({
    customerId,
    addressId,
  })
  if (res.isOk()) {
    return {
      status: 'success',
      value: res.value,
      statusCode: 200,
    }
  }

  return {
    status: 'failed',
    statusCode: 400,
    error: res.error,
  }
}

export async function addAddress(data: Omit<AddAddressRequest, 'customerId'>) {
  'use server'
  const conf = configPropFromEnv()
  const session = await openSession((await cookies()).get('heatse')?.value)
  // A session that names no customer is a signed-out one: nothing is sent.
  const customerId = session ? sessionCustomerId(session) : undefined
  if (!session || !customerId) {
    // Never thrown (house rule): a signed-out caller gets a failed result.
    return {
      status: 'failed',
      statusCode: 401,
      error: { reason: 'You must be logged in to add an address.' },
    }
  }

  const apiClient = await createCustomerServiceAPIClient({
    conf,
    jwt: session.accessToken.token,
  })

  // SF 3: the address's own country. This used to be the storefront
  // language (`en`), which `AddAddressInput.Country` stored as the country.
  const res = await apiClient.addAddress({
    ...data,
    customerId,
  })
  if (res.isOk()) {
    return {
      status: 'success',
      value: res.value,
      statusCode: 200,
    }
  }

  return {
    status: 'failed',
    statusCode: 400,
    error: res.error,
    // B535: what the book refused, so the page can say which.
    refusal: addressRefusal(res.error),
  }
}

export async function updateAddress(data: UpdateAddressRequest) {
  'use server'

  const conf = configPropFromEnv()
  const session = await openSession((await cookies()).get('heatse')?.value)
  // A session that names no customer is a signed-out one: nothing is sent.
  const customerId = session ? sessionCustomerId(session) : undefined
  if (!session || !customerId) {
    // Never thrown (house rule): a signed-out caller gets a failed result.
    return {
      status: 'failed',
      statusCode: 401,
      error: { reason: 'You must be logged in to update an address.' },
    }
  }

  const apiClient = await createCustomerServiceAPIClient({
    conf,
    jwt: session.accessToken.token,
  })

  const res = await apiClient.updateAddress({
    ...data,
    customerId,
  })

  if (res.isOk()) {
    return {
      status: 'success',
      value: res.value,
      statusCode: 200,
    }
  }

  return {
    status: 'failed',
    statusCode: 400,
    error: res.error,
    // B535: what the book refused, so the page can say which.
    refusal: addressRefusal(res.error),
  }
}

export async function deleteAddress(addressId: string) {
  'use server'

  const conf = configPropFromEnv()
  const session = await openSession((await cookies()).get('heatse')?.value)
  // A session that names no customer is a signed-out one: nothing is sent.
  const customerId = session ? sessionCustomerId(session) : undefined
  if (!session || !customerId) {
    // Never thrown (house rule): a signed-out caller gets a failed result.
    return {
      status: 'failed',
      statusCode: 401,
      error: { reason: 'You must be logged in to delete an address.' },
    }
  }

  const apiClient = await createCustomerServiceAPIClient({
    conf,
    jwt: session.accessToken.token,
  })

  const res = await apiClient.deleteAddress({
    customerId,
    addressId,
  })
  if (res.isOk()) {
    return {
      status: 'success',
      value: res.value,
      statusCode: 200,
    }
  }

  return {
    status: 'failed',
    statusCode: 400,
    error: res.error,
    // B535: what the book refused, so the page can say which.
    refusal: addressRefusal(res.error),
  }
}

// SF 19 task 1 (W7): the address book's Make default. The server clears the
// flag on the customer's other addresses.
export async function setDefaultAddress(addressId: string) {
  'use server'

  const conf = configPropFromEnv()
  const session = await openSession((await cookies()).get('heatse')?.value)
  // A session that names no customer is a signed-out one: nothing is sent.
  const customerId = session ? sessionCustomerId(session) : undefined
  if (!session || !customerId) {
    // Never thrown (house rule): a signed-out caller gets a failed result.
    return {
      status: 'failed',
      statusCode: 401,
      error: {
        reason: 'You must be logged in to change your default address.',
      },
    }
  }

  const apiClient = await createCustomerServiceAPIClient({
    conf,
    jwt: session.accessToken.token,
  })

  const res = await apiClient.setDefaultAddress({
    customerId,
    addressId,
  })
  if (res.isOk() && res.value.success) {
    return {
      status: 'success',
      value: res.value,
      statusCode: 200,
    }
  }

  return {
    status: 'failed',
    statusCode: 400,
    error: res.isErr() ? res.error : { reason: 'Default address not changed.' },
    // B535: what the book refused, so the page can say which.
    refusal: res.isErr()
      ? addressRefusal(res.error)
      : ({ kind: 'failed' } as const),
  }
}

export async function getLocaleAddressesConfig(lang: keyof Addresses) {
  'use server'
  const conf = configPropFromEnv()
  const configs = await getAddressesConfig(conf)

  if (lang in configs) {
    return configs[lang]
  }

  // B585: a country Addresses.pkl has no block for borrows the Dutch fields,
  // but not the Dutch postcode shape ("1234 AB"), which refused every
  // Austrian, Belgian or French postcode. The postcode stays required.
  const fallback = configs['nl']
  if (!fallback) return fallback
  return {
    ...fallback,
    shippingFields: withoutPostcodePattern(fallback.shippingFields),
    billingFields: {
      ...fallback.billingFields,
      fields: withoutPostcodePattern(fallback.billingFields.fields),
    },
  }
}

/** The postcode fields, by the names Addresses.pkl gives them. */
const postcodeFields = new Set(['zipCode', 'postalCode'])

function withoutPostcodePattern(fields: Field[]): Field[] {
  return fields.map(field =>
    postcodeFields.has(field.name)
      ? { ...field, regPattern: null, regPatternFlags: null }
      : field
  )
}
