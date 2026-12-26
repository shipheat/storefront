import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import de from '../../../../../locales/de-DE/order-return.json'
import enGB from '../../../../../locales/en-GB/order-return.json'
import enUS from '../../../../../locales/en-US/order-return.json'
import nl from '../../../../../locales/nl-NL/order-return.json'
import { hosted } from '../../../lib/hosted'
import { openReceipt, openSession, RECEIPT_COOKIE } from '../../../lib/paakd'

const ORDER_ID = /^ord_[0-9a-hjkmnp-tv-z]{26}$/
const words = {
  'de-DE': de,
  'en-GB': enGB,
  'en-US': enUS,
  'nl-NL': nl,
}

export const dynamic = 'force-dynamic'

/** A merchant-owned receipt after hosted checkout has cleared the basket. */
export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ order?: string | string[] }>
}) {
  const [{ lang }, query] = await Promise.all([params, searchParams])
  if (!(lang in words)) redirect('/en-GB')
  const order = query.order
  if (typeof order !== 'string' || !ORDER_ID.test(order)) redirect(`/${lang}`)
  const t = words[lang as keyof typeof words]
  const jar = await cookies()
  const proof = await openReceipt(jar.get(RECEIPT_COOKIE)?.value)
  if (proof?.orderId !== order) redirect(`/${lang}`)
  const session = await openSession(jar.get('heatse')?.value)
  const signedIn = Boolean(session)
  const destination = signedIn
    ? `/account/orders/${order}`
    : `/checkout/confirmation/${order}`
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-h1">{t.title}</h1>
      <p className="mt-4 text-body">{signedIn ? t.message : t.guestMessage}</p>
      {proof.orderNumber ? (
        <p className="mt-4 text-body">
          {t.orderLabel}:{' '}
          <span className="font-medium">{proof.orderNumber}</span>
        </p>
      ) : null}
      <a
        className="focus-ring mt-6 inline-flex min-h-11 items-center text-link underline"
        href={hosted(destination, lang)}
      >
        {signedIn ? t.viewOrder : t.viewConfirmation}
      </a>
    </main>
  )
}
