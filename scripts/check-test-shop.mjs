/** Refuse a misdirected test-shop key before the storefront server starts. */
const shopId = process.env.PAAKD_TEST_SHOP_ID?.trim()
if (!shopId || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(shopId)) {
  console.error('PAAKD_TEST_SHOP_ID must be a single shop name')
  process.exit(1)
}

const expectedOrigin = `https://${shopId}.paakd.com`
for (const [name, pathname] of [
  ['PAAKD_API_URL', '/enterprise'],
  ['PAAKD_HOSTED_URL', '/'],
]) {
  let url
  try {
    url = new URL(process.env[name] ?? '')
  } catch {
    console.error(`${name} must target the approved test shop`)
    process.exit(1)
  }
  if (
    url.origin !== expectedOrigin ||
    url.pathname !== pathname ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    console.error(`${name} must target the approved test shop`)
    process.exit(1)
  }
}
