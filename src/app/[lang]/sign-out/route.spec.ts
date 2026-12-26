// @vitest-environment node
import { sealData } from 'iron-session'
import { NextRequest } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { GET } from './route'

const logout = vi.hoisted(() => vi.fn())
const clientId = 'ab'.repeat(32)
const clientSecret = 'cd'.repeat(32)
const storefrontKey = btoa(`${clientId}:${clientSecret}`)
vi.mock('@paakd/storefront', async importOriginal => ({
  ...(await importOriginal<object>()),
  createStorefrontClient: vi.fn(() => ({ auth: { logout } })),
}))

beforeEach(() => {
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_STOREFRONT_URL = 'https://merchant.example'
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_STOREFRONT_KEY = storefrontKey
  process.env.SESSION_SECRET = 'x'.repeat(32)
  logout.mockReset().mockResolvedValue({})
})

it('revokes the refresh token, clears the session, and ends hosted sign-in', async () => {
  const sealed = await sealData(
    {
      accessToken: {
        token: 'customer-access',
        expiresAt: '2027-01-01T00:00:00Z',
      },
      refreshToken: {
        token: 'customer-refresh',
        expiresAt: '2027-02-01T00:00:00Z',
        email: 'shopper@example.com',
        customerId: 'cus_01hzy8w6c3f4g5h6j7k8m9n0pa',
      },
      email: 'shopper@example.com',
    },
    { password: process.env.SESSION_SECRET! }
  )
  const response = await GET(
    new NextRequest('https://merchant.example/nl/sign-out', {
      headers: { cookie: `heatse=${sealed}` },
    }),
    { params: Promise.resolve({ lang: 'nl' }) }
  )
  expect(logout).toHaveBeenCalledWith(
    { refreshToken: 'customer-refresh' },
    { customerToken: 'customer-access' }
  )
  expect(response.status).toBe(302)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(response.cookies.get('heatse')?.maxAge).toBe(0)
  expect(response.cookies.get('heatse_exp')?.maxAge).toBe(0)
  const destination = new URL(response.headers.get('location')!)
  expect(destination.origin).toBe('https://salon.paakd.com')
  expect(destination.pathname).toBe('/nl/account/signout')
  expect(destination.searchParams.get('client_id')).toBe(clientId)
  expect(destination.href).not.toContain(storefrontKey)
  expect(destination.href).not.toContain(clientSecret)
  expect(destination.searchParams.get('post_logout_redirect_uri')).toBe(
    'https://merchant.example/nl'
  )
})

it('keeps the session for retry when token revocation fails', async () => {
  logout.mockRejectedValueOnce(new Error('backend unavailable'))
  const sealed = await sealData(
    {
      accessToken: {
        token: 'customer-access',
        expiresAt: '2027-01-01T00:00:00Z',
      },
      refreshToken: {
        token: 'customer-refresh',
        expiresAt: '2027-02-01T00:00:00Z',
        email: 'shopper@example.com',
        customerId: 'cus_01hzy8w6c3f4g5h6j7k8m9n0pa',
      },
      email: 'shopper@example.com',
    },
    { password: process.env.SESSION_SECRET! }
  )
  const response = await GET(
    new NextRequest('https://merchant.example/nl/sign-out', {
      headers: { cookie: `heatse=${sealed}` },
    }),
    { params: Promise.resolve({ lang: 'nl' }) }
  )
  expect(response.status).toBe(503)
  expect(await response.text()).toBe(
    'Uitloggen is nu niet gelukt. Probeer het zo nog eens.'
  )
  expect(response.cookies.get('heatse')).toBeUndefined()
})

it('sends the shopper back to the public address, not the server bind address', async () => {
  const response = await GET(
    new NextRequest('https://0.0.0.0:3000/nl/sign-out'),
    { params: Promise.resolve({ lang: 'nl' }) }
  )
  const destination = new URL(response.headers.get('location')!)
  expect(destination.searchParams.get('post_logout_redirect_uri')).toBe(
    'https://merchant.example/nl'
  )
})
