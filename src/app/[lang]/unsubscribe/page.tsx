import { UnsubscribeScene } from '@app/scenes/mail-links/unsubscribe-scene'
import { Container } from '@paakd/design'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

/**
 * `/unsubscribe?token=` (SF 18 task 3, W2): where the unsubscribe link in a
 * marketing mail lands. Outside `account/`, whose layout sends a signed-out
 * reader to login; the proxy sends the old
 * `/account/preferences/unsubscribe` here, token kept, for mails already
 * sent. Nothing is spent on render; the scene asks for a press.
 */
export default async function UnsubscribePage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ token?: string | string[] }>
}) {
  const [{ lang }, query] = await Promise.all([params, searchParams])
  const token = typeof query.token === 'string' ? query.token : ''

  return (
    <Container>
      <UnsubscribeScene lang={lang} token={token} />
    </Container>
  )
}
