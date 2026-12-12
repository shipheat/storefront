import { verifyWebhook } from '@paakd/storefront'
import { revalidateTag } from 'next/cache'

const PRODUCT_ID = /^prd_[0-7][0-9a-hjkmnp-tv-z]{25}$/
const PRODUCT_EVENTS = new Set([
  'product.created',
  'product.updated',
  'product.deleted',
])
const STOCK_EVENTS = new Set(['stock.out', 'stock.back_in_stock'])
const CONTENT_COLLECTION = /^(?:api|commerce)\/[a-z0-9-]+$/
// The catalogue's cross-request reads use this tag in @paakd/actions.
const CATALOGUE_TAG = 'commerce/catalogue'

/** Authenticate paakd's exact delivery bytes before using any event field. */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.PAAKD_WEBHOOK_SECRET?.trim()
  if (!secret) return new Response(null, { status: 404 })

  const body = new Uint8Array(await request.arrayBuffer())
  const signature = request.headers.get('x-webhook-signature') ?? ''
  if (!(await verifyWebhook({ body, signature, secret }))) {
    return new Response(null, { status: 401 })
  }

  let payload: { event_type?: unknown; data?: unknown }
  try {
    payload = JSON.parse(new TextDecoder().decode(body))
  } catch {
    return new Response(null, { status: 400 })
  }
  if (!payload || typeof payload !== 'object') {
    return new Response(null, { status: 400 })
  }
  const type = payload.event_type
  const data =
    payload.data && typeof payload.data === 'object'
      ? (payload.data as Record<string, unknown>)
      : {}
  let tag: string | undefined
  if (typeof type === 'string' && PRODUCT_EVENTS.has(type)) {
    if (typeof data.id === 'string' && PRODUCT_ID.test(data.id)) {
      tag = CATALOGUE_TAG
    }
  } else if (typeof type === 'string' && STOCK_EVENTS.has(type)) {
    tag = CATALOGUE_TAG
  } else if (type === 'content.changed') {
    if (
      typeof data.collection === 'string' &&
      CONTENT_COLLECTION.test(data.collection)
    ) {
      tag = data.collection
    }
  }
  if (!tag) return new Response(null, { status: 400 })
  revalidateTag(tag, { expire: 0 })
  return new Response(null, { status: 204 })
}
