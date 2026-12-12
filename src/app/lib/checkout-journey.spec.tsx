// @vitest-environment node
import { renderToStaticMarkup } from 'react-dom/server'
import { NextRequest } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { GET } from '../[lang]/order/return/route'
import ReceiptPage from '../[lang]/order/receipt/page'
import { checkoutHandoff } from './checkout-handoff'

const { jar, checkoutLink, getPlacedOrder, redirect } = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  checkoutLink: vi.fn(),
  getPlacedOrder: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`)
  }),
}))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { value: jar.get(name) } : undefined,
  }),
}))
vi.mock('next/navigation', () => ({
  redirect,
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
}))
vi.mock('@paakd/storefront', async importOriginal => ({
  ...(await importOriginal<object>()),
  checkoutLink,
}))
vi.mock('./paakd', async importOriginal => ({
  ...(await importOriginal<object>()),
  paakd: () => ({
    client: {
      hostedUrl: 'https://salon.paakd.com',
      cart: { getPlacedOrder },
    },
    env: { sessionSecret: process.env.SESSION_SECRET },
  }),
  openSession: async () => null,
}))

const cartId = 'bsk_01hzy8w6c3f4g5h6j7k8m9n0pt'
const orderId = 'ord_01hzy8w6c3f4g5h6j7k8m9n0pt'
const link = 'https://salon.paakd.com/nl-NL/checkout/start?t=one-use'

beforeEach(() => {
  jar.clear()
  jar.set('heatca', cartId)
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_STOREFRONT_URL = 'https://merchant.example'
  process.env.PAAKD_STOREFRONT_KEY = 'sf_test_example'
  process.env.SESSION_SECRET = 'x'.repeat(32)
  checkoutLink.mockReset().mockResolvedValue(link)
  getPlacedOrder.mockReset().mockResolvedValue({ order: { id: orderId } })
})

it('hands a Dutch basket to hosted checkout, proves its return, and shows a guest receipt', async () => {
  await expect(checkoutHandoff('nl-NL')).rejects.toThrow(`REDIRECT:${link}`)
  expect(checkoutLink).toHaveBeenCalledWith(
    expect.objectContaining({
      cartId,
      locale: 'nl-NL',
      returnUrl: 'https://merchant.example/nl-NL/order/return',
    })
  )

  const returned = await GET(
    new NextRequest(
      `https://merchant.example/nl-NL/order/return?order=${orderId}`,
      { headers: { cookie: `heatca=${cartId}` } }
    ),
    { params: Promise.resolve({ lang: 'nl-NL' }) }
  )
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
  expect(returned.cookies.get('heatca')?.maxAge).toBe(0)
  expect(returned.headers.get('location')).toBe(
    `https://merchant.example/nl-NL/order/receipt?order=${orderId}`
  )

  jar.delete('heatca')
  jar.set(
    'paakd_order_receipt',
    returned.cookies.get('paakd_order_receipt')!.value
  )
  const markup = renderToStaticMarkup(
    await ReceiptPage({
      params: Promise.resolve({ lang: 'nl-NL' }),
      searchParams: Promise.resolve({ order: orderId }),
    })
  )
  expect(markup).toContain(orderId)
  expect(markup).toContain(
    `href="https://salon.paakd.com/nl-NL/checkout/confirmation/${orderId}"`
  )
})

it('refuses short or unrelated locale tags before creating or confirming an order', async () => {
  await expect(checkoutHandoff('nl')).rejects.toThrow('NOT_FOUND')
  const returned = await GET(
    new NextRequest(
      `https://merchant.example/nl/order/return?order=${orderId}`,
      { headers: { cookie: `heatca=${cartId}` } }
    ),
    { params: Promise.resolve({ lang: 'nl' }) }
  )
  expect(returned.status).toBe(404)
  expect(checkoutLink).not.toHaveBeenCalled()
  expect(getPlacedOrder).not.toHaveBeenCalled()
})
