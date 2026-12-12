// @vitest-environment node
import { createHmac } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'

const { revalidateTag } = vi.hoisted(() => ({ revalidateTag: vi.fn() }))
vi.mock('next/cache', () => ({ revalidateTag }))

const secret = 'local-webhook-test-secret'
const productId = 'prd_01hzy8w6c3f4g5h6j7k8m9n0pt'

function delivery(body: string, signature?: string): Request {
  return new Request('https://merchant.example/paakd-webhooks', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-webhook-signature':
        signature ?? createHmac('sha256', secret).update(body).digest('hex'),
    },
    body,
  })
}

beforeEach(() => {
  process.env.PAAKD_WEBHOOK_SECRET = secret
  revalidateTag.mockReset()
})

describe('standalone change webhook', () => {
  it('authenticates a product change before revalidating its tag', async () => {
    const body = JSON.stringify({
      event_type: 'product.updated',
      data: { id: productId },
    })
    const response = await POST(delivery(body))
    expect(response.status).toBe(204)
    expect(revalidateTag).toHaveBeenCalledWith('commerce/catalogue', {
      expire: 0,
    })
  })

  it('rejects a forged body without revalidating anything', async () => {
    const body = JSON.stringify({
      event_type: 'product.updated',
      data: { id: productId },
    })
    const response = await POST(delivery(body, '0'.repeat(64)))
    expect(response.status).toBe(401)
    expect(revalidateTag).not.toHaveBeenCalled()
  })

  it('revalidates a published content collection from its signed envelope', async () => {
    const response = await POST(
      delivery(
        JSON.stringify({
          event_type: 'content.changed',
          data: { collection: 'api/setting', document_id: 'setting-1' },
        })
      )
    )
    expect(response.status).toBe(204)
    expect(revalidateTag).toHaveBeenCalledWith('api/setting', { expire: 0 })
  })

  it('refreshes the catalogue when a signed stock event has no product id', async () => {
    const response = await POST(
      delivery(JSON.stringify({ event_type: 'stock.out', data: {} }))
    )
    expect(response.status).toBe(204)
    expect(revalidateTag).toHaveBeenCalledWith('commerce/catalogue', {
      expire: 0,
    })
  })

  it('refreshes the catalogue when a signed stock event names a product', async () => {
    const response = await POST(
      delivery(
        JSON.stringify({
          event_type: 'stock.back_in_stock',
          data: { id: productId },
        })
      )
    )
    expect(response.status).toBe(204)
    expect(revalidateTag).toHaveBeenCalledWith('commerce/catalogue', {
      expire: 0,
    })
  })

  it('is absent until a secret is configured', async () => {
    delete process.env.PAAKD_WEBHOOK_SECRET
    const response = await POST(delivery('{}'))
    expect(response.status).toBe(404)
    expect(revalidateTag).not.toHaveBeenCalled()
  })

  it('rejects a signed but unsupported event', async () => {
    const response = await POST(delivery('{"event_type":"order.placed"}'))
    expect(response.status).toBe(400)
    expect(revalidateTag).not.toHaveBeenCalled()
  })

  it('refuses a product id whose ULID exceeds its valid range', async () => {
    const response = await POST(
      delivery(
        JSON.stringify({
          event_type: 'product.updated',
          data: { id: 'prd_8' + '0'.repeat(25) },
        })
      )
    )
    expect(response.status).toBe(400)
    expect(revalidateTag).not.toHaveBeenCalled()
  })
})
