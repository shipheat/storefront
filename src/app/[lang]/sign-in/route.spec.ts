// @vitest-environment node
import { unsealData } from 'iron-session'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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
    url: 'https://salon.paakd.com/nl/account/authorize?mode=signin',
    state: 'state123',
    verifier: 'verifier123',
  })
})

describe('merchant sign-in entry', () => {
  it('redirects to hosted sign-in and seals the flow for ten minutes', async () => {
    const request = new NextRequest(
      'https://merchant.example/nl/sign-in?next=/nl/p/argan',
      { headers: { cookie: 'paakd_cookie_consent=doc%3Av2%3Aa' } }
    )
    const response = await GET(request, {
      params: Promise.resolve({ lang: 'nl' }),
    })
    expect(response.status).toBe(302)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('location')).toContain('mode=signin')
    expect(startSignIn).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'signin',
        consent: 'analytics',
        redirectUri: 'https://merchant.example/nl/auth/return',
      })
    )
    const cookie = response.cookies.get('paakd_auth_flow')
    expect(cookie).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 600,
    })
    const flow = await unsealData<{
      state: string
      verifier: string
      next: string
    }>(cookie!.value, { password: process.env.SESSION_SECRET! })
    expect(flow).toMatchObject({
      state: 'state123',
      verifier: 'verifier123',
      next: '/nl/p/argan',
    })
  })

  it('declines absent consent and refuses an external return path', async () => {
    const request = new NextRequest(
      'https://merchant.example/nl/sign-in?next=https://evil.example/'
    )
    const response = await GET(request, {
      params: Promise.resolve({ lang: 'nl' }),
    })
    expect(response.status).toBe(302)
    expect(startSignIn).toHaveBeenCalledWith(
      expect.objectContaining({ consent: 'declined' })
    )
    const flow = await unsealData<{ next: string }>(
      response.cookies.get('paakd_auth_flow')!.value,
      { password: process.env.SESSION_SECRET! }
    )
    expect(flow.next).toBe('/nl')
  })

  it('returns to the public address when the server sees its own bind address', async () => {
    // A Next standalone server behind a proxy reports https://0.0.0.0:3000 as
    // the request address; the shopper must never be sent back there.
    const request = new NextRequest('https://0.0.0.0:3000/nl/sign-in')
    await GET(request, { params: Promise.resolve({ lang: 'nl' }) })
    expect(startSignIn).toHaveBeenCalledWith(
      expect.objectContaining({
        redirectUri: 'https://merchant.example/nl/auth/return',
      })
    )
    const flow = await unsealData<{ redirectUri: string }>(
      (
        await GET(request, { params: Promise.resolve({ lang: 'nl' }) })
      ).cookies.get('paakd_auth_flow')!.value,
      { password: process.env.SESSION_SECRET! }
    )
    expect(flow.redirectUri).toBe('https://merchant.example/nl/auth/return')
  })
})
