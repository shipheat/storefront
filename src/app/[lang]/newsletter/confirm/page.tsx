import { NewsletterConfirmScene } from '@app/scenes/mail-links/newsletter-confirm-scene'
import { Container } from '@paakd/design'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

/**
 * `/newsletter/confirm?token=` (SF 18 task 2, W1): where the newsletter's
 * double opt-in mail links. Outside `account/`, whose layout sends a
 * signed-out reader to login; the proxy sends the old
 * `/account/newsletter/confirm` here, token kept, for mails already sent.
 */
export default async function NewsletterConfirmPage({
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
      <NewsletterConfirmScene lang={lang} token={token} />
    </Container>
  )
}
