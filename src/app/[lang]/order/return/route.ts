import { NextRequest, NextResponse } from 'next/server'
import { jsonId } from '@paakd/actions/schema-id'
import {
  paakd,
  RECEIPT_COOKIE,
  sealReceipt,
  storefrontOrigin,
  validStorefrontLang,
} from '../../../lib/paakd'

const ORDER_ID = /^ord_[0-9a-hjkmnp-tv-z]{26}$/

/** Hosted checkout lands here; the response clears the cart before the receipt. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ lang: string }> }
): Promise<NextResponse> {
  const { lang } = await params
  const origin = storefrontOrigin()
  if (!validStorefrontLang(lang)) {
    return new NextResponse(null, {
      status: 404,
      headers: { 'cache-control': 'no-store' },
    })
  }
  const orders = request.nextUrl.searchParams.getAll('order')
  const order = orders.length === 1 ? orders[0] : undefined
  const remembered = request.cookies.get('heatca')?.value ?? ''
  const cartId =
    remembered.includes('_') && !remembered.startsWith('bsk_')
      ? undefined
      : jsonId('cart', remembered)
  const validOrder = Boolean(order && ORDER_ID.test(order))
  let proved = false
  let orderNumber = ''
  if (validOrder && cartId) {
    try {
      const placed = await paakd().client.cart.getPlacedOrder(
        { cartId },
        {
          requestContext: {
            sitePath: `/${lang}/order/return`,
            locale: lang.slice(0, 2),
            region: lang.slice(-2),
            originalHost: new URL(origin).host,
          },
        }
      )
      proved = placed.order?.id === order
      orderNumber = placed.order?.orderNumber ?? ''
    } catch {
      // A failed proof never clears a live basket or claims an order succeeded.
    }
  }
  const target = proved
    ? `/${lang}/order/receipt`
    : validOrder && cartId
      ? `/${lang}/cart?checkout=unavailable`
      : `/${lang}`
  const url = new URL(target, origin)
  if (proved) url.searchParams.set('order', order!)
  const response = NextResponse.redirect(url, 303)
  response.headers.set('cache-control', 'no-store')
  if (proved) {
    response.cookies.set(
      RECEIPT_COOKIE,
      await sealReceipt(order!, orderNumber),
      {
        path: '/',
        httpOnly: true,
        secure: url.protocol === 'https:',
        sameSite: 'lax',
        maxAge: 86400,
      }
    )
    response.cookies.set('heatca', '', {
      path: '/',
      httpOnly: true,
      secure: url.protocol === 'https:',
      sameSite: 'lax',
      maxAge: 0,
    })
  }
  return response
}
