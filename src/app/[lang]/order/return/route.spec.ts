// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'
import { openReceipt } from '../../../lib/paakd'

const orderId = 'ord_01hzy8w6c3f4g5h6j7k8m9n0pt'
const cartId = 'bsk_01hzy8w6c3f4g5h6j7k8m9n0pt'
const { getPlacedOrder } = vi.hoisted(() => ({ getPlacedOrder: vi.fn() }))
vi.mock('../../../lib/paakd', async importOriginal => ({
  ...(await importOriginal<object>()),
  paakd: () => ({
    client: { cart: { getPlacedOrder } },
    env: { sessionSecret: process.env.SESSION_SECRET },
  }),
}))
beforeEach(() => {
  process.env.PAAKD_STOREFRONT_URL = 'https://merchant.example'
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_STOREFRONT_KEY = 'sf_test_example'
  process.env.SESSION_SECRET = 'x'.repeat(32)
  getPlacedOrder
    .mockReset()
    .mockResolvedValue({ order: { id: orderId, orderNumber: 'ORDR6T84VGCKN' } })
})

describe('hosted checkout return', () => {
  it('clears the basket cookie and sends a valid order to the receipt page', async () => {
    const response = await GET(
      new NextRequest(
        `https://merchant.example/nl-NL/order/return?order=${orderId}`,
        { headers: { cookie: `heatca=${cartId}` } }
      ),
      { params: Promise.resolve({ lang: 'nl-NL' }) }
    )
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      `https://merchant.example/nl-NL/order/receipt?order=${orderId}`
    )
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.cookies.get('heatca')).toMatchObject({
      value: '',
      maxAge: 0,
      httpOnly: true,
    })
    expect(response.cookies.get('paakd_order_receipt')).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
    })
    expect(getPlacedOrder).toHaveBeenCalledWith(
      { cartId },
      {
        requestContext: {
          sitePath: '/nl-NL/order/return',
          locale: 'nl',
          region: 'NL',
          originalHost: 'merchant.example',
        },
      }
    )
  })

  it('keeps the order number in the receipt proof, for the page to show (B1040)', async () => {
    const response = await GET(
      new NextRequest(
        `https://merchant.example/nl-NL/order/return?order=${orderId}`,
        { headers: { cookie: `heatca=${cartId}` } }
      ),
      { params: Promise.resolve({ lang: 'nl-NL' }) }
    )
    expect(
      await openReceipt(response.cookies.get('paakd_order_receipt')?.value)
    ).toEqual({ orderId, orderNumber: 'ORDR6T84VGCKN' })
  })

  it('rejects a missing or duplicate order without clearing the basket', async () => {
    for (const query of ['', `?order=${orderId}&order=${orderId}`]) {
      const response = await GET(
        new NextRequest(`https://merchant.example/nl-NL/order/return${query}`),
        { params: Promise.resolve({ lang: 'nl-NL' }) }
      )
      expect(response.status).toBe(303)
      expect(response.headers.get('location')).toBe(
        'https://merchant.example/nl-NL'
      )
      expect(response.cookies.get('heatca')).toBeUndefined()
    }
  })

  it('rejects a forged order path without clearing the basket', async () => {
    const response = await GET(
      new NextRequest(
        'https://merchant.example/nl-NL/order/return?order=ord_%2F%2Fevil.example'
      ),
      { params: Promise.resolve({ lang: 'nl-NL' }) }
    )
    expect(response.headers.get('location')).toBe(
      'https://merchant.example/nl-NL'
    )
    expect(response.cookies.get('heatca')).toBeUndefined()
    expect(response.cookies.get('paakd_order_receipt')).toBeUndefined()
  })

  it('redirects to the configured merchant origin even when the request host differs', async () => {
    const response = await GET(
      new NextRequest(
        `https://attacker.example/nl-NL/order/return?order=${orderId}`,
        { headers: { cookie: `heatca=${cartId}` } }
      ),
      { params: Promise.resolve({ lang: 'nl-NL' }) }
    )
    expect(response.headers.get('location')).toBe(
      `https://merchant.example/nl-NL/order/receipt?order=${orderId}`
    )
    expect(getPlacedOrder).toHaveBeenCalledWith(
      { cartId },
      expect.objectContaining({
        requestContext: expect.objectContaining({
          originalHost: 'merchant.example',
        }),
      })
    )
  })

  it('refuses an unsupported language without clearing the basket', async () => {
    const response = await GET(
      new NextRequest(
        `https://merchant.example/zz/order/return?order=${orderId}`
      ),
      { params: Promise.resolve({ lang: 'zz' }) }
    )
    expect(response.status).toBe(404)
    expect(response.cookies.get('heatca')).toBeUndefined()
  })

  it('keeps a live basket when a valid-looking order belongs to another cart', async () => {
    const unrelated = 'ord_01hzy8w6c3f4g5h6j7k8m9n0ps'
    const response = await GET(
      new NextRequest(
        `https://merchant.example/nl-NL/order/return?order=${unrelated}`,
        { headers: { cookie: `heatca=${cartId}` } }
      ),
      { params: Promise.resolve({ lang: 'nl-NL' }) }
    )
    expect(getPlacedOrder).toHaveBeenCalledWith(
      { cartId },
      expect.objectContaining({
        requestContext: expect.objectContaining({ region: 'NL' }),
      })
    )
    expect(response.headers.get('location')).toBe(
      'https://merchant.example/nl-NL/cart?checkout=unavailable'
    )
    expect(response.cookies.get('heatca')).toBeUndefined()
    expect(response.cookies.get('paakd_order_receipt')).toBeUndefined()
  })

  it('fails closed when the placed-order read is unavailable', async () => {
    getPlacedOrder.mockRejectedValue(new Error('backend unavailable'))
    const response = await GET(
      new NextRequest(
        `https://merchant.example/nl-NL/order/return?order=${orderId}`,
        { headers: { cookie: `heatca=${cartId}` } }
      ),
      { params: Promise.resolve({ lang: 'nl-NL' }) }
    )
    expect(response.headers.get('location')).toBe(
      'https://merchant.example/nl-NL/cart?checkout=unavailable'
    )
    expect(response.cookies.get('heatca')).toBeUndefined()
    expect(response.cookies.get('paakd_order_receipt')).toBeUndefined()
  })
})
