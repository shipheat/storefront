/** Require the named test-shop setting without echoing a credential value. */
function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} is required for the storefront journey`)
  return value
}

/** Validate a secret without changing the bytes sent to the hosted page. */
function requiredSecret(name: string): string {
  const value = process.env[name]
  if (!value?.trim())
    throw new Error(`${name} is required for the storefront journey`)
  return value
}

function origin(name: string, value: string): string {
  try {
    const url = new URL(value)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    )
      throw new Error('invalid origin')
    return url.origin
  } catch {
    throw new Error(`${name} must be an HTTP(S) origin`)
  }
}

function approvedOrigin(
  name: string,
  value: string,
  shopId: string,
  pathname: string
): string {
  try {
    const url = new URL(value)
    if (
      url.origin !== `https://${shopId}.paakd.com` ||
      url.username ||
      url.password ||
      url.pathname !== pathname ||
      url.search ||
      url.hash
    )
      throw new Error('unapproved test-shop URL')
    return url.origin
  } catch {
    throw new Error(`${name} must target the approved HTTPS test shop`)
  }
}

/** Playwright's test timeout starts at test start, not at Pay-ready. */
export function supervisedPaymentTimeoutMs(elapsedSetupMs: number): number {
  return elapsedSetupMs + 8 * 60_000 + 2 * 60_000
}

/** Values used only by the live journey; missing secrets fail the test. */
export function journeyEnv() {
  const shopId = required('PAAKD_TEST_SHOP_ID')
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(shopId))
    throw new Error('PAAKD_TEST_SHOP_ID must be a single shop name')
  const shopName = required('PAAKD_TEST_SHOP_NAME')
  required('PAAKD_TEST_STOREFRONT_KEY')
  const shopperEmail = required('PAAKD_TEST_SHOPPER_EMAIL')
  const shopperPassword = requiredSecret('PAAKD_TEST_SHOPPER_PASSWORD')
  const shopperFirstName = required('PAAKD_TEST_SHOPPER_FIRST_NAME')
  const productName = required('PAAKD_TEST_PRODUCT_NAME')
  const expectedTotal = required('PAAKD_TEST_EXPECTED_TOTAL')
  const hostedOrigin = approvedOrigin(
    'PAAKD_HOSTED_URL',
    required('PAAKD_HOSTED_URL'),
    shopId,
    '/'
  )
  approvedOrigin(
    'PAAKD_API_URL',
    required('PAAKD_API_URL'),
    shopId,
    '/enterprise'
  )
  const storefrontOrigin = origin(
    'PAAKD_STOREFRONT_URL',
    process.env.PAAKD_STOREFRONT_URL ?? 'http://localhost:3000'
  )
  const supervisedSetting = process.env.PAAKD_TEST_SUPERVISED_PAYMENT
  if (supervisedSetting !== undefined && supervisedSetting !== '1')
    throw new Error('PAAKD_TEST_SUPERVISED_PAYMENT must be 1 when set')
  if (supervisedSetting === '1' && process.env.CI)
    throw new Error('PAAKD_TEST_SUPERVISED_PAYMENT is forbidden in CI')
  return {
    shopperEmail,
    shopperPassword,
    shopperFirstName,
    shopName,
    productName,
    expectedTotal,
    hostedOrigin,
    storefrontOrigin,
    supervisedPayment: supervisedSetting === '1',
  }
}
