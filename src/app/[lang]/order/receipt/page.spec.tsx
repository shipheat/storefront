// @vitest-environment node
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ReceiptPage from './page'

const { redirect, openSession, openReceipt } = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`)
  }),
  openSession: vi.fn(),
  openReceipt: vi.fn(),
}))
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => ({ value: 'sealed-session' }) }),
}))
vi.mock('../../../lib/paakd', async importOriginal => ({
  ...(await importOriginal<object>()),
  openSession,
  openReceipt,
}))

const orderId = 'ord_01hzy8w6c3f4g5h6j7k8m9n0pt'
beforeEach(() => {
  openSession
    .mockReset()
    .mockResolvedValue({ accessToken: { token: 'signed-in' } })
  openReceipt
    .mockReset()
    .mockResolvedValue({ orderId, orderNumber: 'ORDR6T84VGCKN' })
})

describe('merchant order receipt', () => {
  it('shows the returned order and links to its hosted detail', async () => {
    process.env.PAAKD_API_URL = 'https://api.paakd.com'
    process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
    process.env.PAAKD_STOREFRONT_KEY = 'sf_test_example'
    process.env.SESSION_SECRET = 'x'.repeat(32)
    const markup = renderToStaticMarkup(
      await ReceiptPage({
        params: Promise.resolve({ lang: 'nl-NL' }),
        searchParams: Promise.resolve({ order: orderId }),
      })
    )
    // B1040: the number the shopper quotes, never the record id.
    expect(markup).toContain('ORDR6T84VGCKN')
    expect(markup).not.toContain(`>${orderId}<`)
    expect(markup).toContain(
      `href="https://salon.paakd.com/nl-NL/account/orders/${orderId}"`
    )
    expect(markup).toContain('Bedankt')
  })

  it('shows no order line when the proof has no number, rather than the id', async () => {
    openReceipt.mockResolvedValue({ orderId, orderNumber: '' })
    const markup = renderToStaticMarkup(
      await ReceiptPage({
        params: Promise.resolve({ lang: 'nl-NL' }),
        searchParams: Promise.resolve({ order: orderId }),
      })
    )
    expect(markup).not.toContain(`>${orderId}<`)
    expect(markup).not.toContain('Bestelling:')
  })

  it.each(['nl-NL', 'en-GB', 'en-US', 'de-DE'])(
    "does not name paakd on a merchant's own site (%s, B1041)",
    async lang => {
      for (const session of [{ accessToken: { token: 'x' } }, null]) {
        openSession.mockResolvedValue(session)
        const markup = renderToStaticMarkup(
          await ReceiptPage({
            params: Promise.resolve({ lang }),
            searchParams: Promise.resolve({ order: orderId }),
          })
        )
        // The hosted link's address may carry the host; the words may not.
        expect(markup.replace(/href="[^"]*"/g, '')).not.toMatch(/paakd/i)
      }
    }
  )

  it('returns home when there is no order', async () => {
    await expect(
      ReceiptPage({
        params: Promise.resolve({ lang: 'nl-NL' }),
        searchParams: Promise.resolve({}),
      })
    ).rejects.toThrow('REDIRECT:/nl-NL')
  })

  it('sends a guest to hosted confirmation without promising account access', async () => {
    openSession.mockResolvedValue(null)
    const markup = renderToStaticMarkup(
      await ReceiptPage({
        params: Promise.resolve({ lang: 'nl-NL' }),
        searchParams: Promise.resolve({ order: orderId }),
      })
    )
    expect(markup).toContain(
      `href="https://salon.paakd.com/nl-NL/checkout/confirmation/${orderId}"`
    )
    expect(markup).not.toContain('/account/orders/')
    expect(markup).toContain('bevestiging')
  })

  it('refuses a direct receipt URL without the sealed return proof', async () => {
    openReceipt.mockResolvedValue(null)
    await expect(
      ReceiptPage({
        params: Promise.resolve({ lang: 'nl-NL' }),
        searchParams: Promise.resolve({ order: orderId }),
      })
    ).rejects.toThrow('REDIRECT:/nl-NL')
  })
})
