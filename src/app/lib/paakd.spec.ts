// @vitest-environment node
import { unsealData } from 'iron-session'
import { expect, it } from 'vitest'
import {
  sealFlow,
  sealReceipt,
  sealSession,
  storefrontOrigin,
  validStorefrontLang,
  openReceipt,
} from './paakd'

it('accepts only the storefront locales for checkout and receipts', () => {
  for (const lang of ['en-GB', 'en-US', 'nl-NL', 'de-DE']) {
    expect(validStorefrontLang(lang)).toBe(true)
  }
  expect(validStorefrontLang('nl')).toBe(false)
  expect(validStorefrontLang('zz')).toBe(false)
})

it('accepts only a configured canonical merchant origin', () => {
  process.env.PAAKD_STOREFRONT_URL = 'https://merchant.example/'
  expect(storefrontOrigin()).toBe('https://merchant.example')
  process.env.PAAKD_STOREFRONT_URL = 'https://merchant.example/elsewhere'
  expect(() => storefrontOrigin()).toThrow(/HTTPS origin/)
  delete process.env.PAAKD_STOREFRONT_URL
  expect(() => storefrontOrigin()).toThrow()
})

it('opens only a sealed receipt proof with a canonical order id', async () => {
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_STOREFRONT_KEY = 'sf_test_example'
  process.env.SESSION_SECRET = 'x'.repeat(32)
  const orderId = 'ord_01hzy8w6c3f4g5h6j7k8m9n0pt'
  const proof = await sealReceipt(orderId, 'ORDR6T84VGCKN')
  // B1040: the proof carries the number the shopper quotes, not only the id.
  expect(await openReceipt(proof)).toEqual({
    orderId,
    orderNumber: 'ORDR6T84VGCKN',
  })
  // A proof sealed before the number was kept still opens, with none.
  expect(await openReceipt(await sealReceipt(orderId))).toEqual({
    orderId,
    orderNumber: '',
  })
  const middle = Math.floor(proof.length / 2)
  const tampered = `${proof.slice(0, middle)}${proof[middle] === 'a' ? 'b' : 'a'}${proof.slice(middle + 1)}`
  expect(await openReceipt(tampered)).toBeNull()
  expect(await openReceipt(await sealReceipt('ord_unrelated'))).toBeNull()
})

it('uses the current server secret when it changes between requests', async () => {
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_STOREFRONT_KEY = 'sf_test_example'
  process.env.SESSION_SECRET = 'a'.repeat(32)
  const flow = {
    state: 's',
    verifier: 'v',
    next: '/nl',
    redirectUri: 'https://merchant.example/nl/auth/return',
  }
  await sealFlow(flow)
  process.env.SESSION_SECRET = 'b'.repeat(32)
  const sealed = await sealFlow(flow)
  expect(
    await unsealData<typeof flow>(sealed, { password: 'b'.repeat(32) })
  ).toEqual(flow)
})

it('refuses an expired customer refresh token before writing a session', async () => {
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_STOREFRONT_KEY = 'sf_test_example'
  process.env.SESSION_SECRET = 'x'.repeat(32)
  await expect(
    sealSession({
      accessToken: { token: 'access', expiresAt: '2020-01-01T00:00:00Z' },
      refreshToken: {
        token: 'refresh',
        expiresAt: '2020-01-01T00:00:00Z',
        email: 'shopper@example.com',
        customerId: 'cus_01hzy8w6c3f4g5h6j7k8m9n0pa',
      },
      email: 'shopper@example.com',
    })
  ).rejects.toThrow(/expired/)
})

it('stores only customer token fields when protobuf timestamps contain bigint', async () => {
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_STOREFRONT_KEY = 'sf_test_example'
  process.env.SESSION_SECRET = 'x'.repeat(32)
  const response = {
    accessToken: { token: 'access', expiresAt: '2027-01-01T00:00:00Z' },
    refreshToken: {
      token: 'refresh',
      expiresAt: '2027-02-01T00:00:00Z',
      email: 'shopper@example.com',
      customerId: 'cus_01hzy8w6c3f4g5h6j7k8m9n0pa',
      startedAt: { seconds: 1n, nanos: 0 },
    },
    email: 'shopper@example.com',
  }
  const sealed = await sealSession(response)
  const unsealed = await unsealData<typeof response>(sealed, {
    password: process.env.SESSION_SECRET!,
  })
  expect(unsealed.refreshToken.token).toBe('refresh')
  expect(unsealed.refreshToken).not.toHaveProperty('startedAt')
})
