// @vitest-environment node
import { sealData, unsealData } from 'iron-session'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'

const finishSignIn = vi.hoisted(() => vi.fn())
vi.mock('@paakd/storefront', async importOriginal => ({
  ...(await importOriginal<object>()),
  finishSignIn,
  createStorefrontClient: vi.fn(() => ({ auth: {} })),
}))

const secret = 'x'.repeat(32)
const redirectUri = 'https://merchant.example/nl/auth/return'

async function request(state = 'state123', flow = true, lang = 'nl') {
  const callbackUrl = `https://merchant.example/${lang}/auth/return`
  const sealed = await sealData(
    {
      state: 'state123',
      verifier: 'verifier123',
      next: '/nl/p/argan',
      redirectUri: callbackUrl,
    },
    { password: secret, ttl: 600 }
  )
  const cookie = flow ? `paakd_auth_flow=${sealed}` : ''
  return new NextRequest(`${callbackUrl}?code=code123&state=${state}`, {
    headers: { cookie },
  })
}

beforeEach(() => {
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_STOREFRONT_URL = 'https://merchant.example'
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_STOREFRONT_KEY = 'sf_test_example'
  process.env.PAAKD_COUNTRY_REGION = 'NL'
  process.env.SESSION_SECRET = secret
  finishSignIn.mockReset().mockResolvedValue({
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
  })
})

describe('hosted authorization return', () => {
  it('exchanges a matching code, seals the customer session, and returns to the saved path', async () => {
    const response = await GET(await request(), {
      params: Promise.resolve({ lang: 'nl' }),
    })
    expect(response.status).toBe(302)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('location')).toBe(
      'https://merchant.example/nl/p/argan'
    )
    expect(finishSignIn).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'code123',
        state: 'state123',
        expectedState: 'state123',
        verifier: 'verifier123',
        redirectUri,
        requestContext: {
          sitePath: '/nl/auth/return',
          locale: 'nl',
          region: 'NL',
          originalHost: 'merchant.example',
        },
      })
    )
    const session = response.cookies.get('heatse')
    expect(session).toMatchObject({ httpOnly: true, secure: true })
    expect(response.cookies.get('heatse_exp')).toMatchObject({
      value: String(Date.parse('2027-01-01T00:00:00Z')),
      httpOnly: false,
      secure: true,
    })
    expect(
      await unsealData<{ accessToken: { token: string } }>(session!.value, {
        password: secret,
      })
    ).toMatchObject({ accessToken: { token: 'customer-access' } })
    expect(response.cookies.get('paakd_auth_flow')?.maxAge).toBe(0)
  })

  it('uses the country in a full locale for the exchange context', async () => {
    const response = await GET(await request('state123', true, 'en-GB'), {
      params: Promise.resolve({ lang: 'en-GB' }),
    })
    expect(response.status).toBe(302)
    expect(finishSignIn).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: {
          sitePath: '/en-GB/auth/return',
          locale: 'en',
          region: 'GB',
          originalHost: 'merchant.example',
        },
      })
    )
  })

  it('refuses a bare locale without a configured country before spending a code', async () => {
    delete process.env.PAAKD_COUNTRY_REGION
    const response = await GET(await request(), {
      params: Promise.resolve({ lang: 'nl' }),
    })
    expect(response.status).toBe(400)
    expect(finishSignIn).not.toHaveBeenCalled()
  })

  it('refuses a missing cookie without spending the code, and clears the flow cookie', async () => {
    const response = await GET(await request('state123', false), {
      params: Promise.resolve({ lang: 'nl' }),
    })
    expect(response.status).toBe(400)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.text()).toBe(
      'Inloggen is niet gelukt. Probeer het opnieuw via de winkel.'
    )
    expect(finishSignIn).not.toHaveBeenCalled()
    expect(response.cookies.get('paakd_auth_flow')?.maxAge).toBe(0)
  })

  it('refuses a mismatched state without spending the code', async () => {
    const response = await GET(await request('wrong'), {
      params: Promise.resolve({ lang: 'nl' }),
    })
    expect(response.status).toBe(400)
    expect(finishSignIn).not.toHaveBeenCalled()
    expect(response.cookies.get('paakd_auth_flow')?.maxAge).toBe(0)
  })

  it('returns 404 for a non-language segment before spending a code', async () => {
    const response = await GET(await request(), {
      params: Promise.resolve({ lang: '_next' }),
    })
    expect(response.status).toBe(404)
    expect(finishSignIn).not.toHaveBeenCalled()
  })

  it('accepts the return when the server sees its own bind address', async () => {
    const sealed = await sealData(
      {
        state: 'state123',
        verifier: 'verifier123',
        next: '/nl/p/argan',
        redirectUri,
      },
      { password: secret, ttl: 600 }
    )
    const response = await GET(
      new NextRequest(
        'https://0.0.0.0:3000/nl/auth/return?code=code123&state=state123',
        { headers: { cookie: `paakd_auth_flow=${sealed}` } }
      ),
      { params: Promise.resolve({ lang: 'nl' }) }
    )
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(
      'https://merchant.example/nl/p/argan'
    )
    expect(finishSignIn).toHaveBeenCalledWith(
      expect.objectContaining({
        redirectUri,
        requestContext: expect.objectContaining({
          originalHost: 'merchant.example',
        }),
      })
    )
  })
})
