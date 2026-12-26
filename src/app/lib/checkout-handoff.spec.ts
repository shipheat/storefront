// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkoutHandoff } from './checkout-handoff'

const { checkoutLink, readCookie, redirect, openSession } = vi.hoisted(() => ({
  checkoutLink: vi.fn(),
  readCookie: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`)
  }),
  openSession: vi.fn(),
}))

vi.mock('@paakd/storefront', async importOriginal => ({
  ...(await importOriginal<object>()),
  checkoutLink,
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: readCookie }) }))
vi.mock('next/navigation', () => ({
  redirect,
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
}))
vi.mock('./paakd', () => ({
  paakd: () => ({ client: { hostedUrl: 'https://salon.paakd.com' } }),
  openSession,
  storefrontOrigin: () => {
    const value = process.env.PAAKD_STOREFRONT_URL
    if (!value) throw new Error('missing merchant origin')
    return value
  },
  validStorefrontLang: (lang: string) =>
    ['nl-NL', 'en-GB', 'en-US', 'de-DE'].includes(lang),
  validLang: (lang: string) => /^[a-z]{2}(?:-[A-Z]{2})?$/.test(lang),
}))

const cartId = 'bsk_01hzy8w6c3f4g5h6j7k8m9n0pt'
const hostedLink = 'https://salon.paakd.com/nl-NL/checkout/start?t=one-use'

beforeEach(() => {
  vi.clearAllMocks()
  process.env.PAAKD_STOREFRONT_URL = 'https://merchant.example'
  readCookie.mockImplementation((name: string) =>
    name === 'heatca' ? { value: cartId } : undefined
  )
  openSession.mockResolvedValue(null)
  checkoutLink.mockResolvedValue(hostedLink)
})

describe('merchant basket handoff', () => {
  it('passes the basket, category consent, version and shopper token to checkout', async () => {
    readCookie.mockImplementation((name: string) =>
      name === 'heatca'
        ? { value: cartId }
        : name === 'paakd_cookie_consent'
          ? { value: 'cookies:v2:a.m' }
          : name === 'heatse'
            ? { value: 'sealed-session' }
            : undefined
    )
    openSession.mockResolvedValue({ accessToken: { token: 'customer-token' } })

    await expect(checkoutHandoff('nl-NL')).rejects.toThrow(
      `REDIRECT:${hostedLink}`
    )
    expect(checkoutLink).toHaveBeenCalledWith({
      client: expect.objectContaining({ hostedUrl: 'https://salon.paakd.com' }),
      cartId,
      consent: 'analytics.marketing',
      consentVersion: 'v2',
      returnUrl: 'https://merchant.example/nl-NL/order/return',
      locale: 'nl-NL',
      requestContext: {
        sitePath: '/nl-NL/cart',
        locale: 'nl',
        region: 'NL',
        originalHost: 'merchant.example',
      },
      customerToken: 'customer-token',
    })
  })

  it('sends missing consent as declined', async () => {
    await expect(checkoutHandoff('nl-NL')).rejects.toThrow(
      `REDIRECT:${hostedLink}`
    )
    expect(checkoutLink).toHaveBeenCalledWith(
      expect.objectContaining({ consent: 'declined', consentVersion: '' })
    )
  })

  it('returns to the basket without calling checkout when no basket is kept', async () => {
    readCookie.mockReturnValue(undefined)
    await expect(checkoutHandoff('nl-NL')).rejects.toThrow(
      'REDIRECT:/nl-NL/cart'
    )
    expect(checkoutLink).not.toHaveBeenCalled()
  })

  it('returns a stable error key after a refused link', async () => {
    checkoutLink.mockRejectedValue(new Error('token secret must stay private'))
    await expect(checkoutHandoff('nl-NL')).rejects.toThrow(
      'REDIRECT:/nl-NL/cart?checkout=unavailable'
    )
    expect(redirect).not.toHaveBeenCalledWith(
      expect.stringContaining('token secret')
    )
  })

  it('logs why the hand-off failed, with the message and the code', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    checkoutLink.mockRejectedValue(
      Object.assign(new Error('checkout link origin does not match'), {
        code: 'failed_precondition',
      })
    )
    await expect(checkoutHandoff('nl-NL')).rejects.toThrow(
      'REDIRECT:/nl-NL/cart?checkout=unavailable'
    )
    expect(log).toHaveBeenCalledWith(
      '[checkout-handoff] could not start hosted checkout',
      {
        message: 'checkout link origin does not match',
        code: 'failed_precondition',
      }
    )
    log.mockRestore()
  })

  it('never logs the shopper token or the basket id', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    readCookie.mockImplementation((name: string) =>
      name === 'heatca'
        ? { value: cartId }
        : name === 'heatse'
          ? { value: 'sealed-session' }
          : undefined
    )
    openSession.mockResolvedValue({ accessToken: { token: 'customer-token' } })
    checkoutLink.mockRejectedValue(
      new Error(`refused customer-token for ${cartId}`)
    )
    await expect(checkoutHandoff('nl-NL')).rejects.toThrow(
      'REDIRECT:/nl-NL/cart?checkout=unavailable'
    )
    const logged = JSON.stringify(log.mock.calls)
    expect(logged).not.toContain('customer-token')
    expect(logged).not.toContain(cartId)
    expect(logged).toContain('[redacted]')
    log.mockRestore()
  })

  it('refuses checkout when the canonical merchant origin is missing', async () => {
    delete process.env.PAAKD_STOREFRONT_URL
    await expect(checkoutHandoff('nl-NL')).rejects.toThrow(
      'REDIRECT:/nl-NL/cart?checkout=unavailable'
    )
    expect(checkoutLink).not.toHaveBeenCalled()
  })

  it('refuses an unsupported language before reading a basket', async () => {
    await expect(checkoutHandoff('zz')).rejects.toThrow('NOT_FOUND')
    expect(checkoutLink).not.toHaveBeenCalled()
  })
})
