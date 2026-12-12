// @vitest-environment node
import { sealData, unsealData } from 'iron-session'
import { beforeEach, expect, it, vi } from 'vitest'
import { checkToken, forgetSession } from './standalone-session'

const { jar, refreshToken } = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  refreshToken: vi.fn(),
}))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { value: jar.get(name) } : undefined,
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
}))
vi.mock('./paakd', async importOriginal => ({
  ...(await importOriginal<object>()),
  paakd: () => ({
    env: { sessionSecret: process.env.SESSION_SECRET },
    client: { auth: { refreshToken } },
  }),
}))

const oldTokens = {
  accessToken: { token: 'old-access', expiresAt: '2027-01-01T00:00:00Z' },
  refreshToken: {
    token: 'old-refresh',
    expiresAt: '2027-02-01T00:00:00Z',
    email: 'shopper@example.com',
    customerId: 'cus_01hzy8w6c3f4g5h6j7k8m9n0pa',
  },
  email: 'shopper@example.com',
}

beforeEach(async () => {
  jar.clear()
  refreshToken.mockReset()
  process.env.SESSION_SECRET = 'x'.repeat(32)
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_STOREFRONT_KEY = btoa(
    `${'ab'.repeat(32)}:${'cd'.repeat(32)}`
  )
  process.env.PAAKD_STOREFRONT_URL = 'https://merchant.example'
  jar.set(
    'heatse',
    await sealData(oldTokens, { password: process.env.SESSION_SECRET })
  )
  jar.set('heatse_exp', String(Date.parse(oldTokens.accessToken.expiresAt)))
  jar.set('heatca', 'basket')
})

it('rotates the merchant session and expiry hint through the storefront client', async () => {
  const nextTokens = {
    ...oldTokens,
    accessToken: { token: 'new-access', expiresAt: '2027-01-02T00:00:00Z' },
    refreshToken: { ...oldTokens.refreshToken, token: 'new-refresh' },
  }
  refreshToken.mockResolvedValue(nextTokens)

  const result = await checkToken('en-GB')

  expect(refreshToken).toHaveBeenCalledWith(
    { refreshToken: 'old-refresh' },
    {
      requestContext: {
        sitePath: '/en-GB/session/refresh',
        locale: 'en',
        region: 'GB',
        originalHost: 'merchant.example',
      },
    }
  )
  expect(result.accessToken.expiresAt).toBe('2027-01-02T00:00:00Z')
  expect(jar.get('heatse_exp')).toBe(String(Date.parse('2027-01-02T00:00:00Z')))
  expect(jar.get('heatca')).toBe('basket')
  expect(
    (
      await unsealData<typeof oldTokens>(jar.get('heatse')!, {
        password: process.env.SESSION_SECRET!,
      })
    ).refreshToken.token
  ).toBe('new-refresh')
})

it('refuses an invalid locale without presenting a refresh token', async () => {
  await expect(checkToken('../bad')).rejects.toThrow()
  expect(refreshToken).not.toHaveBeenCalled()
})

it('forgets a refused session locally without calling the backend again', async () => {
  await forgetSession()
  expect(jar.has('heatse')).toBe(false)
  expect(jar.has('heatse_exp')).toBe(false)
  expect(jar.has('heatca')).toBe(false)
  expect(refreshToken).not.toHaveBeenCalled()
})
