// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { GET } from './route'

const startSignIn = vi.hoisted(() => vi.fn())
vi.mock('@paakd/storefront', async importOriginal => ({
  ...(await importOriginal<object>()),
  startSignIn,
}))

beforeEach(() => {
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_STOREFRONT_URL = 'https://merchant.example'
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_STOREFRONT_KEY = 'sf_test_example'
  process.env.SESSION_SECRET = 'x'.repeat(32)
  startSignIn.mockReset().mockResolvedValue({
    url: 'https://salon.paakd.com/nl/account/authorize?mode=signup',
    state: 'state123',
    verifier: 'verifier123',
  })
})

it('starts hosted sign-up with the same protected return', async () => {
  const response = await GET(
    new NextRequest('https://merchant.example/nl/sign-up'),
    {
      params: Promise.resolve({ lang: 'nl' }),
    }
  )
  expect(response.status).toBe(302)
  expect(startSignIn).toHaveBeenCalledWith(
    expect.objectContaining({ mode: 'signup', consent: 'declined' })
  )
  expect(response.cookies.get('paakd_auth_flow')?.httpOnly).toBe(true)
})
